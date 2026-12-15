-- RLS behaviour tests. Runs inside a transaction that is rolled back.
-- Users: A (parent, consent confirmed), B (other adult), C (parent, no consent).
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.org'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.org'),
  ('00000000-0000-0000-0000-00000000000c', 'c@example.org');

-- Test helper: act as a given user (role authenticated + JWT sub), or as nobody (anon).
create function pg_temp.act_as(uid text) returns void language plpgsql as $$
begin
  if uid is null then
    perform set_config('request.jwt.claims', '', true);
    execute 'set local role anon';
  else
    perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
  end if;
end $$;

create function pg_temp.expect_error(sql text, label text) returns void language plpgsql as $$
begin
  execute sql;
  raise exception 'FAIL: expected an error for: %', label;
exception
  when insufficient_privilege or check_violation or with_check_option_violation then
    null; -- expected
  when others then
    if sqlerrm like 'FAIL:%' then raise; end if;
    if sqlstate = '42501' or sqlerrm like '%row-level security%' then null; else raise; end if;
end $$;

create function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAIL: %', label; end if;
end $$;

-- Each user creates their own account row.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
insert into public.accounts (id, role) values ('00000000-0000-0000-0000-00000000000a', 'parent');
select pg_temp.expect_error(
  $q$insert into public.accounts (id, role) values ('00000000-0000-0000-0000-00000000000b', 'learner')$q$,
  'A cannot create an account row for B');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
insert into public.accounts (id, role) values ('00000000-0000-0000-0000-00000000000b', 'learner');
select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
insert into public.accounts (id, role) values ('00000000-0000-0000-0000-00000000000c', 'parent');

-- Users cannot write consent records themselves.
select pg_temp.expect_error(
  $q$insert into public.parental_consents (account_id, policy_version, token_hash, expires_at)
     values ('00000000-0000-0000-0000-00000000000c', 'v1', 'x', now() + interval '1 day')$q$,
  'users cannot insert consent rows');

-- Server (service role) records A's confirmed consent.
reset role;
insert into public.parental_consents (account_id, policy_version, token_hash, expires_at, confirmed_at)
values ('00000000-0000-0000-0000-00000000000a', 'v1', 'hash-a', now() + interval '2 days', now());

-- A (consent confirmed) can add children; C (no consent) cannot.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
insert into public.learners (id, account_id, kind, nickname, age_band, level, goal, child_mode)
values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', 'child', 'Little star', 'under_13', 'cannot_read', 'learn_to_read', true);
insert into public.ayah_progress (learner_id, verse_key, chapter, juz, status)
values ('10000000-0000-0000-0000-000000000001', '1:1', 1, 1, 'learning');

select pg_temp.act_as('00000000-0000-0000-0000-00000000000c');
select pg_temp.expect_error(
  $q$insert into public.learners (account_id, kind, nickname, age_band, level, goal)
     values ('00000000-0000-0000-0000-00000000000c', 'child', 'Kid', 'under_13', 'cannot_read', 'learn_to_read')$q$,
  'C cannot add a child without consent');
insert into public.learners (account_id, kind, nickname, age_band, level, goal)
values ('00000000-0000-0000-0000-00000000000c', 'self', 'Me', '18_plus', 'reads_slowly', 'daily_reading');

-- B sees nothing of A, and cannot write into A's learner.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from public.accounts) = 1, 'B sees only own account');
select pg_temp.check((select count(*) from public.learners) = 0, 'B sees no learners of others');
select pg_temp.check((select count(*) from public.ayah_progress) = 0, 'B sees no progress of others');
select pg_temp.check((select count(*) from public.parental_consents) = 0, 'B sees no consents of others');
select pg_temp.expect_error(
  $q$insert into public.ayah_progress (learner_id, verse_key, chapter, juz, status)
     values ('10000000-0000-0000-0000-000000000001', '1:2', 1, 1, 'new')$q$,
  'B cannot write progress for A''s child');
