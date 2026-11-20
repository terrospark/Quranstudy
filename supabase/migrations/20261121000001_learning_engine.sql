-- QHVLE Phase 3: learning & memory engine (additive).
-- Spec algo.txt:1095-1102. Adds one versioned FSRS card per vocabulary lemma
-- (:299-300), a due index (:799), and configurable workload limits (:309-328).
-- No Quranic data is created, invented or modified here (:1400-1409). All
-- statements are idempotent so this migration can be safely re-applied.

-- One primary FSRS card per lemma lives on user_vocab_records (spec :299-300).
-- Column names mirror 20261117000001_fsrs_word_path.sql so the same ts-fsrs
-- scheduler (server/src/progress/fsrs.ts) can drive both record types.
alter table public.user_vocab_records
  add column if not exists stability numeric(10,4),
  add column if not exists difficulty numeric(8,4),
  add column if not exists fsrs_state smallint,
  add column if not exists scheduled_days int,
  add column if not exists reps int not null default 0,
  add column if not exists lapses int not null default 0,
  add column if not exists last_rating smallint,
  add column if not exists scheduler_version smallint,
  add column if not exists last_reviewed_on date;

-- Due-review index for the unified review queue and backlog counting (:799).
create index if not exists user_vocab_records_due_idx
  on public.user_vocab_records (learner_id, next_review_at);

-- Configurable revision workload (spec :309-328 "these values must be configurable").
alter table public.learner_settings
  add column if not exists max_vocab_reviews smallint not null default 30
    check (max_vocab_reviews between 0 and 200),
  add column if not exists max_new_words smallint not null default 10
    check (max_new_words between 0 and 50),
  add column if not exists min_new_words smallint not null default 0
    check (min_new_words between 0 and 50);
