-- A word form can carry more than one part of speech (أَن is a question word and a connector), and
-- the note differs: the cache key and the reports gain the `pos` column.
alter table public.word_explanations add column pos text not null default '';
alter table public.word_explanation_reports add column pos text not null default '';

-- Existing notes predate the column; fill it where the word table is unambiguous.
update public.word_explanations e
   set pos = w.pos
  from (
    select lemma, form_label, coalesce(root, '') as root, min(pos) as pos
      from public.quran_words
     group by lemma, form_label, coalesce(root, '')
    having count(distinct pos) = 1
  ) w
 where w.lemma = e.lemma and w.form_label = e.form_label
   and w.root = e.root and w.pos is not null;

alter table public.word_explanations drop constraint word_explanations_pkey;
alter table public.word_explanations
  add primary key (lemma, form_label, root, pos, prompt_version);
