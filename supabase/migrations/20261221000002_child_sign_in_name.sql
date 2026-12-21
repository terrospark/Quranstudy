-- A child's sign-in name is now whatever the parent types (any script, capitals, spaces; 1 to 30
-- characters), and it only has to differ from the parent's own other children. Two families may
-- use the same name, because a child's phone sends the parent's email with it.

alter table public.child_credentials drop constraint child_credentials_username_check;
drop index public.child_credentials_username_key;

-- The family the name belongs to, kept beside it so one index can keep names apart per family.
alter table public.child_credentials
  add column account_id uuid references public.accounts (id) on delete cascade;
update public.child_credentials c
   set account_id = l.account_id
  from public.learners l
 where l.id = c.learner_id;
alter table public.child_credentials alter column account_id set not null;

-- Filled in here, never by the caller: a row cannot claim a family its learner is not in.
create function public.child_credentials_set_account() returns trigger
language plpgsql set search_path = '' as $$
begin
  select l.account_id into strict new.account_id from public.learners l where l.id = new.learner_id;
  return new;
end $$;
create trigger child_credentials_set_account
  before insert or update on public.child_credentials
  for each row execute function public.child_credentials_set_account();

alter table public.child_credentials
  add constraint child_credentials_username_check check (char_length(username) between 1 and 30);
create unique index child_credentials_family_name_key
  on public.child_credentials (account_id, lower(username));
