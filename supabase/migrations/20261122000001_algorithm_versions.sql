-- QHVLE §22: versioned algorithm configuration (spec algo.txt:1208-1240, :1393).
-- One ACTIVE document holds every configurable learning rule. A new version is inserted
-- as a new row with is_active=false; flipping is_active in a single transaction makes
-- experiments/rollbacks atomic. Rows are immutable once written (update only is_active).
-- Reference data: service role only, RLS default-deny — clients never write it.
create table public.algorithm_versions (
  version text primary key check (version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
  config jsonb not null,
  is_active boolean not null default false,
  notes text,
  created_at timestamptz not null default now()
);

alter table public.algorithm_versions enable row level security;
grant all on public.algorithm_versions to service_role;
-- No client policy: default deny (public reference data written by the service role).

create unique index algorithm_versions_one_active_idx
  on public.algorithm_versions ((is_active)) where is_active;

-- Seed the shipped v1.0.0 defaults. Kept in sync with DEFAULT_ALGORITHM_CONFIG in
-- server/src/progress/algorithmConfig.ts; the loader validates the JSON on every read.
insert into public.algorithm_versions (version, config, is_active, notes)
values ('1.0.0',
  '{
    "algorithm_version": "1.0.0",
    "habit": {
      "evaluation_window_days": 28,
      "goal_adjustment_days": 7,
      "maximum_increase_percent": 10
    },
    "vocabulary": {
      "selection_strategy": "frequency_first",
      "default_new_words": 5,
      "maximum_new_words": 10,
      "maximum_reviews": 30
    },
    "retention": {
      "scheduler": "FSRS",
      "scheduler_version": "ts-fsrs-5.2.3",
      "scheduler_schema_version": 1
    },
    "personalisation": {
      "contextual_reinforcement": true,
      "adaptive_reading_goals": true,
      "backlog_management": true
    }
  }'::jsonb,
  true,
  'Shipped defaults (spec algo.txt:1214-1227)')
on conflict (version) do nothing;
