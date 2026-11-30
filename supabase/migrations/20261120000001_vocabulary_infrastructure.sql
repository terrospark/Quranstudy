-- QHVLE Phase 2: vocabulary infrastructure (data-independent containers).
--
-- This migration creates ONLY empty, provenance-marked containers and learner-owned
-- records. It deliberately does NOT insert any Quranic word, lemma, root, gloss,
-- morphology, occurrence count or frequency number: the spec forbids inventing
-- linguistic data (algo.txt :197-198, :1248-1249, :1409, :1425). All data-bearing
-- columns are nullable and flagged 'unverified' until a future validated import from
-- the Quranic Arabic Corpus + Quran Foundation fills them (see scripts/import-roots.ts
-- for the validation model). Reference tables are service-role only; clients never
-- write them.

-- One row per verified lemma. Empty on creation: a row may only be marked
-- verification_status='verified' once it has a source, version and canonical text.
create table public.quran_lemmas (
  id bigserial primary key,
  arabic_text text,                 -- canonical form; NOT NULL only after verified import
  normalized_text text,             -- search form; NOT NULL only after verified import
  lemma text unique,                -- one canonical row per verified lemma
  root text,                        -- nullable: a lemma need not have a root (:186)
  transliteration text,
  primary_meaning text,             -- traceable to a linguistic source (:1192)
  part_of_speech text,
  occurrence_count int not null default 0 check (occurrence_count >= 0),
  surah_count int not null default 0 check (surah_count >= 0),
  frequency_rank int,               -- nullable: assigned only from verified counts (:214)
  morphology jsonb,
  dataset_source text,
  dataset_version text,
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'verified')),
  created_at timestamptz not null default now(),
  constraint lemma_provenance check (
    verification_status <> 'verified'
    or (dataset_source is not null and dataset_version is not null and arabic_text is not null)
  )
);

alter table public.quran_lemmas enable row level security;
-- Public reference data, written by the service role only (no client policy => default deny).
grant all on public.quran_lemmas to service_role;

create index quran_lemmas_lemma_idx on public.quran_lemmas (lemma);
create index quran_lemmas_frequency_idx on public.quran_lemmas (frequency_rank);

-- Derived frequency over the EXISTING verified occurrence table (quran_words).
-- This view adds no new data; it just exposes counts already derivable in SQL
-- (server/src/progress/vocab.ts, wordPath.ts) so they can be cached (:1206).
create view public.vocab_lemma_frequency as
select lemma,
       count(*)::int as occurrences,
       count(distinct chapter)::int as surah_count,
       min(location) as example
  from public.quran_words
 where lemma is not null
 group by lemma;

-- Views run with definer rights (postgres owns the view and quran_words), so RLS on
-- the underlying reference table is bypassed; clients only need SELECT on the view.
grant select on public.vocab_lemma_frequency to authenticated;
grant all on public.vocab_lemma_frequency to service_role;

-- Learner-owned vocabulary record. Keyed to a lemma string (no FK into an empty
-- quran_lemmas table until verified data exists). Additive to word_progress, which
-- Phase 1/FSRS still owns; the two are reconciled in a later phase.
create table public.user_vocab_records (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learners (id) on delete cascade,
  lemma text not null,
  learning_state text not null default 'unseen'
    check (learning_state in ('unseen','introduced','learning','developing','established','mastered')),
  example text,                     -- 'c:v:p' location, nullable until data is verified
  recognition_score numeric(5,2) not null default 0,
  meaning_score numeric(5,2) not null default 0,
  context_score numeric(5,2) not null default 0,
  retention_score numeric(5,2) not null default 0,
  introduced_at timestamptz,
  last_reviewed_at timestamptz,
  next_review_at timestamptz,
  total_reviews int not null default 0 check (total_reviews >= 0),
  correct_reviews int not null default 0 check (correct_reviews >= 0),
  created_at timestamptz not null default now(),
  unique (learner_id, lemma)
);

alter table public.user_vocab_records enable row level security;
grant select, insert, update, delete on public.user_vocab_records to authenticated;
grant all on public.user_vocab_records to service_role;

create policy user_vocab_records_owner on public.user_vocab_records
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));

create index user_vocab_records_state_idx on public.user_vocab_records (learner_id, learning_state);

-- Contextual exposure in an ayah (spec :299-300, :347-359). An exposure is NOT
-- recall: independently_recalled defaults false and no mastered state is ever set
-- from an exposure row alone.
create table public.contextual_assessments (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learners (id) on delete cascade,
  lemma text not null,
  location text,                    -- 'c:v:p', nullable until data is verified
  exposure_count int not null default 0 check (exposure_count >= 0),
  revealed boolean not null default false,
  independently_recalled boolean not null default false,
  context_understanding text not null default 'unseen'
    check (context_understanding in ('unseen','exposed','recognised','recalled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (learner_id, lemma, location)
);

alter table public.contextual_assessments enable row level security;
grant select, insert, update, delete on public.contextual_assessments to authenticated;
grant all on public.contextual_assessments to service_role;

create policy contextual_assessments_owner on public.contextual_assessments
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));

create index contextual_assessments_lemma_idx on public.contextual_assessments (learner_id, lemma);

-- One event per exercise answer, idempotent by request_id (spec §5.5, §12-F).
create table public.vocab_exercise_events (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learners (id) on delete cascade,
  request_id uuid not null,
  lemma text not null,
  exercise_type text not null
    check (exercise_type in ('arabic_to_meaning','meaning_to_arabic','listen_identify',
                             'word_in_ayah','fill_meaning','root_identification')),
  response_rating text check (response_rating in ('again','hard','good','easy')),
  is_correct boolean,
  response_time_ms int check (response_time_ms is null or response_time_ms >= 0),
  created_at timestamptz not null default now(),
  unique (learner_id, request_id)
);

alter table public.vocab_exercise_events enable row level security;
grant select, insert, update, delete on public.vocab_exercise_events to authenticated;
grant all on public.vocab_exercise_events to service_role;

create policy vocab_exercise_events_owner on public.vocab_exercise_events
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));

create index vocab_exercise_events_lemma_idx on public.vocab_exercise_events (learner_id, lemma, created_at desc);
