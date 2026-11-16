-- Root and form data for every Quran word, imported from the Quranic Arabic Corpus
-- (corpus.quran.com, GNU GPL, © Kais Dukes) with Quran Foundation English word glosses.
-- Public reference data: the API reads it as the service role, clients never touch it.
create table public.quran_roots (
  root text primary key,            -- Arabic letters, e.g. 'حمد'
  root_bw text not null,            -- Buckwalter, e.g. 'Hmd'
  occurrences int not null default 0,
  forms int not null default 0
);

create table public.quran_words (
  location text primary key,        -- 'chapter:verse:position'
  chapter int not null,
  verse int not null,
  position int not null,
  root text references public.quran_roots (root),
  lemma text,
  pos text not null,
  form_label text not null,
  gloss text
);

create index quran_words_root_idx on public.quran_words (root, chapter, verse, position);

alter table public.quran_roots enable row level security;
alter table public.quran_words enable row level security;
