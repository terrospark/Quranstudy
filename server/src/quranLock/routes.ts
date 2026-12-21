import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { hasConsent, pinErrorReply, verifyParentPin } from '../child/parentPin.js';
import type { Db, Queryable } from '../db/db.js';
import type { Mailer } from '../email/mailer.js';
import { currentUser, parseInput } from '../http.js';
import { shouldSendAlertEmail, tamperAlertEmail } from './alerts.js';
import {
  enablingGate,
  platformQuery,
  strengthGate,
  type Platform,
  type Strength,
} from './iphone.js';
import {
  mergeAllowlist,
  normaliseTime,
  overrideBody,
  putBody,
  type AllowlistEntry,
} from './settingsInput.js';
import { computeLockState, dayCountsForLock, isGoalCompletable, isStale } from './state.js';

export interface QuranLockDeps {
  db: Db;
  /** Recorded as policy_version when a parent enables the lock (PRIVACY_POLICY_VERSION). */
  policyVersion: string;
  /** Sends the tamper alert email. Optional: without it, alerts are skipped (tests, other callers). */
  mailer?: Mailer;
  now?: () => Date;
}

/** What GET /state returns to the lock device. Usage data is never part of it. */
export interface DeviceState {
  enabled: boolean;
  locked: boolean;
  lockFromMs: number;
  lockUntilMs: number;
  unlockedUntilMs: number | null;
  serverNowMs: number;
  allowlist: AllowlistEntry[];
  reason: 'moved' | null;
  /** The configured Lock Start Time, 'HH:MM' ('16:00' when the lock is off). */
  lockStartTime: string;
  /** Today's Daily Portion is complete, whether or not an override is running. */
  doneToday: boolean;
  /** A Parent asked that adhkar count too: `doneToday` then needs the portion and one adhkar. */
  requireAdhkar: boolean;
  /** At least one of today's adhkar (morning or evening) is done. */
  adhkarDone: boolean;
  /** False when the Daily Portion cannot be completed (minutes, or none): the phone must not shield. */
  goalReady: boolean;
  /** The Daily Portion time zone (IANA name) that `lockStartTime` and `today` are in; null when none is set. */
  timezone: string | null;
  /** The Learner's day ('YYYY-MM-DD') in the Daily Portion time zone; `doneToday` is about this day. */
  today: string;
}

const TAMPER_TYPES = [
  'usage_access_revoked',
  'overlay_revoked',
  'service_stopped',
  'screen_time_revoked',
] as const;
type TamperType = (typeof TAMPER_TYPES)[number];

export interface LockView {
  enabled: boolean;
  lockStartTime: string;
  allowlist: AllowlistEntry[];
  device: { id: string; label: string; platform: Platform } | null;
  iosStrength: Strength | null;
  lastCheckinAt: string | null;
  stale: boolean;
  overrideUntil: string | null;
  emailAlerts: boolean;
  requireAdhkar: boolean;
  goalReady: boolean;
  tamper: { id: string; type: TamperType; at: string }[];
}

const DEFAULT_START = '16:00';
const uuid = z.string().uuid();
const tamperBody = z.object({ type: z.enum(TAMPER_TYPES) }).strict();

const fail = (reply: FastifyReply, status: number, code: string, message: string) =>
  reply.status(status).send({ error: { code, message } });

