-- Adhkar on the day: columns, defaults and the server-only lock setting.
begin;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@example.org');
insert into public.accounts (id, role) values ('00000000-0000-0000-0000-00000000000a', 'learner');
insert into public.learners (id, account_id, kind, nickname, age_band, level, goal)
values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'self', 'Me', '18_plus', 'reads_slowly', 'daily_reading');

create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if;
end $$;

-- All four columns exist, are not null, and default to false.
select pg_temp.check(
  (select count(*) from information_schema.columns
    where table_schema = 'public' and is_nullable = 'NO' and data_type = 'boolean'
      and column_default = 'false'
      and (table_name, column_name) in (
        ('daily_portion_settings', 'include_adhkar'),
        ('daily_portion_days', 'adhkar_morning'),
        ('daily_portion_days', 'adhkar_evening'),
        ('quran_lock_settings', 'require_adhkar'))) = 4,
  'the four adhkar columns exist, not null, default false');

insert into public.daily_portion_settings (learner_id, unit, amount)
values ('10000000-0000-0000-0000-000000000001', 'ayahs', 2);
select pg_temp.check((select not include_adhkar from public.daily_portion_settings), 'include_adhkar defaults off');

insert into public.daily_portion_days (learner_id, local_date)
values ('10000000-0000-0000-0000-000000000001', '2026-12-21');
select pg_temp.check(
  (select not adhkar_morning and not adhkar_evening from public.daily_portion_days),
  'a new day has neither adhkar done');

-- Only the server (service role) reads or writes the lock setting.
select pg_temp.check(not has_column_privilege('authenticated', 'public.quran_lock_settings', 'require_adhkar', 'update'),
  'authenticated cannot update require_adhkar');
select pg_temp.check(not has_column_privilege('authenticated', 'public.quran_lock_settings', 'require_adhkar', 'select'),
  'authenticated cannot select require_adhkar');
select pg_temp.check(not has_column_privilege('anon', 'public.quran_lock_settings', 'require_adhkar', 'select'),
  'anon cannot select require_adhkar');
select pg_temp.check(has_column_privilege('service_role', 'public.quran_lock_settings', 'require_adhkar', 'update'),
  'service_role can update require_adhkar');

rollback;
