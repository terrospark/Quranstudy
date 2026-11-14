# Explain this word (OpenRouter) — design

Agreed with the user on 2026-11-15. First feature built on the server OpenRouter client (`server/src/llm/openRouterClient.ts`).

## 1. What the user sees

In the Reader's word sheet, under the Root section, an **"Explain this word"** button. A tap shows a short note (3 to 5 sentences) on the word's root, its form and its family of words, labelled "AI explanation, from the Quranic Arabic Corpus", with a **Report a problem** link. Nothing is generated or shown unless the user taps.

Hidden when: the server has no OpenRouter key (503 `explain_not_configured`), the word has no lemma (particles; 404 `not_explainable`), the active learner is in **child mode** (or there is no signed-in learner), or root data is not imported.

## 2. Grounding and safety

The model receives only facts from the database, as JSON: the lemma, its root letters, form label, part of speech, the lemma's commonest meanings (`meaningOf` over its glosses), the root's meanings, its count, and up to 5 sibling lemmas of the same root with their commonest meaning. **No user data is sent** — no account, learner, reading or child data.

The system prompt (versioned, `PROMPT_VERSION = 1`) tells it to explain only those facts in plain English, write Arabic only as the forms given (transliterate otherwise), never quote or translate Quran verses, never give tafsir, rulings or opinions, and say it is unsure rather than guess.

The answer is checked before it is stored: 40–900 characters after trimming, and every Arabic-script word in it (diacritics removed) must be the lemma, the root (spaced or not) or a given sibling. A failed check is a 502 `explain_failed`; nothing is stored.

## 3. Server

- Migration `word_explanations` (lemma, form_label, root '' when none, prompt_version, model, body, created_at; primary key on the first four), `word_explanation_usage` (account_id, day, count) and `word_explanation_reports` (account_id, lemma, form_label, root, prompt_version, created_at). RLS on, no policies: the server reads and writes as the service.
- Routes, signed in, under `/v1/words/:location`:
  - `GET  /explanation` → `{ explanation: { text, model } | null }`.
  - `POST /explanation` → the stored note, or a new one. Generating counts toward **30 new notes per account per UTC day** (429 `explain_limit`); stored notes do not count. Two people asking at once may both generate; the first insert wins and both get the stored note.
  - `POST /explanation/report` → 204; the note stays until removed by hand.
- `AppDeps.llm` (the OpenRouter client, or null when `OPENROUTER_API_KEY` is unset): with no client every route answers 503 `explain_not_configured`. The model call is aborted after 25 s (502).

## 4. App

`src/api/explain.ts` (`useWordExplanation`, `useExplainWord`, `useReportExplanation`), `src/features/roots/WordExplainSection.tsx` in `WordSheet.tsx` (the word sheet is React Native on every platform). The explain request gets a 30 s timeout (`ApiInit.timeoutMs`); the app's default stays 10 s.

## 5. Privacy

`docs/PRIVACY.md` gains a line: word explanations are generated from Quran reference data only; nothing about the user is sent to the AI provider, which is restricted to providers that do not store or train on prompts.

## 6. Out of scope

The root page, child-mode switch for parents, other languages, removing reported notes from the app.
