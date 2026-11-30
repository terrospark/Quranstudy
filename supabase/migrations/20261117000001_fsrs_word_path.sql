-- FSRS state for vocabulary only. Legacy state/streak remain during client rollout.
alter table public.word_progress
  add column stability numeric(10,4) check (stability is null or stability >= 0),
  add column difficulty numeric(8,4) check (difficulty is null or difficulty between 1 and 10),
  add column fsrs_state smallint check (fsrs_state is null or fsrs_state between 0 and 3),
  add column scheduled_days int check (scheduled_days is null or scheduled_days >= 0),
  add column reps int not null default 0 check (reps >= 0),
  add column lapses int not null default 0 check (lapses >= 0),
  add column last_rating smallint check (last_rating is null or last_rating between 1 and 4),
  add column scheduler_version smallint check (scheduler_version is null or scheduler_version > 0),
  add column last_reviewed_at timestamptz;

create table public.progress_review_events (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learners (id) on delete cascade,
  item_type text not null check (item_type in ('word', 'ayah')),
  item_key text not null,
  request_id uuid not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  unique (learner_id, request_id)
);

create index progress_review_events_learner_idx
  on public.progress_review_events (learner_id, created_at desc);

alter table public.progress_review_events enable row level security;
grant select, insert, update, delete on public.progress_review_events to authenticated;
grant all on public.progress_review_events to service_role;

create policy progress_review_events_owner on public.progress_review_events
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));
