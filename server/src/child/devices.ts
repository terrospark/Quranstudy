import type { FastifyBaseLogger, FastifyReply, FastifyRequest } from 'fastify';
import type { AuthAdmin } from '../account/routes.js';
import type { Db } from '../db/db.js';

/** Set on requests that come from a signed-in child device (see childGuard). */
export interface ChildPrincipal {
  deviceId: string;
  learnerId: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    child: ChildPrincipal | null;
  }
}

export const MAX_DEVICES_PER_CHILD = 3;
export const PAIRING_TTL_MINUTES = 10;
export const MAX_FAILED_TRIES = 5;
export const LOCK_MINUTES = 15;

/** The lock-out key of a Parent PIN in child_login_attempts. */
export const parentTryKey = (accountId: string) => `parent:${accountId}`;

/** Stands in for a revoked phone's name: the column may not be empty. */
export const REVOKED_LABEL = 'Signed out';

/**
 * Marks matching devices revoked (takes effect on their next request) and removes their hidden
 * login users, best effort. Scope: every device of an account, or of one learner.
 *
 * The row outlives the profile so a still-valid token is refused, but only its random ids are
 * needed for that: the phone's name, system and last use are cleared, as the privacy policy says.
 */
export async function revokeDevices(
  db: Db,
  authAdmin: AuthAdmin,
  scope: { accountId?: string; learnerId?: string; deviceId?: string },
  now: Date,
  log?: Pick<FastifyBaseLogger, 'warn'>,
): Promise<number> {
  const rows = await db.asService(async (q) => {
    const { rows } = await q.query<{ id: string; auth_user_id: string }>(
      `update child_devices
          set revoked_at = $4, label = $5, last_seen_at = null, platform = null
        where revoked_at is null
          and ($1::uuid is null or parent_account_id = $1)
          and ($2::uuid is null or learner_id = $2)
          and ($3::uuid is null or id = $3)
        returning id, auth_user_id`,
      [
        scope.accountId ?? null,
        scope.learnerId ?? null,
        scope.deviceId ?? null,
        now,
        REVOKED_LABEL,
      ],
    );
    // A revoked phone can no longer be the Quran Lock device, and a lock with no phone locks
    // nothing: turn it off, so the Parent is not told it is on and can choose another phone.
    if (rows.length > 0) {
      await q.query(
        'update quran_lock_settings set enabled = false, device_id = null, ios_strength = null, updated_at = $2 where device_id = any($1::uuid[])',
        [rows.map((r) => r.id), now],
      );
    }
    return rows;
  });
  const results = await Promise.allSettled(rows.map((r) => authAdmin.deleteUser(r.auth_user_id)));
  // The device is already revoked; a login left behind is only logged, never surfaced to the parent.
  results.forEach((r, i) => {
    if (r.status === 'rejected')
      log?.warn(
        { err: r.reason, deviceId: rows[i]!.id },
        'could not delete a revoked device login',
      );
  });
  return rows.length;
}

/** Routes a child device may call. The learner in the path must be the device's own learner. */
const LEARNER_AREAS =
  /^\/v1\/learners\/([0-9a-f-]{36})\/(daily-portion|hifz|reading|plans|vocab|habits|reviews|profile|lessons|quran-lessons|grammar|word-path|settings|quran-lock|teacher)(\/.*)?$/i;
const OPEN_PATHS = new Set(['/v1/me', '/v1/algorithm-version', '/v1/lessons']);

export function childMayCall(method: string, path: string, learnerId: string): boolean {
  if (method === 'POST' && (path === '/v1/child/sign-out' || path === '/v1/child/verify-pin'))
    return true;
  // Each path in a batch is checked again on its own.
  if (method === 'POST' && path === '/v1/batch') return true;
  if (method === 'GET' && OPEN_PATHS.has(path)) return true;
  const m = LEARNER_AREAS.exec(path);
  return !!m && m[1]!.toLowerCase() === learnerId.toLowerCase();
}

const unauthorized = (reply: FastifyReply, message: string) =>
  reply.status(401).send({ error: { code: 'unauthorized', message } });

/**
 * preHandler for the signed-in scope. A normal account passes through. A child device user is
 * looked up (revoked or unknown devices get 401, so "Sign out" is instant), acts as its parent's
 * account for the existing progress routes, and may only reach the allow-listed routes for its
 * own learner.
 */
export function childGuard(db: Db, now: () => Date) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    req.child = null;
    if (!req.user) return;
    // Runs before every signed-in request, so it is a single read with no transaction.
    const [device = null] = await db.readAsService<{
      id: string;
      learner_id: string | null;
      parent_account_id: string | null;
      revoked_at: Date | null;
      last_seen_at: Date | null;
    }>(
      `select id, learner_id, parent_account_id, revoked_at, last_seen_at
         from child_devices where auth_user_id = $1`,
      [req.user.id],
    );
    if (!device) return; // an ordinary account
    if (device.revoked_at || !device.learner_id || !device.parent_account_id)
      return unauthorized(reply, 'This device was signed out');

    const path = req.url.split('?')[0]!;
    if (!childMayCall(req.method, path, device.learner_id)) {
      return reply.status(403).send({
        error: { code: 'forbidden', message: 'This is not available on a child profile' },
      });
    }
    req.child = { deviceId: device.id, learnerId: device.learner_id };
    req.user = { id: device.parent_account_id, email: null };

    const t = now();
    if (!device.last_seen_at || t.getTime() - device.last_seen_at.getTime() > 5 * 60_000) {
      await db.asService((q) =>
        q.query('update child_devices set last_seen_at = $2 where id = $1 and revoked_at is null', [
          device.id,
          t,
        ]),
      );
    }
  };
}
