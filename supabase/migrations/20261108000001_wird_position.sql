-- Reading position for the daily wird and per-ayah "done" taps.
alter table public.wird_settings
  add column position text check (position is null or position ~ '^\d{1,3}:\d{1,3}$');

-- The first ayah of the day's portion, fixed the first time the portion is computed for that date.
alter table public.wird_days
  add column portion_from text check (portion_from is null or portion_from ~ '^\d{1,3}:\d{1,3}$');

create table public.wird_ayah_done (
  learner_id uuid not null references public.learners (id) on delete cascade,
  local_date date not null,
  verse_key text not null check (verse_key ~ '^\d{1,3}:\d{1,3}$'),
  primary key (learner_id, local_date, verse_key)
);

alter table public.wird_ayah_done enable row level security;
grant select, insert, update, delete on public.wird_ayah_done to authenticated;
grant all on public.wird_ayah_done to service_role;

create policy wird_ayah_done_owner on public.wird_ayah_done
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));
