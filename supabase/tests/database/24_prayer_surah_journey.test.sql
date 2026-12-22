-- The journey after Al-Fātiḥah: any prayer surah once Al-Fātiḥah is finished, ayat in order inside it.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.org');
insert into public.accounts (id, role) values
  ('00000000-0000-0000-0000-00000000000a', 'parent');
insert into public.learners (id, account_id, kind, nickname, age_band, level, goal) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'child', 'One', 'under_13', 'cannot_read', 'learn_to_read'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 'child', 'Two', 'under_13', 'cannot_read', 'learn_to_read');

create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if;
end $$;
create function pg_temp.adds(who int, k text) returns boolean language plpgsql as $$
begin
  insert into public.learner_ayah_journey (learner_id, verse_key)
  values (('10000000-0000-0000-0000-00000000000' || who)::uuid, k);
  return true;
exception when check_violation then
  return false;
end $$;

select pg_temp.check(not pg_temp.adds(1, '112:1'), 'no surah before Al-Fatihah');
select pg_temp.check(bool_and(pg_temp.adds(1, '1:' || n)), 'Al-Fatihah in order')
  from (select n from generate_series(1, 6) n order by n) s;
select pg_temp.check(not pg_temp.adds(1, '112:1'), 'no surah before the last ayah of Al-Fatihah');
select pg_temp.check(pg_temp.adds(1, '1:7'), 'the last ayah of Al-Fatihah');

select pg_temp.check(not pg_temp.adds(1, '112:2'), 'ayat in order inside a surah');
select pg_temp.check(pg_temp.adds(1, '112:1'), 'a surah opens after Al-Fatihah');
select pg_temp.check(pg_temp.adds(1, '112:2'), 'and goes on');
select pg_temp.check(pg_temp.adds(1, '103:1'), 'another surah may be opened before the first is finished');

select pg_temp.check(not pg_temp.adds(1, '103:4'), 'no ayah past the end of a surah');
select pg_temp.check(not pg_temp.adds(1, '1:8'), 'no ayah past the end of Al-Fatihah');
select pg_temp.check(not pg_temp.adds(1, '111:1'), 'no surah outside the journey');
select pg_temp.check(not pg_temp.adds(1, '2:1'), 'no surah outside the journey, however common');

select pg_temp.check(not pg_temp.adds(2, '112:1'), 'one Learner''s Al-Fatihah does not open a surah for another');

rollback;
