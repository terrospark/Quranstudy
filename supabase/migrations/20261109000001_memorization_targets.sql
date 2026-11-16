-- One memorization target per learner: a whole juz or a range of surahs, with an optional weekly pace.
create table public.memorization_targets (
  learner_id uuid primary key references public.learners (id) on delete cascade,
  scope text not null check (scope in ('juz', 'surahs')),
  juz int check (juz between 1 and 30),
  from_chapter int check (from_chapter between 1 and 114),
  to_chapter int check (to_chapter between 1 and 114),
  weekly_pace int check (weekly_pace between 1 and 50),
  updated_at timestamptz not null default now(),
  check (from_chapter is null or to_chapter is null or from_chapter <= to_chapter),
  check (
    (scope = 'juz' and juz is not null and from_chapter is null and to_chapter is null)
    or (scope = 'surahs' and juz is null and from_chapter is not null and to_chapter is not null)
  )
);

alter table public.memorization_targets enable row level security;
grant select, insert, update, delete on public.memorization_targets to authenticated;
grant all on public.memorization_targets to service_role;

create policy memorization_targets_owner on public.memorization_targets
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));
