-- Vocabulary mastery per learner. A word is a lemma of quran_words (nouns, verbs, adjectives and
-- proper nouns with a gloss); `example` is one location it appears at, for audio and context.
create table public.word_progress (
  learner_id uuid not null references public.learners (id) on delete cascade,
  lemma text not null,
  state text not null check (state in ('learning', 'mastered')),
  due_on date not null,
  streak int not null default 0 check (streak >= 0),
  example text,
  updated_at timestamptz not null default now(),
  primary key (learner_id, lemma)
);

create index word_progress_due_idx on public.word_progress (learner_id, due_on);

alter table public.word_progress enable row level security;
grant select, insert, update, delete on public.word_progress to authenticated;
grant all on public.word_progress to service_role;

create policy word_progress_owner on public.word_progress
  for all to authenticated
  using (public.is_my_learner(learner_id))
  with check (public.is_my_learner(learner_id));
