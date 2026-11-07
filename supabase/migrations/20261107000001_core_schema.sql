-- Jariya core schema: accounts, parental consent, learners and learner progress.
--
-- Principles (see docs/PLAN.md §2):
--   * An ACCOUNT is an adult (18+) who logs in. A LEARNER is whoever is learning.
--   * Children and teens are learner profiles under a parent account: no login, no email.
--   * Child profiles store only a nickname, age band and progress.
--   * Row-level security on EVERY table. Default deny.

-- ---------------------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------------------
create table public.accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 40),
  locale text not null default 'en' check (locale ~ '^[a-z]{2,3}$'),
  role text not null check (role in ('learner', 'parent')),
  adult_attested_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------------------
-- Parental consent (Nigeria Data Protection Act 2023). Written only by the server
-- (service role). The raw email token is never stored, only its SHA-256 hash.
-- ---------------------------------------------------------------------------------------
create table public.parental_consents (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  policy_version text not null,
  token_hash text not null unique,
  requested_at timestamptz not null default now(),
  expires_at timestamptz not null,
  confirmed_at timestamptz,
  revoked_at timestamptz
);
create index parental_consents_account_idx on public.parental_consents (account_id);

create function public.has_active_consent(p_account uuid) returns boolean
language sql stable security invoker set search_path = public as $$
  select exists (
    select 1 from public.parental_consents c
     where c.account_id = p_account
       and c.confirmed_at is not null
       and c.revoked_at is null
  )
$$;

-- ---------------------------------------------------------------------------------------
-- Learners
-- ---------------------------------------------------------------------------------------
create table public.learners (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  kind text not null check (kind in ('self', 'child')),
  nickname text not null check (char_length(btrim(nickname)) between 1 and 30),
  age_band text not null check (age_band in ('under_13', '13_17', '18_plus')),
  level text not null check (level in ('cannot_read', 'learning_letters', 'reads_slowly', 'reads_fluently', 'memorizing')),
  goal text not null check (goal in ('learn_to_read', 'understand', 'memorize', 'daily_reading')),
  child_mode boolean not null default false,
  avatar_key text check (avatar_key is null or avatar_key ~ '^[a-z0-9_]{1,30}$'),
  created_at timestamptz not null default now(),
  constraint learner_kind_age check (
    (kind = 'self' and age_band = '18_plus') or (kind = 'child' and age_band <> '18_plus')
  )
);
create index learners_account_idx on public.learners (account_id);
create unique index learners_one_self_per_account on public.learners (account_id) where kind = 'self';

create function public.is_my_learner(p_learner uuid) returns boolean
language sql stable security invoker set search_path = public as $$
  select exists (select 1 from public.learners l where l.id = p_learner and l.account_id = auth.uid())
$$;

-- When consent is revoked, child profiles (and, by cascade, their progress) are deleted.
create function public.delete_children_on_consent_revoke() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.revoked_at is not null and old.revoked_at is null
     and not public.has_active_consent(new.account_id) then
    delete from public.learners where account_id = new.account_id and kind = 'child';
  end if;
  return new;
end $$;

create trigger parental_consents_revoke
  after update of revoked_at on public.parental_consents
  for each row execute function public.delete_children_on_consent_revoke();

-- ---------------------------------------------------------------------------------------
-- Learner settings, wird, streaks, memorization, lessons, badges
-- ---------------------------------------------------------------------------------------
create table public.learner_settings (
  learner_id uuid primary key references public.learners (id) on delete cascade,
  translation_id int check (translation_id > 0),
  reciter_id int check (reciter_id > 0),
  playback_rate numeric(3, 2) not null default 1.0 check (playback_rate between 0.5 and 1.5),
  font_scale numeric(3, 2) not null default 1.0 check (font_scale between 0.8 and 2.0),
  reader_mode text not null default 'verse' check (reader_mode in ('verse', 'mushaf')),
  updated_at timestamptz not null default now()
);

