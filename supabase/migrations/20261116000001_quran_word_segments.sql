-- Keep the Quranic Arabic Corpus segments so grammar and attached particles can be computed locally.
alter table public.quran_words
  add column segments jsonb not null default '[]'::jsonb;

create index quran_words_lemma_idx on public.quran_words (lemma, chapter, verse, position)
  where lemma is not null;
