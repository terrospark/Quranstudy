import type { Queryable } from '../db/db.js';
import { currentSchedulerVersion, scheduleWordReview, type StoredWordCard, type WordRating } from './fsrs.js';

export type WordReviewResult = {
  item_type: 'word';
  key: string;
  rating: WordRating;
  state: 'learning' | 'mastered';
  stability: number;
  difficulty: number;
  due_on: string;
  last_reviewed_at: string;
  scheduled_days: number;
  reps: number;
  lapses: number;
  lemma: string;
  streak: number;
};

type ReviewWordOptions = {
  queryable: Queryable;
  learnerId: string;
  lemma: string;
  example: string;
  rating: WordRating;
  today: string;
  requestId?: string;
  requireStarted?: boolean;
};

/** Applies a word rating and its replay record in the caller's transaction. */
export async function reviewWord(options: ReviewWordOptions): Promise<WordReviewResult | null> {
  const { queryable: q, learnerId, lemma, example, rating, today, requestId } = options;
  // Serialize concurrent ratings for the card, including the first rating before a row exists.
  await q.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [
    `word-card:${learnerId}:${lemma}`,
  ]);
  if (requestId) {
    await q.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [
      `word-request:${learnerId}:${requestId}`,
    ]);
    const replay = await q.query<{ result: WordReviewResult }>(
      `select result from progress_review_events where learner_id = $1 and request_id = $2`,
      [learnerId, requestId],
    );
    if (replay.rows[0]) return replay.rows[0].result;
  }

  const currentResult = await q.query<
    StoredWordCard & { streak: number; example: string | null }
  >(
    `select stability, difficulty, fsrs_state, scheduled_days, reps, lapses,
            last_reviewed_at, to_char(last_reviewed_on, 'YYYY-MM-DD') as last_reviewed_on,
            to_char(due_on, 'YYYY-MM-DD') as due_on, streak, example
       from word_progress where learner_id = $1 and lemma = $2 for update`,
    [learnerId, lemma],
  );
  const current = currentResult.rows[0];
  if (!current && options.requireStarted) return null;
  const schedule = scheduleWordReview(current ?? null, rating, today);
  const streak = rating === 'again' ? 0 : (current?.streak ?? 0) + 1;
  const result: WordReviewResult = {
    item_type: 'word',
    key: lemma,
    rating,
    state: schedule.state,
    stability: schedule.stability,
    difficulty: schedule.difficulty,
    due_on: schedule.due_on,
    last_reviewed_at: '',
    scheduled_days: schedule.scheduled_days,
    reps: schedule.reps,
    lapses: schedule.lapses,
    lemma,
    streak,
  };
  await q.query(
    `insert into word_progress
       (learner_id, lemma, state, due_on, streak, example, stability, difficulty, fsrs_state,
        scheduled_days, reps, lapses, last_rating, scheduler_version, last_reviewed_at,
        last_reviewed_on, started_on, updated_at)
     values ($1, $2, $3, $4::date, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, now(),
             $15::date, $15::date, now())
     on conflict (learner_id, lemma) do update set
       state = excluded.state, due_on = excluded.due_on, streak = excluded.streak,
       stability = excluded.stability, difficulty = excluded.difficulty,
       fsrs_state = excluded.fsrs_state, scheduled_days = excluded.scheduled_days,
       reps = excluded.reps, lapses = excluded.lapses, last_rating = excluded.last_rating,
       scheduler_version = excluded.scheduler_version, last_reviewed_at = now(),
       last_reviewed_on = excluded.last_reviewed_on,
       updated_at = now()`,
    [
      learnerId,
      lemma,
      schedule.state,
      schedule.due_on,
      streak,
      current?.example ?? example,
      schedule.stability,
      schedule.difficulty,
      schedule.fsrs_state,
      schedule.scheduled_days,
      schedule.reps,
      schedule.lapses,
      schedule.last_rating,
      currentSchedulerVersion(),
      today,
    ],
  );
  const reviewed = await q.query<{ last_reviewed_at: Date }>(
    `select last_reviewed_at from word_progress where learner_id = $1 and lemma = $2`,
    [learnerId, lemma],
  );
  result.last_reviewed_at = reviewed.rows[0]!.last_reviewed_at.toISOString();
  if (requestId) {
    await q.query(
      `insert into progress_review_events (learner_id, item_type, item_key, request_id, result)
       values ($1, 'word', $2, $3, $4::jsonb)`,
      [learnerId, lemma, requestId, JSON.stringify(result)],
    );
  }
  return result;
}
