-- Classical Arabic Teacher Engine (Milestone 1): learner preferences, queued words,
-- multi-layer skill progress (FSRS + BKT), and verified FIRe credit audit ledger.
--
-- All learner-owned tables enforce default-deny RLS via public.is_my_learner(learner_id).

create table public.learner_teacher_prefs (
  learner_id uuid primary key references public.learners (id) on delete cascade,
  focus_track_type text not null default 'prayer_surahs'
    check (focus_track_type in ('prayer_surahs', 'juz_amma', 'hifz_current', 'daily_portion', 'custom_surah')),
  focus_chapter int check (focus_chapter is null or focus_chapter between 1 and 114),
  show_classical_terms boolean not null default false,
  comprehension_lens_in_reader boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint focus_chapter_required_for_custom check (
    focus_track_type <> 'custom_surah' or focus_chapter is not null
  )
);

alter table public.learner_teacher_prefs enable row level security;
grant select, insert, update, delete on public.learner_teacher_prefs to authenticated;
grant all on public.learner_teacher_prefs to service_role;

create policy learner_teacher_prefs_owner on public.learner_teacher_prefs
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));

-- Unknown words tapped in the Read tab and queued directly into the Learner's Learn frontier.
create table public.learner_queued_words (
  learner_id uuid not null references public.learners (id) on delete cascade,
  lemma text not null,
  source_location text,
  queued_at timestamptz not null default now(),
  primary key (learner_id, lemma)
);

create index learner_queued_words_recent_idx
  on public.learner_queued_words (learner_id, queued_at desc);

alter table public.learner_queued_words enable row level security;
grant select, insert, update, delete on public.learner_queued_words to authenticated;
grant all on public.learner_queued_words to service_role;

create policy learner_queued_words_owner on public.learner_queued_words
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));

-- Per-learner mastery & FSRS + BKT state for non-lemma knowledge nodes
-- (clitics, particles, roots, awzan/patterns, fragment_skills, clause_skills).
create table public.skill_progress (
  learner_id uuid not null references public.learners (id) on delete cascade,
  node_id text not null references public.knowledge_nodes (id) on delete cascade,
  node_type text not null check (
    node_type in ('clitic', 'particle', 'root', 'wazn', 'fragment_skill', 'clause_skill', 'balaghah_device')
  ),
  state text not null default 'learning' check (state in ('learning', 'mastered')),
  due_on date not null,
  stability numeric(10,4) check (stability is null or stability >= 0),
  difficulty numeric(8,4) check (difficulty is null or difficulty between 1 and 10),
  fsrs_state smallint check (fsrs_state is null or fsrs_state between 0 and 3),
  scheduled_days int check (scheduled_days is null or scheduled_days >= 0),
  reps int not null default 0 check (reps >= 0),
  lapses int not null default 0 check (lapses >= 0),
  last_rating smallint check (last_rating is null or last_rating between 1 and 4),
  scheduler_version smallint check (scheduler_version is null or scheduler_version > 0),
  last_reviewed_at timestamptz,
  last_reviewed_on date,
  p_mastery numeric(5,4) not null default 0.1000 check (p_mastery >= 0 and p_mastery <= 1),
  attempts int not null default 0 check (attempts >= 0),
  correct_attempts int not null default 0 check (correct_attempts >= 0),
  created_at timestamptz not null default now(),
  primary key (learner_id, node_id)
);

create index skill_progress_due_idx on public.skill_progress (learner_id, due_on);

alter table public.skill_progress enable row level security;
grant select, insert, update, delete on public.skill_progress to authenticated;
grant all on public.skill_progress to service_role;

create policy skill_progress_owner on public.skill_progress
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));

-- Idempotent audit ledger for Fractional Implicit Repetition (FIRe) boosts.
-- Only verified active comprehension actions are allowed; passive Mushaf exposure never writes here.
create table public.fire_credit_events (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learners (id) on delete cascade,
  request_id uuid not null,
  source_verse_key text not null,
  source_action text not null check (
    source_action in (
      'ayah_comprehension',
      'sarf_dissect',
      'fragment_snap',
      'irab_switchboard',
      'compressed_review'
    )
  ),
  credited_nodes jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (learner_id, request_id)
);

create index fire_credit_events_learner_idx
  on public.fire_credit_events (learner_id, created_at desc);

alter table public.fire_credit_events enable row level security;
grant select, insert, update, delete on public.fire_credit_events to authenticated;
grant all on public.fire_credit_events to service_role;

create policy fire_credit_events_owner on public.fire_credit_events
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));

-- Extend progress_review_events item_type check to cover skill_node and compressed_ayah.
alter table public.progress_review_events
  drop constraint progress_review_events_item_type_check,
  add constraint progress_review_events_item_type_check
    check (item_type in ('word', 'ayah', 'grammar_item', 'skill_node', 'compressed_ayah'));
