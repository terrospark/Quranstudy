import type { Queryable } from '../db/db.js';

/** Adds ayat practised on a local day to the learner's hifz_days tally. */
export async function addHifzDay(
  q: Queryable,
  learnerId: string,
  day: string,
  ayat: number,
): Promise<void> {
  if (ayat <= 0) return;
  await q.query(
    `insert into hifz_days (learner_id, day, ayat) values ($1, $2, $3)
     on conflict (learner_id, day) do update set ayat = hifz_days.ayat + excluded.ayat`,
    [learnerId, day, ayat],
  );
}