create table public.wird_settings (
  learner_id uuid primary key references public.learners (id) on delete cascade,
  unit text not null check (unit in ('ayahs', 'pages', 'minutes')),
  amount int not null check (amount between 1 and 604),
  reminder_time time,
  timezone text not null default 'Africa/Lagos' check (char_length(timezone) between 1 and 64),
  start_position text check (start_position is null or start_position ~ '^(\d{1,3}:\d{1,3}|p:\d{1,3})$'),
  updated_at timestamptz not null default now()
);

create table public.wird_days (
  learner_id uuid not null references public.learners (id) on delete cascade,
  local_date date not null,
  amount_done int not null default 0 check (amount_done >= 0),
  completed boolean not null default false,
  primary key (learner_id, local_date)
);

create table public.streaks (
  learner_id uuid primary key references public.learners (id) on delete cascade,
  current_length int not null default 0 check (current_length >= 0),
  longest_length int not null default 0 check (longest_length >= 0),
  last_completed_date date,
  grace_used_on date,
  updated_at timestamptz not null default now()
);

create table public.ayah_progress (
  learner_id uuid not null references public.learners (id) on delete cascade,
  verse_key text not null check (verse_key ~ '^\d{1,3}:\d{1,3}$'),
  chapter smallint not null check (chapter between 1 and 114),
  juz smallint not null check (juz between 1 and 30),
  status text not null check (status in ('new', 'learning', 'memorized')),
  box smallint not null default 0 check (box between 0 and 10),
  next_review_on date,
  last_reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (learner_id, verse_key)
);
create index ayah_progress_due_idx on public.ayah_progress (learner_id, next_review_on);

create table public.lesson_progress (
  learner_id uuid not null references public.learners (id) on delete cascade,
  lesson_id text not null check (lesson_id ~ '^[a-z0-9_.-]{1,64}$'),
  stars smallint not null check (stars between 0 and 3),
  completed_at timestamptz not null default now(),
  primary key (learner_id, lesson_id)
);

create table public.badges (
  learner_id uuid not null references public.learners (id) on delete cascade,
  badge_key text not null check (badge_key ~ '^[a-z0-9_]{1,40}$'),
  awarded_at timestamptz not null default now(),
  primary key (learner_id, badge_key)
);

-- ---------------------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------------------
alter table public.accounts enable row level security;
alter table public.parental_consents enable row level security;
alter table public.learners enable row level security;
alter table public.learner_settings enable row level security;
alter table public.wird_settings enable row level security;
alter table public.wird_days enable row level security;
alter table public.streaks enable row level security;
alter table public.ayah_progress enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.badges enable row level security;

-- No anonymous access to any user data.
revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon;

grant select, insert, update, delete on
  public.accounts, public.learners, public.learner_settings, public.wird_settings,
  public.wird_days, public.streaks, public.ayah_progress, public.lesson_progress, public.badges
  to authenticated;
-- Consent rows are readable by their owner but written only by the server.
grant select on public.parental_consents to authenticated;
grant all on all tables in schema public to service_role;
grant execute on function public.has_active_consent(uuid), public.is_my_learner(uuid) to authenticated;

create policy accounts_owner on public.accounts
  for all to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy consents_owner_read on public.parental_consents
  for select to authenticated
  using (account_id = auth.uid());

create policy learners_owner_read on public.learners
  for select to authenticated using (account_id = auth.uid());
create policy learners_owner_delete on public.learners
  for delete to authenticated using (account_id = auth.uid());
-- A child profile can only be created or kept while the parent has confirmed consent.
create policy learners_owner_insert on public.learners
  for insert to authenticated
  with check (account_id = auth.uid() and (kind = 'self' or public.has_active_consent(auth.uid())));
create policy learners_owner_update on public.learners
  for update to authenticated
  using (account_id = auth.uid())
  with check (account_id = auth.uid() and (kind = 'self' or public.has_active_consent(auth.uid())));

-- All learner-scoped tables share the same rule: the learner belongs to the caller.
do $$
declare t text;
begin
  foreach t in array array['learner_settings', 'wird_settings', 'wird_days', 'streaks',
                           'ayah_progress', 'lesson_progress', 'badges'] loop
    execute format(
      'create policy %I on public.%I for all to authenticated
         using (public.is_my_learner(learner_id))
         with check (public.is_my_learner(learner_id))',
      t || '_owner', t);
  end loop;
end $$;
