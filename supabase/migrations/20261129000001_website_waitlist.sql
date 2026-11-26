-- Launch waitlist for alameenfoundation.org.
-- The table is closed to clients; the public can only add an address through
-- join_waitlist(), which never reveals whether an address is already listed.

create table if not exists public.waitlist (
  id bigint generated always as identity primary key,
  email text not null,
  source text not null default 'website',
  created_at timestamptz not null default now(),
  constraint waitlist_email_format check (
    char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  )
);

create unique index if not exists waitlist_email_lower_key on public.waitlist (lower(email));

alter table public.waitlist enable row level security;
revoke all on public.waitlist from anon, authenticated;

create or replace function public.join_waitlist(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.waitlist (email) values (lower(trim(p_email)))
  on conflict ((lower(email))) do nothing;
end;
$$;

revoke all on function public.join_waitlist(text) from public;
grant execute on function public.join_waitlist(text) to anon, authenticated;