/** Everything the Parent (or the paired Child Device) sees for one Learner. Reads only. */
async function readView(q: Queryable, learnerId: string, now: Date): Promise<LockView> {
  const s = (
    await q.query<{
      enabled: boolean;
      lock_start_time: string;
      device_id: string | null;
      allowlist: AllowlistEntry[];
      email_alerts: boolean;
      require_adhkar: boolean;
      last_checkin_at: Date | null;
      ios_strength: Strength | null;
    }>(
      `select enabled, to_char(lock_start_time, 'HH24:MI') as lock_start_time, device_id, allowlist,
              email_alerts, require_adhkar, last_checkin_at, ios_strength
         from quran_lock_settings where learner_id = $1`,
      [learnerId],
    )
  ).rows[0];

  const device = s?.device_id
    ? ((
        await q.query<{ id: string; label: string; platform: Platform | null }>(
          'select id, label, platform from child_devices where id = $1 and revoked_at is null',
          [s.device_id],
        )
      ).rows[0] ?? null)
    : null;

  const override = (
    await q.query<{ until: Date | null }>(
      'select max(expires_at) as until from quran_lock_overrides where learner_id = $1 and expires_at > $2',
      [learnerId, now],
    )
  ).rows[0]?.until;

  const goal = (
    await q.query<{ unit: string; ways: string }>(
      'select unit, ways from daily_portion_settings where learner_id = $1',
      [learnerId],
    )
  ).rows[0];

  const tamper = (
    await q.query<{ id: string; type: TamperType; at: Date }>(
      'select id, type, at from quran_lock_tamper where learner_id = $1 order by at desc limit 20',
      [learnerId],
    )
  ).rows;

  const enabled = s?.enabled ?? false;
  const lastCheckin = s?.last_checkin_at ?? null;
  return {
    enabled,
    lockStartTime: s ? normaliseTime(s.lock_start_time) : DEFAULT_START,
    allowlist: s?.allowlist ?? [],
    device: device && {
      id: device.id,
      label: device.label,
      platform: device.platform ?? 'android',
    },
    iosStrength: s?.ios_strength ?? null,
    lastCheckinAt: lastCheckin ? lastCheckin.toISOString() : null,
    stale: enabled && isStale(lastCheckin, now),
    overrideUntil: override ? override.toISOString() : null,
    emailAlerts: s?.email_alerts ?? false,
    requireAdhkar: s?.require_adhkar ?? false,
    goalReady: isGoalCompletable(goal),
    tamper: tamper.map((t) => ({ id: t.id, type: t.type, at: t.at.toISOString() })),
  };
}

