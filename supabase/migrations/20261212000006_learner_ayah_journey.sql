-- The Fātiḥah journey (ADR 0010). The Learn tab is the first page of the Mushaf; each ayah of
-- Al-Fātiḥah the Learner has sat through with the Malam and read back "dyes" the page behind it.
-- One row per Learner and ayah, written once, in order 1:1 → 1:7. Like dyed cloth it is never
-- washed: the slate (learner_slate) is what is wiped each day, not this.
create table public.learner_ayah_journey (
  learner_id uuid not null references public.learners (id) on delete cascade,
  verse_key text not null check (verse_key ~ '^1:[1-7]$'),
  completed_at timestamptz not null default now(),
  primary key (learner_id, verse_key)
);

alter table public.learner_ayah_journey enable row level security;
grant select, insert, update, delete on public.learner_ayah_journey to authenticated;
grant all on public.learner_ayah_journey to service_role;

create policy learner_ayah_journey_owner on public.learner_ayah_journey
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));