select pg_temp.expect_error(
  $q$insert into public.daily_portion_ayah_done (learner_id, local_date, verse_key)
     values ('10000000-0000-0000-0000-000000000001', '2026-11-08', '1:1')$q$,
  'B cannot record done ayahs for A''s child');
select pg_temp.expect_error(
  $q$insert into public.learner_teacher_prefs (learner_id, focus_track_type)
     values ('10000000-0000-0000-0000-000000000001', 'juz_amma')$q$,
  'B cannot modify teacher prefs for A''s child');
select pg_temp.expect_error(
  $q$insert into public.learner_queued_words (learner_id, lemma)
     values ('10000000-0000-0000-0000-000000000001', 'حَمْد')$q$,
  'B cannot queue words for A''s child');
select pg_temp.expect_error(
  $q$insert into public.learner_slate (learner_id, verse_key, written_on)
     values ('10000000-0000-0000-0000-000000000001', '1:1', '2026-12-11')$q$,
  'B cannot write on the slate of A''s child');
select pg_temp.expect_error(
  $q$insert into public.learner_ayah_journey (learner_id, verse_key)
     values ('10000000-0000-0000-0000-000000000001', '1:1')$q$,
  'B cannot dye the Fatihah page of A''s child');
select pg_temp.expect_error(
  $q$insert into public.fire_credit_events (learner_id, request_id, source_verse_key, source_action)
     values ('10000000-0000-0000-0000-000000000001', gen_random_uuid(), '1:1', 'ayah_comprehension')$q$,
  'B cannot write FIRe credit events for A''s child');
update public.learners set nickname = 'hacked' where id = '10000000-0000-0000-0000-000000000001';
delete from public.ayah_progress where learner_id = '10000000-0000-0000-0000-000000000001';

-- Anonymous users see nothing.
select pg_temp.act_as(null);
select pg_temp.expect_error($q$select count(*) from public.learners$q$, 'anon cannot read learners');

-- A still has their data untouched, and sees their own consent.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.check((select nickname from public.learners where id = '10000000-0000-0000-0000-000000000001') = 'Little star', 'A''s child unchanged');
select pg_temp.check((select count(*) from public.ayah_progress) = 1, 'A''s progress intact');
select pg_temp.check((select count(*) from public.parental_consents) = 1, 'A sees own consent');

-- The Fatihah journey: in order, and never undone, even by the owner.
select pg_temp.expect_error(
  $q$insert into public.learner_ayah_journey (learner_id, verse_key)
     values ('10000000-0000-0000-0000-000000000001', '1:3')$q$,
  'A cannot dye ayah 3 before ayah 1');
insert into public.learner_ayah_journey (learner_id, verse_key) values ('10000000-0000-0000-0000-000000000001', '1:1');
insert into public.learner_ayah_journey (learner_id, verse_key) values ('10000000-0000-0000-0000-000000000001', '1:2');
select pg_temp.expect_error(
  $q$delete from public.learner_ayah_journey where learner_id = '10000000-0000-0000-0000-000000000001'$q$,
  'A cannot undye the page');
select pg_temp.expect_error(
  $q$update public.learner_ayah_journey set verse_key = '1:7' where learner_id = '10000000-0000-0000-0000-000000000001'$q$,
  'A cannot move a dyed ayah');
select pg_temp.check((select count(*) from public.learner_ayah_journey) = 2, 'A''s journey intact');

-- Constraints: a self profile must be 18+, a child cannot be 18+.
select pg_temp.expect_error(
  $q$insert into public.learners (account_id, kind, nickname, age_band, level, goal)
     values ('00000000-0000-0000-0000-00000000000a', 'child', 'Grown', '18_plus', 'cannot_read', 'learn_to_read')$q$,
  'child profile cannot be 18+');

