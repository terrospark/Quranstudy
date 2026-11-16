-- "Explain this word" no longer uses a model: the word sheet shows the word's meanings and two
-- related words straight from quran_words. The stored notes, daily counts and reports go with it.
drop table if exists public.word_explanation_reports;
drop table if exists public.word_explanation_usage;
drop table if exists public.word_explanations;
