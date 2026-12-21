import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AccountRouteDeps } from '../account/routes.js';
import { currentUser, parseInput } from '../http.js';
import {
  MAX_DEVICES_PER_CHILD,
  MAX_FAILED_TRIES,
  PAIRING_TTL_MINUTES,
  revokeDevices,
} from './devices.js';
import {
  clearFailures,
  hasConsent,
  LOCKED,
  pinErrorReply,
  releaseTries,
  takeTry,
  verifyParentPin,
  type TryLimit,
} from './parentPin.js';
import { PLATFORMS, type Platform } from '../quranLock/iphone.js';
import { hashPin, verifyPin } from './pin.js';

/** The longest sign-in name a parent may give a child, counted in characters. */
export const SIGN_IN_NAME_MAX = 30;

const pinSchema = z.string().regex(/^\d{6}$/, 'The PIN must be 6 digits');
/**
 * For choosing a new PIN: also refuses the PINs guessed first (one digit repeated, a run up or
 * down, a repeated pair or triple). Sign-in still accepts them, so existing PINs keep working.
 */
const newPinSchema = pinSchema.refine((p) => !isGuessablePin(p), {
  message: 'That PIN is easy to guess. Choose another.',
});

export function isGuessablePin(pin: string): boolean {
  const d = [...pin].map(Number);
  const steps = d.slice(1).map((x, i) => x - d[i]!);
  if (steps.every((s) => s === 0)) return true; // 111111
  if (steps.every((s) => s === 1) || steps.every((s) => s === -1)) return true; // 123456, 654321
  if (/^(\d\d)\1\1$/.test(pin)) return true; // 121212
  if (/^(\d\d\d)\1$/.test(pin)) return true; // 123123
  if (/^(\d)\1(\d)\2(\d)\3$/.test(pin)) return true; // 112233
  return false;
}

/**
 * Failed child sign-ins allowed from one client address in the lock window, across every
 * child: the per-child limit alone lets one client try a common PIN on many children.
 */
export const MAX_FAILED_TRIES_PER_CLIENT = 15;
/** One spelling for a name however the keyboard composed it, with tidy spaces. */
export const tidySignInName = (name: string) => name.normalize('NFC').replace(/\s+/g, ' ').trim();
/** Names are the same whatever their capitals. */
const sameSignInName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/**
 * A child's sign-in name is whatever the parent types: any script, capitals, spaces. It only has
 * to be 1 to 30 characters, and different from the parent's other children.
 */
const usernameSchema = z
  .string()
  .transform(tidySignInName)
  .refine((n) => {
    const length = [...n].length;
    return length >= 1 && length <= SIGN_IN_NAME_MAX && !/\p{Cc}/u.test(n);
  }, `Use 1 to ${SIGN_IN_NAME_MAX} characters`);
/** The parent's email tells families apart, so two of them can use the same child name. */
const parentEmailSchema = z.string().trim().toLowerCase().max(254).email('Type the parent email');
const labelSchema = z.string().trim().min(1).max(40);
const uuid = z.string().uuid();

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const WRONG = { error: { code: 'wrong_credentials', message: 'Wrong email, name or PIN' } };

type Deps = Pick<AccountRouteDeps, 'db' | 'authAdmin' | 'now'> & {
  signedIn?: boolean;
  /**
   * True when req.ip is the real client (TRUST_PROXY is set). Otherwise every request has the
   * proxy's address, and a per-address limit would lock every child out at once.
   */
  clientAddressKnown?: boolean;
};

