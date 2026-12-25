-- The Quran text copy is the server's alone: Quran Foundation's terms forbid passing it on as data.
begin;

create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if;
end $$;

select pg_temp.check(not has_schema_privilege(r, 'qf', 'usage'), r || ' cannot enter schema qf')
  from unnest(array['anon', 'authenticated']) r;
select pg_temp.check(
    not has_table_privilege(r, t, 'select,insert,update,delete'), r || ' has no rights on ' || t)
  from unnest(array['anon', 'authenticated']) r,
       unnest(array['qf.sync_state', 'qf.blocks']) t;
select pg_temp.check(bool_and(relrowsecurity), 'row level security is on')
  from pg_class where relnamespace = 'qf'::regnamespace and relkind = 'r';

rollback;
