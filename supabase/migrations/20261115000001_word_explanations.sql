-- AI-written explanations of Quran words (spec 2026-11-15-explain-word-design.md). Generated from
-- reference data only (quran_words / quran_roots): nothing about the user is sent to the model.
-- One note per word form and prompt version, shared by everyone; the server reads and writes as the
-- service, so RLS is on with no policies (default deny for clients).
create table public.word_explanations (
  lemma text not null,
  form_label text not null,
  root text not null default '',
  prompt_version int not null,
  model text not null,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  primary key (lemma, form_label, root, prompt_version)
);

-- New notes generated per account per UTC day (stored notes are free).
create table public.word_explanation_usage (
  account_id uuid not null references public.accounts (id) on delete cascade,
  day date not null,
  count int not null default 0 check (count >= 0),
  primary key (account_id, day)
);

-- "Report a problem" on a note; reviewed and removed by hand.
create table public.word_explanation_reports (
  id bigint generated always as identity primary key,
  account_id uuid references public.accounts (id) on delete set null,
  lemma text not null,
  form_label text not null,
  root text not null default '',
  prompt_version int not null,
  created_at timestamptz not null default now()
);

alter table public.word_explanations enable row level security;
alter table public.word_explanation_usage enable row level security;
alter table public.word_explanation_reports enable row level security;
grant all on public.word_explanations, public.word_explanation_usage, public.word_explanation_reports to service_role;
