alter table public.learner_settings
  add column new_words_per_day smallint not null default 10
    check (new_words_per_day between 0 and 50);

alter table public.word_progress
  add column started_on date;

create index word_progress_learner_started_on_idx
  on public.word_progress (learner_id, started_on)
  where started_on is not null;
