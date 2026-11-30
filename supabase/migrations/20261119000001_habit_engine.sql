-- QHVLE Phase 1: reading-habit engine.
-- One canonical daily summary aggregates multiple reading sessions into a single
-- local calendar day, so 7-/28-day statistics and goal completion come from verified
-- activity rather than from the learner's current screen or a streak counter.

-- A completed reading session (spec §12-D). `request_id` makes retries idempotent.
create table public.reading_sessions (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learners (id) on delete cascade,
  request_id uuid not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  start_surah smallint,
  start_ayah smallint,
  end_surah smallint,
  end_ayah smallint,
  ayahs_completed int not null default 0 check (ayahs_completed >= 0),
  pages_completed numeric(6,2) not null default 0 check (pages_completed >= 0),
  active_duration_seconds int not null default 0 check (active_duration_seconds >= 0),
  reading_mode text,
  local_date date not null,
  created_at timestamptz not null default now(),
  unique (learner_id, request_id)
);

alter table public.reading_sessions enable row level security;
grant select, insert, update, delete on public.reading_sessions to authenticated;
grant all on public.reading_sessions to service_role;

create policy reading_sessions_owner on public.reading_sessions
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));

create index reading_sessions_date_idx
  on public.reading_sessions (learner_id, local_date desc);

-- Per-day aggregate. Rows are written by the server when reading activity is logged;
-- UNIQUE (learner_id, activity_date) makes repeated submissions idempotent.
create table public.habit_daily_summaries (
  learner_id uuid not null references public.learners (id) on delete cascade,
  activity_date date not null,
  reading_sessions int not null default 0 check (reading_sessions >= 0),
  ayahs_read int not null default 0 check (ayahs_read >= 0),
  pages_read numeric(6,2) not null default 0 check (pages_read >= 0),
  reading_duration_seconds int not null default 0 check (reading_duration_seconds >= 0),
  target_value numeric(8,2),
  target_completed boolean not null default false,
  rest_day boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (learner_id, activity_date)
);

alter table public.habit_daily_summaries enable row level security;
grant select, insert, update, delete on public.habit_daily_summaries to authenticated;
grant all on public.habit_daily_summaries to service_role;

create policy habit_daily_summaries_owner on public.habit_daily_summaries
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));

create index habit_daily_summaries_date_idx
  on public.habit_daily_summaries (learner_id, activity_date desc);

-- One goal per learner, kept in wird_settings so the reader and the habit engine
-- share a single canonical target. Adaptive adjustments are stored as proposals only.
alter table public.wird_settings
  add column if not exists fixed_goal boolean not null default false,
  add column if not exists max_daily_target int check (max_daily_target is null or max_daily_target between 1 and 604),
  add column if not exists last_adjusted_on date,
  add column if not exists goal_adjustment_algo_version text;

-- Stored (never auto-applied) goal adjustment, so the learner can accept or reject it.
create table public.habit_goal_recommendations (
  learner_id uuid primary key references public.learners (id) on delete cascade,
  current_amount int not null check (current_amount >= 1),
  recommended_amount int not null check (recommended_amount >= 1),
  adjustment text not null,
  reason text not null,
  algo_version text not null,
  created_at timestamptz not null default now()
);

alter table public.habit_goal_recommendations enable row level security;
grant select, insert, update, delete on public.habit_goal_recommendations to authenticated;
grant all on public.habit_goal_recommendations to service_role;

create policy habit_goal_recommendations_owner on public.habit_goal_recommendations
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));
