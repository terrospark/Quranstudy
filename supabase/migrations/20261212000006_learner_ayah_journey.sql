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
-- Done is never undone: a Learner's account may read and add rows, not change or remove them.
-- (Deleting the Learner still removes them, by the cascade above.)
grant select, insert on public.learner_ayah_journey to authenticated;
grant all on public.learner_ayah_journey to service_role;

create policy learner_ayah_journey_read on public.learner_ayah_journey
  for select to authenticated
  using (public.is_my_learner(learner_id));

create policy learner_ayah_journey_add on public.learner_ayah_journey
  for insert to authenticated
  with check (public.is_my_learner(learner_id));

-- In order, whoever writes: ayah N only after ayah N-1, so no ayah's meaning is shown early.
create function public.learner_ayah_journey_in_order() returns trigger
  language plpgsql
  set search_path = ''
as $$
declare
  n int := split_part(new.verse_key, ':', 2)::int;
begin
  if n > 1 and not exists (
    select 1 from public.learner_ayah_journey
     where learner_id = new.learner_id and verse_key = '1:' || (n - 1)
  ) then
    raise exception 'journey_out_of_order' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger learner_ayah_journey_in_order
  before insert on public.learner_ayah_journey
  for each row execute function public.learner_ayah_journey_in_order();
