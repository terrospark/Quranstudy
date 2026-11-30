-- Grammar Practice: per-learner FSRS card for each grammar item (hand-authored or corpus-generated).
create table public.grammar_progress (
  learner_id uuid not null references public.learners (id) on delete cascade,
  item_id text not null,
  topic text not null,
  state text not null check (state in ('learning', 'mastered')),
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
  created_at timestamptz not null default now(),
  primary key (learner_id, item_id)
);

create index grammar_progress_due_idx on public.grammar_progress (learner_id, due_on);

alter table public.grammar_progress enable row level security;
grant select, insert, update, delete on public.grammar_progress to authenticated;
grant all on public.grammar_progress to service_role;

create policy grammar_progress_owner on public.grammar_progress
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));

-- Replay records now also cover grammar items.
alter table public.progress_review_events
  drop constraint progress_review_events_item_type_check,
  add constraint progress_review_events_item_type_check
    check (item_type in ('word', 'ayah', 'grammar_item'));
