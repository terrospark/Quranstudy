# Explain this word — design

Agreed with the user on 2026-11-15. First feature built on the server's model client
(`server/src/llm/localChatClient.ts`).

> **Changed 2026-11-15:** the model is now self-hosted behind an OpenAI-compatible endpoint
> (Ollama, llama.cpp, vLLM) instead of being reached through OpenRouter. Nothing about a learner
> is sent anywhere; see [`../self-hosting-llm.md`](../self-hosting-llm.md). `LLM_BASE_URL` (empty =
> off) replaces the old `OPENROUTER_API_KEY` switch, and a failed output check is retried once.
> A CPU-only host made a 25 s wait feel broken, so the note is now streamed to the app as the model
> writes it, and the prompt was cut to 2–3 sentences (`PROMPT_VERSION = 4`).

## 1. What the user sees

In the Reader's word sheet, under the Root section, an **"Explain this word"** button. A tap shows a short note (2 to 3 sentences, under 300 characters) on the word's root, its form and its family of words, labelled "AI explanation, from the Quranic Arabic Corpus", with a **Report a problem** link. Nothing is generated or shown unless the user taps.

Hidden when: the server has no local model endpoint (503 `explain_not_configured`), the word has no lemma (particles; 404 `not_explainable`), the active learner is in **child mode** (or there is no signed-in learner), or root data is not imported.

## 2. Grounding and safety

The model receives only facts from the database, as JSON: the lemma, its root letters, form label, part of speech, the lemma's commonest meanings (`meaningOf` over its glosses), the root's meanings, its count, and up to 5 sibling lemmas of the same root with their commonest meaning. **No user data is sent** — no account, learner, reading or child data.

The system prompt (versioned, `PROMPT_VERSION = 4`) tells it to explain only those facts in plain English, never write Arabic script at all (the app shows the Arabic beside the note; name a word in transliteration if it must), never quote or translate Quran verses, never give tafsir, rulings or opinions, and say it is unsure rather than guess. English-only was chosen after a 3B local model kept inventing Arabic forms it was not given (`غَيْب` → `غياب`), which the output check rejects.

The answer is checked before it is stored: 40–900 characters after trimming, and every Arabic-script word in it (diacritics removed) must be the lemma, the root (spaced or not) or a given sibling. A failed check retries once — naming the invented Arabic word back to the model, which is what makes a small model correct itself — and then answers 502 `explain_failed`; nothing is stored.

## 3. Server

- Migration `word_explanations` (lemma, form_label, root '' when none, pos '' when none, prompt_version, model, body, created_at; primary key on the first five), `word_explanation_usage` (account_id, day, count) and `word_explanation_reports` (account_id, lemma, form_label, root, pos, prompt_version, created_at). `20261115000002_word_explanation_pos.sql` added `pos` to both notes and reports: a form that is two parts of speech (أَن as a question word and as a connector) gets its own note. RLS on, no policies: the server reads and writes as the service.
- Routes, signed in, under `/v1/words/:location`:
  - `GET  /explanation` → `{ explanation: { text, model } | null }`.
  - `POST /explanation` → the stored note, or a new one. Generating counts toward **30 new notes per account per UTC day** (429 `explain_limit`); stored notes do not count. Two people asking at once may both generate; the first insert wins and both get the stored note. A second request for the same form while one is running joins it, so a double tap pays once.
  - With `Accept: text/event-stream` the same `POST` answers as server-sent events instead of JSON: `delta {text}` per piece of the note as the model writes it, `reset {}` before a retry (the text already shown is wrong), then `note {explanation}` or `error {status, code, message}` — and the response body always ends there. A stored note or a 429 arrives the same way, as a single event. The JSON path is unchanged for every other client.
  - `POST /explanation/report` → 204; the note stays until removed by hand.
- `AppDeps.llm` (the local model client, or null when `LLM_BASE_URL` is unset): with no client every route answers 503 `explain_not_configured`. The model call is aborted after `LLM_TIMEOUT_MS` (60 s by default); a model error or a failed check is retried once, then 502.

## 4. App

`src/api/explainStream.ts` streams the note (`streamExplanation`, over `XMLHttpRequest` because RN's `fetch` cannot read a body as it arrives; a 401 falls back to the plain `api()` request so the token refresh is reused), `src/api/explain.ts` turns it into hooks (`useExplainWord`, `useExplainPartial`, `useReportExplanation`), and `src/features/roots/WordExplainSection.tsx` (in `WordSheet.tsx`, the word sheet is React Native on every platform) shows the text as it is written, with "Writing the explanation…" under it. The stream may go silent for 90 s (`EXPLAIN_TIMEOUT_MS`) before the request counts as offline; the app's default timeout stays 10 s.

## 5. Privacy

`docs/PRIVACY.md` gains a line: word explanations are generated from Quran reference data only, by a language model running on our own infrastructure; nothing about the user is sent to a third party.

## 6. Out of scope

The root page, child-mode switch for parents, other languages, removing reported notes from the app.
