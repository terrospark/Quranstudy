-- Phase 0: Reconcile legacy word_progress rows into canonical user_vocab_records.
--
-- Idempotent backfill: any (learner_id, lemma) present in word_progress that does not
-- yet have a row in user_vocab_records is inserted with its preserved FSRS scheduling
-- state. Existing user_vocab_records rows are left untouched (they hold richer 4-dimension
-- QHVLE scores). word_progress remains read-compatible during client rollout while
-- GET /v1/learners/:id/reviews/due deduplicates preferring user_vocab_records.

insert into public.user_vocab_records (
  learner_id,
  lemma,
  learning_state,
  example,
  introduced_at,
  last_reviewed_at,
  next_review_at,
  total_reviews,
  correct_reviews,
  stability,
  difficulty,
  fsrs_state,
  scheduled_days,
  reps,
  lapses,
  last_rating,
  scheduler_version,
  last_reviewed_on
)
select
  wp.learner_id,
  wp.lemma,
  case when wp.state = 'mastered' then 'mastered' else 'learning' end,
  wp.example,
  wp.updated_at,
  wp.last_reviewed_at,
  (wp.due_on::text || 'T00:00:00Z')::timestamptz,
  greatest(wp.reps, 0),
  greatest(wp.reps - wp.lapses, 0),
  wp.stability,
  wp.difficulty,
  wp.fsrs_state,
  wp.scheduled_days,
  wp.reps,
  wp.lapses,
  wp.last_rating,
  wp.scheduler_version,
  wp.last_reviewed_on
from public.word_progress wp
on conflict (learner_id, lemma) do nothing;
