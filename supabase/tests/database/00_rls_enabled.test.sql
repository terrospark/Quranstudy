-- Every table in the public schema must have row-level security enabled.
-- Plain SQL (no pgTAP): any failed check raises an exception.
do $$
declare missing text;
begin
  select string_agg(tablename, ', ') into missing
    from pg_tables where schemaname = 'public' and rowsecurity = false;
  if missing is not null then
    raise exception 'RLS is not enabled on: %', missing;
  end if;
end $$;
