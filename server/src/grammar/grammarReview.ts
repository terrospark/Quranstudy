import type { Queryable } from '../db/db.js';
import {
  currentSchedulerVersion,
  scheduleWordReview,
  type StoredWordCard,
} from '../progress/fsrs.js';

export type GrammarRating = 'again' | 'hard' | 'good';

export type GrammarReviewResult = {
  item_type: 'grammar_item';
  key: string;
  topic: string;
  rating: GrammarRating;
  state: 'learning' | 'mastered';
  stability: number;
  difficulty: number;
  due_on: string;
  scheduled_days: number;
  reps: number;
  lapses: number;
  last_reviewed_at: string;
};

type ReviewGrammarItemOptions = {
  queryable: Queryable;
  learnerId: string;
  itemId: string;
  topic: string;
  rating: GrammarRating;
  today: string;
  requestId: string;
};

/** Applies a grammar rating and its replay record in the caller's transaction. The first review creates the card. */
export async function reviewGrammarItem(o: ReviewGrammarItemOptions): Promise<GrammarReviewResult> {
  const { queryable: q, learnerId, itemId, topic, rating, today, requestId } = o;
  // Serialize concurrent ratings for the card, including the first rating before a row exists.
  await q.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [
    `grammar-card:${learnerId}:${itemId}`,
  ]);
  await q.query(`select pg_advisory_xact_lock(hashtextextended($1, 0))`, [
    `grammar-request:${learnerId}:${requestId}`,
  ]);
  const replay = await q.query<{ result: GrammarReviewResult }>(
    `select result from progress_review_events where learner_id = $1 and request_id = $2`,
    [learnerId, requestId],
  );
  if (replay.rows[0]) return replay.rows[0].result;

  const currentResult = await q.query<StoredWordCard>(
    `select stability, difficulty, fsrs_state, scheduled_days, reps, lapses,
            last_reviewed_at, to_char(last_reviewed_on, 'YYYY-MM-DD') as last_reviewed_on,
            to_char(due_on, 'YYYY-MM-DD') as due_on
       from grammar_progress where learner_id = $1 and item_id = $2 for update`,
    [learnerId, itemId],
  );
  const schedule = scheduleWordReview(currentResult.rows[0] ?? null, rating, today);
  await q.query(
    `insert into grammar_progress
       (learner_id, item_id, topic, state, due_on, stability, difficulty, fsrs_state,
        scheduled_days, reps, lapses, last_rating, scheduler_version, last_reviewed_at,
        last_reviewed_on)
     values ($1, $2, $3, $4, $5::date, $6, $7, $8, $9, $10, $11, $12, $13, now(), $14::date)
     on conflict (learner_id, item_id) do update set
       topic = excluded.topic, state = excluded.state, due_on = excluded.due_on,
       stability = excluded.stability, difficulty = excluded.difficulty,
       fsrs_state = excluded.fsrs_state, scheduled_days = excluded.scheduled_days,
       reps = excluded.reps, lapses = excluded.lapses, last_rating = excluded.last_rating,
       scheduler_version = excluded.scheduler_version, last_reviewed_at = now(),
       last_reviewed_on = excluded.last_reviewed_on`,
    [
      learnerId,
      itemId,
      topic,
      schedule.state,
      schedule.due_on,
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
    `select last_reviewed_at from grammar_progress where learner_id = $1 and item_id = $2`,
    [learnerId, itemId],
  );
  const result: GrammarReviewResult = {
    item_type: 'grammar_item',
    key: itemId,
    topic,
    rating,
    state: schedule.state,
    stability: schedule.stability,
    difficulty: schedule.difficulty,
    due_on: schedule.due_on,
    scheduled_days: schedule.scheduled_days,
    reps: schedule.reps,
    lapses: schedule.lapses,
    last_reviewed_at: reviewed.rows[0]!.last_reviewed_at.toISOString(),
  };
  await q.query(
    `insert into progress_review_events (learner_id, item_type, item_key, request_id, result)
     values ($1, 'grammar_item', $2, $3, $4::jsonb)`,
    [learnerId, itemId, requestId, JSON.stringify(result)],
  );
  return result;
}
