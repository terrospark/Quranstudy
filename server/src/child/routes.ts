import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { deriveConsentStatus, type AccountRouteDeps } from '../account/routes.js';
import type { Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import {
  LOCK_MINUTES,
  MAX_DEVICES_PER_CHILD,
  MAX_FAILED_TRIES,
  PAIRING_TTL_MINUTES,
  revokeDevices,
} from './devices.js';
import { hashPin, verifyPin } from './pin.js';

const pinSchema = z.string().regex(/^\d{6}$/, 'The PIN must be 6 digits');
const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9_]{3,20}$/, 'Use 3 to 20 letters, numbers or underscores');
const labelSchema = z.string().trim().min(1).max(40);
const uuid = z.string().uuid();

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const WRONG = { error: { code: 'wrong_credentials', message: 'Wrong username or PIN' } };
const LOCKED = {
  error: { code: 'locked', message: 'Too many tries. Please wait 15 minutes and try again.' },
};

type Deps = Pick<AccountRouteDeps, 'db' | 'authAdmin' | 'now'> & { signedIn?: boolean };

async function hasConsent(q: Queryable, accountId: string, now: Date): Promise<boolean> {
  const { rows } = await q.query<{
    confirmed_at: Date | null;
    revoked_at: Date | null;
    expires_at: Date;
  }>('select confirmed_at, revoked_at, expires_at from parental_consents where account_id = $1', [
    accountId,
  ]);
  return deriveConsentStatus(rows, now) === 'confirmed';
}

async function failedTries(q: Queryable, key: string, now: Date): Promise<number> {
  const since = new Date(now.getTime() - LOCK_MINUTES * 60_000);
  const { rows } = await q.query<{ n: string }>(
    'select count(*) as n from child_login_attempts where key = $1 and at > $2',
    [key, since],
  );
  return Number(rows[0]?.n ?? 0);
}

const noteFailure = (q: Queryable, key: string, now: Date) =>
  q.query('insert into child_login_attempts (key, at) values ($1, $2)', [key, now]);

const clearFailures = (q: Queryable, key: string) =>
  q.query('delete from child_login_attempts where key = $1', [key]);

/** Parent-side child login: usernames, PINs, QR pairings and the device list. */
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
    const body = parseInput(app, z.object({ username: usernameSchema, pin: pinSchema }), req.body);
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
          error: { code: 'username_taken', message: 'That username is taken. Try another.' },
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
    const n = await revokeDevices(db, deps.authAdmin, { accountId: user.id, deviceId: id }, now());
    if (n === 0)
      return reply.status(404).send({ error: { code: 'not_found', message: 'Device not found' } });
    return reply.status(204).send();
  });

  app.put('/me/parent-pin', async (req) => {
    const user = currentUser(req);
    const body = parseInput(app, z.object({ pin: pinSchema }), req.body);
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
  async function startDevice(learnerId: string, accountId: string, label: string) {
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
        `insert into child_devices (learner_id, parent_account_id, auth_user_id, label, last_seen_at)
         values ($1, $2, $3, $4, $5)`,
        [learnerId, accountId, session.userId, label, now()],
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
          z.object({ token: z.string().min(20).max(100), deviceLabel: labelSchema }),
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
        const session = await startDevice(claimed.learner_id, claimed.account_id, body.deviceLabel);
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
          z.object({ username: usernameSchema, pin: pinSchema, deviceLabel: labelSchema }),
          req.body,
        );
        const key = `child:${body.username}`;
        const t = now();
        if ((await db.asService((q) => failedTries(q, key, t))) >= MAX_FAILED_TRIES) {
          return reply.status(429).send(LOCKED);
        }
        const found = await db.asService(async (q) => {
          const { rows } = await q.query<{
            learner_id: string;
            pin_hash: string;
            account_id: string;
          }>(
            `select c.learner_id, c.pin_hash, l.account_id
           from child_credentials c join learners l on l.id = c.learner_id
          where lower(c.username) = $1`,
            [body.username],
          );
          return rows[0] ?? null;
        });
        const ok = await verifyPin(body.pin, found?.pin_hash);
        if (!found || !ok) {
          await db.asService((q) => noteFailure(q, key, t));
          return reply.status(401).send(WRONG);
        }
        if (!(await db.asService((q) => hasConsent(q, found.account_id, t)))) {
          return reply.status(401).send(WRONG);
        }
        await db.asService((q) => clearFailures(q, key));
        const session = await startDevice(found.learner_id, found.account_id, body.deviceLabel);
        if (session === 'too_many') return reply.status(409).send(tooMany);
        return { session, learnerId: found.learner_id };
      },
    );
  }
  if (!deps.signedIn) return;
  // Runs inside the signed-in scope, behind childGuard: only a child device gets past it.
  app.post('/child/sign-out', async (req, reply) => {
    const child = req.child;
    if (!child)
      return reply
        .status(403)
        .send({ error: { code: 'forbidden', message: 'Not a child device' } });
    const body = parseInput(app, z.object({ parentPin: pinSchema }), req.body);
    const accountId = currentUser(req).id;
    const key = `parent:${accountId}`;
    const t = now();
    if ((await db.asService((q) => failedTries(q, key, t))) >= MAX_FAILED_TRIES) {
      return reply.status(429).send(LOCKED);
    }
    const stored = await db.asService(async (q) => {
      const { rows } = await q.query<{ pin_hash: string }>(
        'select pin_hash from parent_pins where account_id = $1',
        [accountId],
      );
      return rows[0]?.pin_hash ?? null;
    });
    if (!(await verifyPin(body.parentPin, stored))) {
      await db.asService((q) => noteFailure(q, key, t));
      return reply.status(401).send({ error: { code: 'wrong_pin', message: 'Wrong parent PIN' } });
    }
    await db.asService((q) => clearFailures(q, key));
    await revokeDevices(db, authAdmin, { deviceId: child.deviceId }, t);
    return reply.status(204).send();
  });
}
