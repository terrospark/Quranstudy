-- QHVLE Phase 4: personalised daily plans and their activities (spec algo.txt:753-805).
-- Plan dates are the learner's LOCAL day; timestamps stay UTC (:796). One plan per
-- learner per local day (unique :777/:802). No Quranic text is stored here — activity
-- reference_id carries only a verse key / lemma; verified text comes from the content
-- API at render time (:804-805).

create table public.daily_learning_plans (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learners (id) on delete cascade,
  plan_date date not null,
  reading_target jsonb not null,          -- {unit, target, adjusted, reason} (:863-867)
  vocabulary_target int not null default 0 check (vocabulary_target >= 0),
  review_target int not null default 0 check (review_target >= 0),
  context_target int not null default 0 check (context_target >= 0),
  estimated_duration_minutes int check (estimated_duration_minutes is null or estimated_duration_minutes >= 0),
  algorithm_version varchar(30),          -- :768, from the active algorithm config
  plan_status text not null default 'active'
    check (plan_status in ('active', 'completed', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (learner_id, plan_date)
);

alter table public.daily_learning_plans enable row level security;
grant select, insert, update, delete on public.daily_learning_plans to authenticated;
grant all on public.daily_learning_plans to service_role;
create policy daily_learning_plans_owner on public.daily_learning_plans
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));
create index daily_learning_plans_learner_date_idx on public.daily_learning_plans (learner_id, plan_date);

create table public.plan_activities (
  id uuid primary key default gen_random_uuid(),
  -- Redundant learner_id follows the repo convention so RLS is a direct owner check
  -- (the spec's table at :779 omits it; this is a deliberate, documented deviation).
  learner_id uuid not null references public.learners (id) on delete cascade,
  plan_id uuid not null references public.daily_learning_plans (id) on delete cascade,
  activity_type text not null
    check (activity_type in ('reading', 'vocabulary_review', 'new_vocabulary', 'context_practice')),
  reference_id text,                       -- 'c:v' verse key or lemma; never text
  activity_order int not null check (activity_order >= 0),
  status text not null default 'pending'
    check (status in ('pending', 'completed', 'skipped')),
  completed_at timestamptz,
  unique (plan_id, activity_order)
);

alter table public.plan_activities enable row level security;
grant select, insert, update, delete on public.plan_activities to authenticated;
grant all on public.plan_activities to service_role;
create policy plan_activities_owner on public.plan_activities
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));
create index plan_activities_plan_idx on public.plan_activities (plan_id, activity_order);
