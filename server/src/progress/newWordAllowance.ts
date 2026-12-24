import type { Queryable } from '../db/db.js';
import { calculateNewWordLimit, type WorkloadConfig } from './workload.js';

export interface NewWordAllowance {
  /** New words the learner may start today, after the backlog has lowered it. */
  limit: number;
  /** What is left of it. */
  remaining: number;
}

/**
 * The one answer to "how many new words today?", for the route that offers words and the route that
 * accepts them. A word started today is due today, but it is not backlog: counting it would lower
 * the limit with every word started, and refuse words already offered.
 */
export async function newWordAllowance(
  q: Queryable,
  learnerId: string,
  today: string,
): Promise<NewWordAllowance> {
  const { rows: settingsRows } = await q.query<{
    new_words_per_day: number;
    max_vocab_reviews: number;
    max_new_words: number;
    min_new_words: number;
  }>(
    `select coalesce(new_words_per_day, 10)::int as new_words_per_day,
            coalesce(max_vocab_reviews, 30)::int as max_vocab_reviews,
            coalesce(max_new_words, 10)::int as max_new_words,
            coalesce(min_new_words, 0)::int as min_new_words
       from learner_settings where learner_id = $1`,
    [learnerId],
  );
  const settings = settingsRows[0];
  const config: WorkloadConfig = {
    newWordsPerDay: settings?.new_words_per_day ?? 10,
    maxVocabularyReviews: settings?.max_vocab_reviews ?? 30,
    maxNewWords: settings?.max_new_words ?? 10,
    minNewWords: settings?.min_new_words ?? 0,
  };
  // Older rows may have no started_on; they are backlog, so "is distinct from" and not "<>".
  const { rows } = await q.query<{ backlog: number; started_today: number }>(
    `select (count(*) filter (where due_on <= $2::date and started_on is distinct from $2::date))::int as backlog,
            (count(*) filter (where started_on = $2::date))::int as started_today
       from word_progress where learner_id = $1`,
    [learnerId, today],
  );
  const limit = calculateNewWordLimit(rows[0]?.backlog ?? 0, config.newWordsPerDay, config);
  return { limit, remaining: Math.max(0, limit - (rows[0]?.started_today ?? 0)) };
}