-- Reference knowledge-graph tables are service-role only: authenticated clients cannot write or read them.
select pg_temp.act_as('00000000-0000-0000-0000-00000000000a');
select pg_temp.expect_error(
  $q$insert into public.knowledge_nodes (id, layer, node_type, arabic_label, child_label_key, classical_label_key)
     values ('l1:clitic:bi', 1, 'clitic', 'بِـ', 'cliticBiChild', 'cliticBiClassical')$q$,
  'authenticated user cannot write knowledge_nodes');
select pg_temp.expect_error(
  $q$select count(*) from public.knowledge_nodes$q$,
  'authenticated user cannot read service-role knowledge_nodes');
select pg_temp.expect_error(
  $q$insert into public.quran_fragments (id, verse_key, chapter, verse, start_pos, end_pos, fragment_type, scholar_reviewed)
     values ('f1', '1:1', 1, 1, 1, 2, 'idafah', true)$q$,
  'authenticated user cannot write quran_fragments');
-- Tables the server alone uses are refused outright, to a signed-in account and to a visitor.
select pg_temp.expect_error($q$select count(*) from public.parent_pins$q$, 'account cannot read parent_pins');
select pg_temp.expect_error($q$select count(*) from public.child_credentials$q$, 'account cannot read child_credentials');
select pg_temp.expect_error($q$select count(*) from public.child_devices$q$, 'account cannot read child_devices');
select pg_temp.expect_error($q$select count(*) from public.child_pairings$q$, 'account cannot read child_pairings');
select pg_temp.expect_error($q$select count(*) from public.child_login_attempts$q$, 'account cannot read child_login_attempts');
select pg_temp.expect_error($q$select count(*) from public.quran_lock_settings$q$, 'account cannot read quran_lock_settings');
select pg_temp.expect_error($q$select count(*) from public.quran_lock_overrides$q$, 'account cannot read quran_lock_overrides');
select pg_temp.expect_error($q$select count(*) from public.quran_lock_tamper$q$, 'account cannot read quran_lock_tamper');
select pg_temp.expect_error($q$select count(*) from public.quran_words$q$, 'account cannot read quran_words directly');
select pg_temp.expect_error($q$select count(*) from public.quran_lemmas$q$, 'account cannot read quran_lemmas directly');
select pg_temp.expect_error($q$select count(*) from public.quran_roots$q$, 'account cannot read quran_roots directly');
select pg_temp.expect_error($q$select count(*) from public.algorithm_versions$q$, 'account cannot read algorithm_versions');
select pg_temp.expect_error($q$delete from public.parent_pins$q$, 'account cannot delete parent_pins');
reset role;
select pg_temp.act_as(null);
select pg_temp.expect_error($q$select count(*) from public.parent_pins$q$, 'visitor cannot read parent_pins');
select pg_temp.expect_error($q$select count(*) from public.child_devices$q$, 'visitor cannot read child_devices');
select pg_temp.expect_error($q$select count(*) from public.quran_words$q$, 'visitor cannot read quran_words directly');
reset role;
select pg_temp.expect_error(
  $q$insert into public.quran_fragments (id, verse_key, chapter, verse, start_pos, end_pos, fragment_type, scholar_reviewed, reviewer_id)
     values ('f-bad', '1:1', 1, 1, 1, 2, 'idafah', true, null)$q$,
  'scholar_reviewed = true requires non-null reviewer_id');

-- Revoking consent deletes child profiles and their progress.
reset role;
update public.parental_consents set revoked_at = now() where account_id = '00000000-0000-0000-0000-00000000000a';
select pg_temp.check((select count(*) from public.learners where account_id = '00000000-0000-0000-0000-00000000000a' and kind = 'child') = 0, 'children deleted on revoke');
select pg_temp.check((select count(*) from public.ayah_progress where learner_id = '10000000-0000-0000-0000-000000000001') = 0, 'child progress deleted on revoke');

-- Deleting the auth user deletes everything.
delete from auth.users where id = '00000000-0000-0000-0000-00000000000c';
select pg_temp.check((select count(*) from public.learners where account_id = '00000000-0000-0000-0000-00000000000c') = 0, 'account deletion cascades');

rollback;