/** Parent-side child login: sign-in names, PINs, QR pairings and the device list. */
export async function childParentRoutes(app: FastifyInstance, deps: Deps) {
  const { db } = deps;
  const now = deps.now ?? (() => new Date());

  /** The learner must be a child of the caller, and the account's consent must be confirmed. */
  async function ownChild(accountId: string, learnerId: string) {
    return db.asService(async (q) => {
      const { rows } = await q.query<{ id: string }>(
        "select id from learners where id = $1 and account_id = $2 and kind = 'child'",
        [learnerId, accountId],
      );
      if (!rows[0]) return 'not_found' as const;
      return (await hasConsent(q, accountId, now())) ? ('ok' as const) : ('no_consent' as const);
    });
  }

  const guard = async (
    accountId: string,
    learnerId: string,
    reply: import('fastify').FastifyReply,
  ) => {
    const r = await ownChild(accountId, learnerId);
    if (r === 'not_found') {
      reply.status(404).send({ error: { code: 'not_found', message: 'Child not found' } });
      return false;
    }
    if (r === 'no_consent') {
      reply.status(403).send({
        error: { code: 'consent_required', message: 'Parental consent is needed first' },
      });
      return false;
    }
    return true;
  };

  app.put('/learners/:id/login', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, z.object({ id: uuid }), req.params);
    const body = parseInput(
      app,
      z.object({ username: usernameSchema, pin: newPinSchema }),
      req.body,
    );
    if (!(await guard(user.id, id, reply))) return;
    const pinHash = await hashPin(body.pin);
    try {
      await db.asService((q) =>
        q.query(
          `insert into child_credentials (learner_id, username, pin_hash) values ($1, $2, $3)
           on conflict (learner_id) do update
             set username = excluded.username, pin_hash = excluded.pin_hash, updated_at = now()`,
          [id, body.username, pinHash],
        ),
      );
    } catch (e) {
      if ((e as { code?: string }).code === '23505') {
        return reply.status(409).send({
          // Only ever the parent's own children: names are kept apart per family.
          error: {
            code: 'username_taken',
            message: 'Another of your children already uses that name.',
          },
        });
      }
      throw e;
    }
    return { username: body.username };
  });

  app.get('/learners/:id/login', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, z.object({ id: uuid }), req.params);
    if (!(await guard(user.id, id, reply))) return;
    const username = await db.asService(async (q) => {
      const { rows } = await q.query<{ username: string }>(
        'select username from child_credentials where learner_id = $1',
        [id],
      );
      return rows[0]?.username ?? null;
    });
    return { username };
  });

  app.post('/learners/:id/pairings', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, z.object({ id: uuid }), req.params);
    if (!(await guard(user.id, id, reply))) return;
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now().getTime() + PAIRING_TTL_MINUTES * 60_000);
    await db.asService((q) =>
      q.query(
        'insert into child_pairings (learner_id, token_hash, expires_at) values ($1, $2, $3)',
        [id, sha256(token), expiresAt],
      ),
    );
    return { token, expiresAt: expiresAt.toISOString() };
  });

  app.get('/learners/:id/devices', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, z.object({ id: uuid }), req.params);
    const r = await ownChild(user.id, id);
    if (r === 'not_found')
      return reply.status(404).send({ error: { code: 'not_found', message: 'Child not found' } });
    const devices = await db.asService(async (q) => {
      const { rows } = await q.query(
        `select id, label, created_at, last_seen_at from child_devices
          where learner_id = $1 and revoked_at is null order by created_at`,
        [id],
      );
      return rows.map((d) => ({
        id: d.id as string,
        label: d.label as string,
        createdAt: (d.created_at as Date).toISOString(),
        lastSeenAt: d.last_seen_at ? (d.last_seen_at as Date).toISOString() : null,
      }));
    });
    return { devices };
  });

  app.delete('/devices/:id', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, z.object({ id: uuid }), req.params);
    const n = await revokeDevices(
      db,
      deps.authAdmin,
      { accountId: user.id, deviceId: id },
      now(),
      req.log,
    );
    if (n === 0)
      return reply.status(404).send({ error: { code: 'not_found', message: 'Device not found' } });
    return reply.status(204).send();
  });

  app.put('/me/parent-pin', async (req) => {
    const user = currentUser(req);
    const body = parseInput(app, z.object({ pin: newPinSchema }), req.body);
    const pinHash = await hashPin(body.pin);
    await db.asService((q) =>
      q.query(
        `insert into parent_pins (account_id, pin_hash) values ($1, $2)
         on conflict (account_id) do update set pin_hash = excluded.pin_hash, updated_at = now()`,
        [user.id, pinHash],
      ),
    );
    return { set: true };
  });

  app.get('/me/parent-pin', async (req) => {
    const user = currentUser(req);
    const set = await db.asService(async (q) => {
      const { rows } = await q.query('select 1 from parent_pins where account_id = $1', [user.id]);
      return rows.length > 0;
    });
    return { set };
  });
}

