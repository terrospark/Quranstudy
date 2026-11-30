-- QHVLE Phase 4 cross-check fix (P2 #2): the daily plan's "available study time" input
-- (spec algo.txt :389) had no stored learner preference to read. Add an optional one with
-- a conservative default; NULL means "no stated budget" and the planner keeps all work.
alter table public.learner_settings
  add column if not exists daily_study_minutes int;

comment on column public.learner_settings.daily_study_minutes is
  'Learner-stated minutes available per day for QHVLE activities; null = no stated budget.';
