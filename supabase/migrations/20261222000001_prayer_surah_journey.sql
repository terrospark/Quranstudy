-- Light up my prayer (ADR 0029). After Al-Fātiḥah the journey goes on into seven short surahs
-- Learners recite in prayer. Any of them may be opened once Al-Fātiḥah is finished, in whatever
-- order the Learner recites them; inside a surah the ayat still go in order.
alter table public.learner_ayah_journey
  drop constraint learner_ayah_journey_verse_key_check;
alter table public.learner_ayah_journey
  add constraint learner_ayah_journey_verse_key_check check (
    verse_key ~ '^(1:[1-7]|103:[1-3]|108:[1-3]|109:[1-6]|110:[1-3]|112:[1-4]|113:[1-5]|114:[1-6])$'
  );

-- In order, whoever writes: ayah N only after ayah N-1 of the same surah, and the first ayah of
-- another surah only after the last ayah of Al-Fātiḥah.
create or replace function public.learner_ayah_journey_in_order() returns trigger
  language plpgsql
  set search_path = ''
as $$
declare
  surah text := split_part(new.verse_key, ':', 1);
  n int := split_part(new.verse_key, ':', 2)::int;
  before_it text := case
    when n > 1 then surah || ':' || (n - 1)
    when surah <> '1' then '1:7'
  end;
begin
  if before_it is not null and not exists (
    select 1 from public.learner_ayah_journey
     where learner_id = new.learner_id and verse_key = before_it
  ) then
    raise exception 'journey_out_of_order' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