/** Child-device sign-in (public, rate limited) and sign-out. */
export async function childDeviceRoutes(app: FastifyInstance, deps: Deps) {
  const { db, authAdmin } = deps;
  const now = deps.now ?? (() => new Date());

  /** Creates the hidden login and the device row, or says why not. */
  async function startDevice(
    learnerId: string,
    accountId: string,
    label: string,
    platform?: Platform,
  ) {
    const active = await db.asService(async (q) => {
      const { rows } = await q.query<{ n: string }>(
        'select count(*) as n from child_devices where learner_id = $1 and revoked_at is null',
        [learnerId],
      );
      return Number(rows[0]?.n ?? 0);
    });
    if (active >= MAX_DEVICES_PER_CHILD) return 'too_many' as const;
    const session = await authAdmin.createDeviceSession();
    await db.asService((q) =>
      q.query(
        `insert into child_devices (learner_id, parent_account_id, auth_user_id, label, last_seen_at, platform)
         values ($1, $2, $3, $4, $5, $6)`,
        [learnerId, accountId, session.userId, label, now(), platform ?? null],
      ),
    );
    return session;
  }

  const tooMany = {
    error: {
      code: 'too_many_devices',
      message: `This profile is already signed in on ${MAX_DEVICES_PER_CHILD} devices. Ask your parent to sign one out.`,
    },
  };

  if (!deps.signedIn) {
    app.post(
      '/pairings/redeem',
      { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
      async (req, reply) => {
        const body = parseInput(
          app,
          z.object({
            token: z.string().min(20).max(100),
            deviceLabel: labelSchema,
            platform: z.enum(PLATFORMS).optional(),
          }),
          req.body,
        );
        const t = now();
        // Claim the token atomically so two scans cannot both succeed.
        const claimed = await db.asService(async (q) => {
          const { rows } = await q.query<{ learner_id: string; account_id: string }>(
            `update child_pairings p set used_at = $2
           from learners l
          where p.token_hash = $1 and p.used_at is null and p.expires_at > $2 and l.id = p.learner_id
          returning p.learner_id, l.account_id`,
            [sha256(body.token), t],
          );
          const row = rows[0];
          if (!row) return null;
          return (await hasConsent(q, row.account_id, t)) ? row : null;
        });
        if (!claimed) {
          return reply.status(400).send({
            error: {
              code: 'invalid_pairing',
              message: 'This code has expired. Ask your parent for a new one.',
            },
          });
        }
        const session = await startDevice(
          claimed.learner_id,
          claimed.account_id,
          body.deviceLabel,
          body.platform,
        );
        if (session === 'too_many') return reply.status(409).send(tooMany);
        return { session, learnerId: claimed.learner_id };
      },
    );

    app.post(
      '/child/login',
      { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } },
      async (req, reply) => {
        const body = parseInput(
          app,
          z.object({
            parentEmail: parentEmailSchema,
            username: usernameSchema,
            pin: pinSchema,
            deviceLabel: labelSchema,
            platform: z.enum(PLATFORMS).optional(),
          }),
          req.body,
        );
        // Counted per family and name, whatever the capitals. Hashed so the table of tries
        // holds no email address.
        const key = `child:${sha256(`${body.parentEmail}\n${body.username.toLowerCase()}`)}`;
        const t = now();
        const limits: TryLimit[] = [{ key, max: MAX_FAILED_TRIES }];
        if (deps.clientAddressKnown && req.ip) {
          limits.push({ key: `child-client:${req.ip}`, max: MAX_FAILED_TRIES_PER_CLIENT });
        }
        // Counted before the (slow) check, so parallel guesses cannot all slip under the limit.
        const tries = await takeTry(db, limits, t);
        if (!tries) return reply.status(429).send(LOCKED);
        // The family's few children are read by the parent's email and the name is matched
        // here, so capitals in any script compare the same way whatever the database's locale.
        const found = await db.asService(async (q) => {
          const { rows } = await q.query<{
            learner_id: string;
            pin_hash: string;
            account_id: string;
            username: string;
          }>(
            `select c.learner_id, c.pin_hash, c.account_id, c.username
           from auth.users u join child_credentials c on c.account_id = u.id
          where lower(u.email) = $1`,
            [body.parentEmail],
          );
          const same = rows.filter((r) => sameSignInName(r.username, body.username));
          return same.find((r) => r.username === body.username) ?? same[0] ?? null;
        });
        const ok = await verifyPin(body.pin, found?.pin_hash);
        if (!found || !ok) return reply.status(401).send(WRONG);
        if (!(await db.asService((q) => hasConsent(q, found.account_id, t)))) {
          return reply.status(401).send(WRONG);
        }
        await db.asService(async (q) => {
          await releaseTries(q, tries);
          await clearFailures(q, key);
        });
        const session = await startDevice(
          found.learner_id,
          found.account_id,
          body.deviceLabel,
          body.platform,
        );
        if (session === 'too_many') return reply.status(409).send(tooMany);
        return { session, learnerId: found.learner_id };
      },
    );
  }
  if (!deps.signedIn) return;
  // Runs inside the signed-in scope, behind childGuard: only a child device gets past it.
  // Checks the Parent PIN and nothing else: the child's Quran Lock screen asks before it opens its
  // controls. It counts toward the same lock-out as sign-out. A missing PIN is said plainly
  // (409 parent_pin_required), as saving a lock setting already does, so the phone can tell the
  // parent to set one instead of calling a PIN that does not exist wrong.
  app.post('/child/verify-pin', async (req, reply) => {
    if (!req.child)
      return reply
        .status(403)
        .send({ error: { code: 'forbidden', message: 'Not a child device' } });
    const body = parseInput(app, z.object({ parentPin: pinSchema }), req.body);
    const check = await verifyParentPin(db, currentUser(req).id, body.parentPin, now());
    if (check !== 'ok') {
      const r = pinErrorReply(check);
      return reply.status(r.status).send(r.body);
    }
    return reply.status(204).send();
  });
  app.post('/child/sign-out', async (req, reply) => {
    const child = req.child;
    if (!child)
      return reply
        .status(403)
        .send({ error: { code: 'forbidden', message: 'Not a child device' } });
    const body = parseInput(app, z.object({ parentPin: pinSchema }), req.body);
    const accountId = currentUser(req).id;
    const t = now();
    const check = await verifyParentPin(db, accountId, body.parentPin, t);
    if (check !== 'ok') {
      const r = pinErrorReply(check);
      return reply.status(r.status).send(r.body);
    }
    await revokeDevices(db, authAdmin, { deviceId: child.deviceId }, t, req.log);
    return reply.status(204).send();
  });
}
