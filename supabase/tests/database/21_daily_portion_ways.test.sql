-- Daily Portion ways: constraints on the new columns and the per-way ayah ticks.
-- Runs inside a transaction that is rolled back.
begin;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@example.org');
insert into public.accounts (id, role) values ('00000000-0000-0000-0000-00000000000a', 'learner');
insert into public.learners (id, account_id, kind, nickname, age_band, level, goal)
values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'self', 'Me', '18_plus', 'reads_slowly', 'daily_reading');

create function pg_temp.expect_check(sql text, label text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'FAIL: expected a constraint error for: %', label;
exception
  when check_violation or unique_violation then null;
end $$;

create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if;
end $$;

-- A reading-only Daily Portion is the default, and a juz goal is allowed.
insert into public.daily_portion_settings (learner_id, unit, amount)
values ('10000000-0000-0000-0000-000000000001', 'juz', 2);
select pg_temp.check((select ways from public.daily_portion_settings) = 'read', 'ways defaults to read');

select pg_temp.expect_check(
  $q$update public.daily_portion_settings set amount = 31$q$, 'juz amount above 30');
select pg_temp.expect_check(
  $q$update public.daily_portion_settings set ways = 'both'$q$, 'unknown way');
select pg_temp.expect_check(
  $q$update public.daily_portion_settings set ways = 'memorize'$q$, 'memorize without unit and amount');
update public.daily_portion_settings
   set ways = 'either', memorize_unit = 'pages', memorize_amount = 1, memorize_start_position = 'p:582';
select pg_temp.expect_check(
  $q$update public.daily_portion_settings set memorize_start_position = '78:abc'$q$, 'bad memorize start');

-- The same ayah can be ticked once per way on one day, not twice for the same way.
insert into public.daily_portion_ayah_done (learner_id, local_date, verse_key)
values ('10000000-0000-0000-0000-000000000001', '2026-12-20', '78:1');
insert into public.daily_portion_ayah_done (learner_id, local_date, verse_key, way)
values ('10000000-0000-0000-0000-000000000001', '2026-12-20', '78:1', 'memorize');
select pg_temp.expect_check(
  $q$insert into public.daily_portion_ayah_done (learner_id, local_date, verse_key, way)
     values ('10000000-0000-0000-0000-000000000001', '2026-12-20', '78:1', 'memorize')$q$,
  'the same ayah twice for one way');
select pg_temp.expect_check(
  $q$insert into public.daily_portion_ayah_done (learner_id, local_date, verse_key, way)
     values ('10000000-0000-0000-0000-000000000001', '2026-12-20', '78:2', 'listen')$q$,
  'unknown way on a tick');

select pg_temp.expect_check(
  $q$insert into public.daily_portion_days (learner_id, local_date, completed, completed_by)
     values ('10000000-0000-0000-0000-000000000001', '2026-12-20', true, 'listen')$q$,
  'unknown completed_by');

rollback;
