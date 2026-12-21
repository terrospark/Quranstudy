-- Quran Lock on a child's iPhone: columns, constraint and server-only privileges.
begin;

create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if;
end $$;

select pg_temp.check(
  exists (select 1 from information_schema.columns
           where table_schema = 'public' and table_name = 'child_devices' and column_name = 'platform'),
  'child_devices.platform exists');
select pg_temp.check(
  exists (select 1 from information_schema.columns
           where table_schema = 'public' and table_name = 'quran_lock_settings' and column_name = 'ios_strength'),
  'quran_lock_settings.ios_strength exists');

select pg_temp.check(
  pg_get_constraintdef((select oid from pg_constraint where conname = 'quran_lock_tamper_type_check'))
    like '%screen_time_revoked%',
  'tamper accepts screen_time_revoked');

-- Only the server (service role) reads or writes the new columns.
select pg_temp.check(not has_column_privilege('authenticated', 'public.quran_lock_settings', 'ios_strength', 'select'),
  'authenticated cannot select ios_strength');
select pg_temp.check(not has_column_privilege('anon', 'public.quran_lock_settings', 'ios_strength', 'select'),
  'anon cannot select ios_strength');
select pg_temp.check(not has_column_privilege('authenticated', 'public.child_devices', 'platform', 'update'),
  'authenticated cannot update platform');
select pg_temp.check(has_column_privilege('service_role', 'public.quran_lock_settings', 'ios_strength', 'update'),
  'service_role can update ios_strength');

rollback;
