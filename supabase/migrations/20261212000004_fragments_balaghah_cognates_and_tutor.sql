-- Classical Arabic Teacher Engine (Milestone 2):
--   - Scholar-verified Layer 3 syntax fragments (quran_fragments)
--   - Scholar-verified Layer 4 Balaghah contrast cards (balaghah_notes)
--   - Scholar-verified Arabic-Hausa cognate bridges (hausa_cognates)
--   - Adult 18+ opt-in grounded AI "Ustadh" (/v1/tutor/*) cache, quota, and inaccuracy reporting
--
-- Reference tables are service-role only (RLS enabled, no client policies => default deny).
-- Learner tables enforce public.is_my_learner(learner_id).

alter table public.learner_teacher_prefs
  add column if not exists ai_ustadh_opt_in boolean not null default false;

-- Layer 3: Syntactic fragments & 'amil (governor) links.
-- Hard gate: no row can be marked scholar_reviewed = true without a recorded reviewer_id.
create table public.quran_fragments (
  id text primary key,
  verse_key text not null,
  chapter int not null check (chapter between 1 and 114),
  verse int not null check (verse >= 1),
  start_pos int not null check (start_pos >= 1),
  end_pos int not null check (end_pos >= start_pos),
  fragment_type text not null check (
    fragment_type in (
      'idafah',
      'jar_majrur',
      'mawsuf_sifah',
      'harf_nasb',
      'isharah',
      'jumlah_ismiyyah',
      'jumlah_filiyyah',
      'fronted_object'
    )
  ),
  governor_pos int,
  governed_pos int,
  role_map jsonb not null default '{}'::jsonb,
  consensus_status text not null default 'unanimous'
    check (consensus_status in ('unanimous', 'majority_with_ikhtilaf')),
  ikhtilaf_note jsonb,
  provenance text not null default 'clean_room_maqam',
  scholar_reviewed boolean not null default false,
  reviewer_id text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint quran_fragments_reviewer_required check (
    not scholar_reviewed or (reviewer_id is not null and length(trim(reviewer_id)) > 0)
  )
);

create index quran_fragments_verse_idx
  on public.quran_fragments (verse_key, scholar_reviewed);
create index quran_fragments_chapter_idx
  on public.quran_fragments (chapter, fragment_type)
  where scholar_reviewed = true;

alter table public.quran_fragments enable row level security;
grant all on public.quran_fragments to service_role;

-- Layer 4: Curated, scholar-verified Balaghah contrast cards ("Why this Arabic?").
create table public.balaghah_notes (
  id text primary key,
  verse_key text not null,
  device_type text not null check (
    device_type in ('taqdim', 'jumlah_ismiyyah_vs_filiyyah', 'tarif_tankir', 'voice_shift', 'iltifat', 'other')
  ),
  contrast_arabic text not null,
  explanation_en text not null,
  explanation_ar text not null,
  explanation_ha text not null,
  consensus_status text not null default 'unanimous'
    check (consensus_status in ('unanimous', 'majority_with_ikhtilaf')),
  ikhtilaf_note jsonb,
  scholar_reviewed boolean not null default false,
  reviewer_id text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint balaghah_notes_reviewer_required check (
    not scholar_reviewed or (reviewer_id is not null and length(trim(reviewer_id)) > 0)
  )
);

create index balaghah_notes_verse_idx
  on public.balaghah_notes (verse_key)
  where scholar_reviewed = true;

alter table public.balaghah_notes enable row level security;
grant all on public.balaghah_notes to service_role;

-- Scholar-verified Arabic-Hausa cognate bridges (shown only when UI language is Hausa).
create table public.hausa_cognates (
  root text primary key references public.quran_roots (root) on delete cascade,
  hausa_word text not null,
  hausa_gloss text not null,
  bridge_note_ha text not null,
  scholar_reviewed boolean not null default false,
  reviewer_id text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint hausa_cognates_reviewer_required check (
    not scholar_reviewed or (reviewer_id is not null and length(trim(reviewer_id)) > 0)
  )
);

alter table public.hausa_cognates enable row level security;
grant all on public.hausa_cognates to service_role;

-- Grounded AI Ustadh response cache (service-role only, keyed by canonical linguistics tuple).
create table public.tutor_response_cache (
  cache_key text primary key,
  verse_key text not null,
  word_pos int,
  question_intent text not null,
  lang text not null check (lang in ('en', 'ar', 'ha')),
  schema_version smallint not null default 1,
  answer_text text not null,
  citations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.tutor_response_cache enable row level security;
grant all on public.tutor_response_cache to service_role;

-- Per-learner daily fair-use quota for /v1/tutor/* (waqf cost guardrail).
create table public.tutor_daily_usage (
  learner_id uuid not null references public.learners (id) on delete cascade,
  local_date date not null,
  count int not null default 0 check (count >= 0),
  updated_at timestamptz not null default now(),
  primary key (learner_id, local_date)
);

alter table public.tutor_daily_usage enable row level security;
grant select, insert, update, delete on public.tutor_daily_usage to authenticated;
grant all on public.tutor_daily_usage to service_role;

create policy tutor_daily_usage_owner on public.tutor_daily_usage
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));

-- 1-tap inaccuracy reporting required by Quran Foundation AI Derived Material terms.
create table public.tutor_inaccuracy_reports (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.learners (id) on delete cascade,
  verse_key text not null,
  word_pos int,
  cache_key text,
  reason text not null check (length(trim(reason)) > 0 and length(reason) <= 1000),
  created_at timestamptz not null default now()
);

create index tutor_inaccuracy_reports_recent_idx
  on public.tutor_inaccuracy_reports (created_at desc);

alter table public.tutor_inaccuracy_reports enable row level security;
grant select, insert on public.tutor_inaccuracy_reports to authenticated;
grant all on public.tutor_inaccuracy_reports to service_role;

create policy tutor_inaccuracy_reports_owner on public.tutor_inaccuracy_reports
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));
