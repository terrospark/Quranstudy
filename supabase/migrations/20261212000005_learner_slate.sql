-- The slate (lawḥ / allo, ADR 0009). After an Ayah Lesson the Learner reads the ayah back word by
-- word; it is "written on the slate". On a later day they read it back from memory, and a clean
-- reading washes it. One row per Learner and ayah, so siblings on one device never share a slate.
-- The slate never blocks a lesson: it is offered, not required.
create table public.learner_slate (
  learner_id uuid not null references public.learners (id) on delete cascade,
  verse_key text not null check (verse_key ~ '^[0-9]{1,3}:[0-9]{1,3}$'),
  written_on date not null,
  washed_on date,
  recall_attempts int not null default 0 check (recall_attempts >= 0),
  primary key (learner_id, verse_key)
);

create index learner_slate_unwashed_idx
  on public.learner_slate (learner_id, written_on)
  where washed_on is null;

alter table public.learner_slate enable row level security;
grant select, insert, update, delete on public.learner_slate to authenticated;
grant all on public.learner_slate to service_role;

create policy learner_slate_owner on public.learner_slate
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));
