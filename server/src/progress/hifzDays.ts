import type { Queryable } from '../db/db.js';

/**
 * Adds ayat practised on a local day to the learner's hifz_days tally.
 * Best effort: the day is a record of practice, so a failed write (for example before the
 * table exists) rolls back to a savepoint and never fails the status or review it rides on.
 */
export async function addHifzDay(
  q: Queryable,
  learnerId: string,
  day: string,
  ayat: number,
  warn: (message: string) => void = () => {},
): Promise<void> {
  if (ayat <= 0) return;
  await q.query('savepoint hifz_day');
  try {
    await q.query(
      `insert into hifz_days (learner_id, day, ayat) values ($1, $2, $3)
       on conflict (learner_id, day) do update set ayat = hifz_days.ayat + excluded.ayat`,
      [learnerId, day, ayat],
    );
    await q.query('release savepoint hifz_day');
  } catch (err) {
    await q.query('rollback to savepoint hifz_day');
    warn(`hifz_days write skipped: ${(err as Error).message}`);
  }
}
