import { deriveConsentStatus } from '../account/routes.js';
import type { Db, Queryable } from '../db/db.js';
import { LOCK_MINUTES, MAX_FAILED_TRIES, parentTryKey } from './devices.js';
import { verifyPin } from './pin.js';

export type PinCheck = 'ok' | 'wrong_pin' | 'locked' | 'no_pin';

export const LOCKED = {
  error: { code: 'locked', message: 'Too many wrong tries. Wait 15 minutes, then try again.' },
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

export interface TryLimit {
  key: string;
  max: number;
}

/**
 * Takes one PIN try against each limit, atomically: under a lock per key, it checks that no
 * limit is reached and records the try as a failure before the PIN is checked. Checking and
 * recording in separate steps let parallel guesses all pass the check before any failure was
 * written, so many more than `max` could be tried. Returns the recorded rows (pass them to
 * `releaseTries` when the PIN was right), or null when a limit is reached.
 */
export async function takeTry(db: Db, limits: TryLimit[], now: Date): Promise<string[] | null> {
  // One fixed order, so two requests over the same keys cannot each hold the other's lock.
  const sorted = [...limits].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return db.asService(async (q) => {
    for (const { key } of sorted) {
      await q.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`pin-try:${key}`]);
    }
    // Tries older than the lock-out are never read again, and one may hold an internet address, so
    // none is kept. `skip locked`: two requests clearing the same rows must not block each other.
    await q.query(
      `delete from child_login_attempts where id in (
         select id from child_login_attempts where at <= $1 for update skip locked)`,
      [new Date(now.getTime() - LOCK_MINUTES * 60_000)],
    );
    for (const { key, max } of sorted) {
      if ((await failedTries(q, key, now)) >= max) return null;
    }
    const ids: string[] = [];
    for (const { key } of sorted) {
      const { rows } = await q.query<{ id: string }>(
        'insert into child_login_attempts (key, at) values ($1, $2) returning id::text',
        [key, now],
      );
      ids.push(rows[0]!.id);
    }
    return ids;
  });
}

/** Undoes the tries `takeTry` recorded, once the PIN turned out to be right. */
export const releaseTries = (q: Queryable, ids: string[]) =>
  q.query('delete from child_login_attempts where id = any($1::bigint[])', [ids]);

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
  const key = parentTryKey(accountId);
  const stored = await db.asService(async (q) => {
    const { rows } = await q.query<{ pin_hash: string }>(
      'select pin_hash from parent_pins where account_id = $1',
      [accountId],
    );
    return rows[0]?.pin_hash ?? null;
  });
  if (stored === null) return 'no_pin';
  // The try is counted before the (slow) check; a right PIN clears the count.
  if (!(await takeTry(db, [{ key, max: MAX_FAILED_TRIES }], now))) return 'locked';
  if (!(await verifyPin(pin, stored))) return 'wrong_pin';
  await db.asService((q) => clearFailures(q, key));
  return 'ok';
}

export function pinErrorReply(r: Exclude<PinCheck, 'ok'>): { status: number; body: object } {
  switch (r) {
    case 'locked':
      return { status: 429, body: LOCKED };
    case 'wrong_pin':
      return {
        status: 401,
        body: { error: { code: 'wrong_pin', message: 'That is not the Parent PIN. Try again.' } },
      };
    case 'no_pin':
      return {
        status: 409,
        body: {
          error: { code: 'parent_pin_required', message: 'Set a Parent PIN first.' },
        },
      };
  }
}
