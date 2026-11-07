-- Every table in the public schema must have row-level security enabled.
begin;
select plan(1);

select is(
  (select count(*)::int
     from pg_tables
    where schemaname = 'public'
      and rowsecurity = false),
  0,
  'all public tables have RLS enabled'
);

select * from finish();
rollback;
