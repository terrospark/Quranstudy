-- Foreground seconds spent in the reader, per learner and local day (the "time read" stat).
create table public.reading_time (
  learner_id uuid not null references public.learners (id) on delete cascade,
  local_date date not null,
  seconds int not null default 0 check (seconds >= 0),
  primary key (learner_id, local_date)
);

alter table public.reading_time enable row level security;
grant select, insert, update, delete on public.reading_time to authenticated;
grant all on public.reading_time to service_role;

create policy reading_time_owner on public.reading_time
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));