/** Quran Lock settings, remote override and device move. Registered inside the signed-in scope. */
export async function quranLockRoutes(app: FastifyInstance, deps: QuranLockDeps) {
  const { db } = deps;
  const now = deps.now ?? (() => new Date());

  /** The learner must be a child of the parent account (a Child Device acts as its parent). */
  async function ownChild(accountId: string, learnerId: string): Promise<boolean> {
    return db.asService(async (q) => {
      const { rows } = await q.query(
        "select 1 from learners where id = $1 and account_id = $2 and kind = 'child'",
        [learnerId, accountId],
      );
      return rows.length > 0;
    });
  }

  /**
   * A Child Device must give the Parent PIN for anything that changes the lock. Returns false
   * (after replying) when the PIN is missing, wrong, unset or locked out. A Parent passes freely.
   */
  async function pinGate(
    req: FastifyRequest,
    reply: FastifyReply,
    accountId: string,
    pin: string | undefined,
  ): Promise<boolean> {
    if (!req.child) return true;
    if (pin === undefined) {
      const hasPin = await db.asService(async (q) => {
        const { rows } = await q.query('select 1 from parent_pins where account_id = $1', [
          accountId,
        ]);
        return rows.length > 0;
      });
      const r = pinErrorReply(hasPin ? 'wrong_pin' : 'no_pin');
      reply.status(r.status).send(r.body);
      return false;
    }
    const check = await verifyParentPin(db, accountId, pin, now());
    if (check === 'ok') return true;
    const r = pinErrorReply(check);
    reply.status(r.status).send(r.body);
    return false;
  }

  const notFound = (reply: FastifyReply) => fail(reply, 404, 'not_found', 'Child not found');

  app.get('/learners/:id/quran-lock', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, z.object({ id: uuid }), req.params);
    if (!(await ownChild(user.id, id))) return notFound(reply);
    return db.asService((q) => readView(q, id, now()));
  });

  app.put('/learners/:id/quran-lock', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, z.object({ id: uuid }), req.params);
    const body = parseInput(app, putBody, req.body);
    if (!(await ownChild(user.id, id))) return notFound(reply);
    if (!(await pinGate(req, reply, user.id, body.parentPin))) return;

    const t = now();
    const outcome = await db.asService(async (q) => {
      const cur = (
        await q.query<{
          enabled: boolean;
          lock_start_time: string;
          device_id: string | null;
          allowlist: AllowlistEntry[];
          email_alerts: boolean;
          require_adhkar: boolean;
          policy_version: string | null;
          last_checkin_at: Date | null;
          ios_strength: Strength | null;
        }>(
          `select enabled, to_char(lock_start_time, 'HH24:MI') as lock_start_time, device_id, allowlist,
                  email_alerts, require_adhkar, policy_version, last_checkin_at, ios_strength
             from quran_lock_settings where learner_id = $1 for update`,
          [id],
        )
      ).rows[0];

      const next = {
        enabled: cur?.enabled ?? false,
        lockStartTime: cur?.lock_start_time ?? DEFAULT_START,
        deviceId: cur?.device_id ?? null,
        allowlist: cur?.allowlist ?? [],
        emailAlerts: cur?.email_alerts ?? false,
        requireAdhkar: cur?.require_adhkar ?? false,
        policyVersion: cur?.policy_version ?? null,
        lastCheckinAt: cur?.last_checkin_at ?? null,
        iosStrength: cur?.ios_strength ?? null,
      };
      const refuse = (status: number, code: string, message: string) =>
        ({ refused: { status, code, message } }) as const;

      if (body.lockStartTime !== undefined) next.lockStartTime = body.lockStartTime;
      if (body.emailAlerts !== undefined) next.emailAlerts = body.emailAlerts;
      if (body.requireAdhkar !== undefined) next.requireAdhkar = body.requireAdhkar;

      if (body.allowlistAdd || body.allowlistRemove) {
        const merged = mergeAllowlist(
          next.allowlist,
          body.allowlistAdd ?? [],
          body.allowlistRemove ?? [],
        );
        if (!merged.ok)
          return refuse(400, 'allowlist_full', 'The allowlist can hold up to 30 apps');
        next.allowlist = merged.list;
      }

      const enabling = body.enabled === true;
      if (enabling) {
        if (!(await hasConsent(q, user.id, t)))
          return refuse(403, 'consent_required', 'Parental consent is needed first');
        const pin = await q.query('select 1 from parent_pins where account_id = $1', [user.id]);
        if (pin.rows.length === 0)
          return refuse(409, 'parent_pin_required', 'Set a parent PIN first');
        if (body.acknowledgedPolicy !== true)
          return refuse(
            409,
            'policy_ack_required',
            'Please confirm you have read how Quran Lock works',
          );
        const goal = await q.query<{ unit: string; ways: string }>(
          'select unit, ways from daily_portion_settings where learner_id = $1',
          [id],
        );
        if (!isGoalCompletable(goal.rows[0]))
          return refuse(
            409,
            'daily_goal_required',
            'Set a Daily Portion in ayahs, pages or juz, or one that can be memorized, first',
          );
        next.policyVersion = deps.policyVersion;
      }
      if (body.enabled !== undefined) next.enabled = body.enabled;

      // A Child Device can only ever lock itself; a Parent names the device.
      let wanted: string | null | undefined;
      if (req.child)
        wanted =
          enabling || body.deviceId !== undefined || body.iosStrength !== undefined
            ? req.child.deviceId
            : undefined;
      else wanted = body.deviceId ?? (enabling ? null : undefined);
      if (wanted === null) return refuse(409, 'device_required', 'Choose the phone to lock');
      const deviceChanged = wanted !== undefined && wanted !== next.deviceId;
      if (wanted !== undefined) {
        const dev = await q.query(
          `select 1 from child_devices
            where id = $1 and learner_id = $2 and parent_account_id = $3 and revoked_at is null`,
          [wanted, id, user.id],
        );
        if (dev.rows.length === 0) return refuse(404, 'not_found', 'Device not found');
        if (deviceChanged) {
          next.lastCheckinAt = null; // the new phone has not reported yet
          next.iosStrength = null; // a strength belongs to one phone's Screen Time setup
        }
        next.deviceId = wanted;
      }
      if (enabling && !cur?.enabled) next.lastCheckinAt = null;

      // iPhone only: the strength is chosen on the phone, and the lock cannot go on without it.
      const devicePlatform = next.deviceId
        ? ((
            await q.query<{ platform: Platform | null }>(
              'select platform from child_devices where id = $1',
              [next.deviceId],
            )
          ).rows[0]?.platform ?? null)
        : null;
      if (body.iosStrength !== undefined) {
        const gate = strengthGate({ isChildDevice: !!req.child, devicePlatform });
        if (gate) return refuse(gate.status, gate.code, gate.message);
        next.iosStrength = body.iosStrength;
      }
      if (next.enabled && (enabling || deviceChanged)) {
        const gate = enablingGate({ devicePlatform, strength: next.iosStrength });
        if (gate) return refuse(gate.status, gate.code, gate.message);
      }

      await q.query(
        `insert into quran_lock_settings
           (learner_id, enabled, lock_start_time, device_id, allowlist, email_alerts, require_adhkar,
            policy_version, last_checkin_at, ios_strength, updated_at)
         values ($1, $2, $3::time, $4, $5::jsonb, $6, $7, $8, $9, $10, $11)
         on conflict (learner_id) do update set
           enabled = excluded.enabled, lock_start_time = excluded.lock_start_time,
           device_id = excluded.device_id, allowlist = excluded.allowlist,
           email_alerts = excluded.email_alerts, require_adhkar = excluded.require_adhkar,
           policy_version = excluded.policy_version,
           last_checkin_at = excluded.last_checkin_at, ios_strength = excluded.ios_strength,
           updated_at = excluded.updated_at`,
        [
          id,
          next.enabled,
          next.lockStartTime,
          next.deviceId,
          JSON.stringify(next.allowlist),
          next.emailAlerts,
          next.requireAdhkar,
          next.policyVersion,
          next.lastCheckinAt,
          next.iosStrength,
          t,
        ],
      );
      return { view: await readView(q, id, t) };
    });
    if ('refused' in outcome) {
      const { status, code, message } = outcome.refused;
      return fail(reply, status, code, message);
    }
    return outcome.view;
  });

  app.post('/learners/:id/quran-lock/override', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, z.object({ id: uuid }), req.params);
    const body = parseInput(app, overrideBody, req.body);
    if (!(await ownChild(user.id, id))) return notFound(reply);
    if (!(await pinGate(req, reply, user.id, body.parentPin))) return;
    const t = now();
    const until = new Date(t.getTime() + body.minutes * 60_000);
    await db.asService((q) =>
      q.query(
        'insert into quran_lock_overrides (learner_id, created_at, expires_at, source) values ($1, $2, $3, $4)',
        [id, t, until, req.child ? 'child_device_pin' : 'parent_remote'],
      ),
    );
    return { overrideUntil: until.toISOString() };
  });

  app.delete('/learners/:id/quran-lock/override', async (req, reply) => {
    // Ending an unlock early is the Parent's call, not the child's.
    if (req.child) return fail(reply, 403, 'parent_only', 'Only a parent can end an unlock');
    const user = currentUser(req);
    const { id } = parseInput(app, z.object({ id: uuid }), req.params);
    if (!(await ownChild(user.id, id))) return notFound(reply);
    const t = now();
    await db.asService((q) =>
      q.query(
        'update quran_lock_overrides set expires_at = $2 where learner_id = $1 and expires_at > $2',
        [id, t],
      ),
    );
    return { overrideUntil: null };
  });

  app.get('/learners/:id/quran-lock/state', async (req, reply) => {
    const child = req.child;
    if (!child) return fail(reply, 403, 'child_device_only', 'Only the child device can read this');
    const { id } = parseInput(app, z.object({ id: uuid }), req.params);
    const { platform } = platformQuery.parse(req.query);
    const t = now();
    const serverNowMs = t.getTime();
    const off = (reason: 'moved' | null): DeviceState => ({
      enabled: false,
      locked: false,
      lockFromMs: 0,
      lockUntilMs: 0,
      unlockedUntilMs: null,
      serverNowMs,
      allowlist: [],
      reason,
      lockStartTime: DEFAULT_START,
      doneToday: false,
      requireAdhkar: false,
      adhkarDone: false,
      goalReady: true,
      timezone: null,
      today: t.toISOString().slice(0, 10),
    });

    return db.asService(async (q): Promise<DeviceState> => {
      // The phone says what it is at every sync, so one paired before platforms existed is
      // corrected the first time it opens Jariya. A platform already recorded is never overwritten.
      // Done even when the lock is off: the Parent screen needs to know the phone's kind.
      if (platform)
        await q.query('update child_devices set platform = $2 where id = $1 and platform is null', [
          child.deviceId,
          platform,
        ]);
      const s = (
        await q.query<{
          enabled: boolean;
          lock_start_time: string;
          device_id: string | null;
          allowlist: AllowlistEntry[];
          ios_strength: Strength | null;
          require_adhkar: boolean;
        }>(
          `select enabled, to_char(lock_start_time, 'HH24:MI') as lock_start_time, device_id, allowlist,
                  ios_strength, require_adhkar
             from quran_lock_settings where learner_id = $1`,
          [id],
        )
      ).rows[0];
      if (!s || !s.enabled) return off(null);
      // Another phone took over the lock (or this one was unpaired): tell this one to let go.
      if (s.device_id !== child.deviceId) return off('moved');
      // An iPhone with no strength has not been set up on the phone itself (for example a Parent
      // turned the lock on while the phone looked like an Android): nothing may lock it yet.
      const thisPlatform = (
        await q.query<{ platform: Platform | null }>(
          'select platform from child_devices where id = $1',
          [child.deviceId],
        )
      ).rows[0]?.platform;
      if (thisPlatform === 'ios' && !s.ios_strength) return off(null);

      await q.query('update quran_lock_settings set last_checkin_at = $2 where learner_id = $1', [
        id,
        t,
      ]);

      const goal = (
        await q.query<{ unit: string; ways: string; timezone: string }>(
          'select unit, ways, timezone from daily_portion_settings where learner_id = $1',
          [id],
        )
      ).rows[0];
      // No goal, or one that cannot be "completed" (reading in minutes only), must never leave
      // the phone locked. Either way of completing the day opens the lock.
      const goalCompletable = isGoalCompletable(goal);
      const timezone = goal?.timezone ?? 'UTC';

      const overrideUntil =
        (
          await q.query<{ until: Date | null }>(
            'select max(expires_at) as until from quran_lock_overrides where learner_id = $1 and expires_at > $2',
            [id, t],
          )
        ).rows[0]?.until ?? null;

      const inputs = {
        enabled: true,
        lockStartTime: s.lock_start_time,
        timezone,
        now: t,
        completedToday: false,
        goalCompletable,
        overrideUntil,
      };
      let lock = computeLockState(inputs);
      let doneToday = false;
      let adhkarDone = false;
      if (goalCompletable) {
        const day = (
          await q.query<{ completed: boolean; adhkar_morning: boolean; adhkar_evening: boolean }>(
            `select completed, adhkar_morning, adhkar_evening
               from daily_portion_days where learner_id = $1 and local_date = $2`,
            [id, lock.localDate],
          )
        ).rows[0];
        adhkarDone = !!day && (day.adhkar_morning || day.adhkar_evening);
        doneToday = dayCountsForLock(day, s.require_adhkar);
        if (doneToday) lock = computeLockState({ ...inputs, completedToday: true });
      }

      return {
        enabled: true,
        locked: lock.locked,
        lockFromMs: lock.lockFromMs,
        lockUntilMs: lock.lockUntilMs,
        unlockedUntilMs: lock.unlockedUntilMs,
        serverNowMs,
        allowlist: s.allowlist ?? [],
        reason: null,
        lockStartTime: normaliseTime(s.lock_start_time),
        doneToday,
        requireAdhkar: s.require_adhkar,
        adhkarDone,
        goalReady: goalCompletable,
        // The zone `lockStartTime` and `today` are in: the phone converts the start to its own clock.
        timezone: goal?.timezone ?? null,
        today: lock.localDate,
      };
    });
  });

  app.post('/learners/:id/quran-lock/tamper', async (req, reply) => {
    const child = req.child;
    if (!child) return fail(reply, 403, 'not_lock_device', 'Only the locked phone can report this');
    const { id } = parseInput(app, z.object({ id: uuid }), req.params);
    const body = parseInput(app, tamperBody, req.body);
    const t = now();

    const outcome = await db.asService(async (q) => {
      // Lock the row so two quick reports cannot both claim the 24h alert slot.
      const s = (
        await q.query<{
          enabled: boolean;
          device_id: string | null;
          email_alerts: boolean;
          last_alert_email_at: Date | null;
        }>(
          `select enabled, device_id, email_alerts, last_alert_email_at
             from quran_lock_settings where learner_id = $1 for update`,
          [id],
        )
      ).rows[0];
      if (!s || !s.enabled || s.device_id !== child.deviceId) return { refused: true } as const;

      await q.query(
        'insert into quran_lock_tamper (learner_id, device_id, type, at) values ($1, $2, $3, $4)',
        [id, child.deviceId, body.type, t],
      );

      if (!deps.mailer || !shouldSendAlertEmail(s.last_alert_email_at, t, s.email_alerts))
        return { refused: false, mailTo: null, previous: null } as const;
      const parent = (
        await q.query<{ email: string | null }>(
          `select u.email from learners l join auth.users u on u.id = l.account_id where l.id = $1`,
          [id],
        )
      ).rows[0];
      if (!parent?.email) return { refused: false, mailTo: null, previous: null } as const;
      await q.query(
        'update quran_lock_settings set last_alert_email_at = $2 where learner_id = $1',
        [id, t],
      );
      return { refused: false, mailTo: parent.email, previous: s.last_alert_email_at } as const;
    });
    if (outcome.refused)
      return fail(reply, 403, 'not_lock_device', 'Only the locked phone can report this');

    if (outcome.mailTo && deps.mailer) {
      try {
        await deps.mailer.send(tamperAlertEmail(outcome.mailTo));
      } catch (err) {
        // The report is stored either way. Hand the slot back so the next report can retry.
        // Log the error class only: transport errors can echo the recipient address.
        app.log.warn(
          { errorName: err instanceof Error ? err.name : 'unknown' },
          'quran lock alert email failed',
        );
        await db
          .asService((q) =>
            q.query(
              'update quran_lock_settings set last_alert_email_at = $3 where learner_id = $1 and last_alert_email_at = $2',
              [id, t, outcome.previous],
            ),
          )
          .catch((releaseErr: unknown) => {
            app.log.warn(
              { errorName: releaseErr instanceof Error ? releaseErr.name : 'unknown' },
              'quran-lock alert slot release failed',
            );
          });
      }
    }
    return reply.status(204).send();
  });
}
