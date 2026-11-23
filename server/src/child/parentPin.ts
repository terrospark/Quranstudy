import { deriveConsentStatus } from '../account/routes.js';
import type { Db, Queryable } from '../db/db.js';
import { LOCK_MINUTES, MAX_FAILED_TRIES } from './devices.js';
import { verifyPin } from './pin.js';

export type PinCheck = 'ok' | 'wrong_pin' | 'locked' | 'no_pin';

export const LOCKED = {
  error: { code: 'locked', message: 'Too many tries. Please wait 15 minutes and try again.' },
};

export async function hasConsent(q: Queryable, accountId: string, now: Date): Promise<boolean> {
  const { rows } = await q.query<{
    confirmed_at: Date | null;
    revoked_at: Date | null;
    expires_at: Date;
  }>('select confirmed_at, revoked_at, expires_at from parental_consents where account_id = $1', [
    accountId,
  ]);
  return deriveConsentStatus(rows, now) === 'confirmed';
}

export async function failedTries(q: Queryable, key: string, now: Date): Promise<number> {
  const since = new Date(now.getTime() - LOCK_MINUTES * 60_000);
  const { rows } = await q.query<{ n: string }>(
    'select count(*) as n from child_login_attempts where key = $1 and at > $2',
    [key, since],
  );
  return Number(rows[0]?.n ?? 0);
}

export const noteFailure = (q: Queryable, key: string, now: Date) =>
  q.query('insert into child_login_attempts (key, at) values ($1, $2)', [key, now]);

export const clearFailures = (q: Queryable, key: string) =>
  q.query('delete from child_login_attempts where key = $1', [key]);

/**
 * Checks a Parent PIN with the shared lock-out (5 wrong tries, then 15 minutes). The lock-out key
 * is per parent account, so every route that asks for the PIN counts toward the same limit.
 */
export async function verifyParentPin(
  db: Db,
  accountId: string,
  pin: string,
  now: Date,
): Promise<PinCheck> {
  const key = `parent:${accountId}`;
  if ((await db.asService((q) => failedTries(q, key, now))) >= MAX_FAILED_TRIES) return 'locked';
  const stored = await db.asService(async (q) => {
    const { rows } = await q.query<{ pin_hash: string }>(
      'select pin_hash from parent_pins where account_id = $1',
      [accountId],
    );
    return rows[0]?.pin_hash ?? null;
  });
  if (stored === null) return 'no_pin';
  if (!(await verifyPin(pin, stored))) {
    await db.asService((q) => noteFailure(q, key, now));
    return 'wrong_pin';
  }
  await db.asService((q) => clearFailures(q, key));
  return 'ok';
}

export function pinErrorReply(r: Exclude<PinCheck, 'ok'>): { status: number; body: object } {
  switch (r) {
    case 'locked':
      return { status: 429, body: LOCKED };
    case 'wrong_pin':
      return { status: 401, body: { error: { code: 'wrong_pin', message: 'Wrong parent PIN' } } };
    case 'no_pin':
      return {
        status: 409,
        body: {
          error: { code: 'parent_pin_required', message: 'Set a parent PIN first' },
        },
      };
  }
}
