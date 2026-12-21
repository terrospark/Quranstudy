-- A child's sign-in name: any text of 1 to 30 characters, different only within one family.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.org'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.org');
insert into public.accounts (id, role) values
  ('00000000-0000-0000-0000-00000000000a', 'parent'),
  ('00000000-0000-0000-0000-00000000000b', 'parent');
insert into public.learners (id, account_id, kind, nickname, age_band, level, goal) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'child', 'One', 'under_13', 'cannot_read', 'learn_to_read'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000000a', 'child', 'Two', 'under_13', 'cannot_read', 'learn_to_read'),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000000b', 'child', 'Three', 'under_13', 'cannot_read', 'learn_to_read');

create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if;
end $$;
create function pg_temp.fails(stmt text) returns boolean language plpgsql as $$
begin
  execute stmt;
  return false;
exception when others then
  return true;
end $$;

-- Capitals and spaces are kept, and the family is filled in from the learner.
insert into public.child_credentials (learner_id, username, pin_hash)
values ('10000000-0000-0000-0000-000000000001', 'Yusuf Ali', 'x');
select pg_temp.check(
  (select account_id = '00000000-0000-0000-0000-00000000000a' and username = 'Yusuf Ali'
     from public.child_credentials where learner_id = '10000000-0000-0000-0000-000000000001'),
  'the name is stored as typed and the family comes from the learner');

-- A caller cannot put the row in another family.
update public.child_credentials set account_id = '00000000-0000-0000-0000-00000000000b'
 where learner_id = '10000000-0000-0000-0000-000000000001';
select pg_temp.check(
  (select account_id = '00000000-0000-0000-0000-00000000000a'
     from public.child_credentials where learner_id = '10000000-0000-0000-0000-000000000001'),
  'the family cannot be changed by hand');

-- Another family may use the same name.
insert into public.child_credentials (learner_id, username, pin_hash)
values ('10000000-0000-0000-0000-000000000003', 'Yusuf Ali', 'x');
select pg_temp.check((select count(*) = 2 from public.child_credentials), 'two families share a name');

-- The same family may not, whatever the capitals.
select pg_temp.check(
  pg_temp.fails($$insert into public.child_credentials (learner_id, username, pin_hash)
                  values ('10000000-0000-0000-0000-000000000002', 'yusuf ali', 'x')$$),
  'one family cannot use a name twice');

-- 1 to 30 characters.
select pg_temp.check(
  pg_temp.fails($$insert into public.child_credentials (learner_id, username, pin_hash)
                  values ('10000000-0000-0000-0000-000000000002', '', 'x')$$),
  'an empty name is refused');
select pg_temp.check(
  pg_temp.fails($$insert into public.child_credentials (learner_id, username, pin_hash)
                  values ('10000000-0000-0000-0000-000000000002', repeat('x', 31), 'x')$$),
  'a 31-character name is refused');
insert into public.child_credentials (learner_id, username, pin_hash)
values ('10000000-0000-0000-0000-000000000002', repeat('x', 30), 'x');

-- Still server-only.
select pg_temp.check(not has_table_privilege('authenticated', 'public.child_credentials', 'select'),
  'authenticated cannot read child credentials');
select pg_temp.check(not has_table_privilege('anon', 'public.child_credentials', 'select'),
  'anon cannot read child credentials');

rollback;
