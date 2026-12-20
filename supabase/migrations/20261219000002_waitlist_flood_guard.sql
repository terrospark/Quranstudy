-- join_waitlist() is open to anyone holding the public (anon) key, with no limit, so a script
-- could fill the table with junk addresses without end. Cap how fast and how far it grows. Over
-- a cap the call still succeeds and adds nothing, so it reveals no more than before.

create index if not exists waitlist_created_at_idx on public.waitlist (created_at);

create or replace function public.join_waitlist(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- One caller at a time, so parallel calls cannot all pass the counts below together.
  perform pg_advisory_xact_lock(hashtextextended('join_waitlist', 0));
  if (select count(*) from public.waitlist where created_at > now() - interval '10 minutes') >= 100
     or (select count(*) from public.waitlist) >= 50000 then
    return;
  end if;
  insert into public.waitlist (email) values (lower(trim(p_email)))
  on conflict ((lower(email))) do nothing;
end;
$$;

revoke all on function public.join_waitlist(text) from public;
grant execute on function public.join_waitlist(text) to anon, authenticated;
