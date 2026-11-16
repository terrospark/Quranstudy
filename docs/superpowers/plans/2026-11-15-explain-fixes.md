# Explain this word: fixes after the first self-hosted run

Date: 2026-11-15. Branch: `feat/sand-redesign` (from head 2ec828c).

## What the live test showed

The server streamed notes for 1:1:1 and 2:255:3 from Ollama `quran-3b`. Timings:

- 55 s for a cold model;
- 17 s for a warm model;
- 20 ms for a word whose note was already stored.

Server tests (261) and mobile tests (1254) passed, and the iOS bundle builds. Four problems remain.

1. **A note broke the "no Arabic" rule and was stored.** The 2:255:3 note starts "إِلَٰه is a noun…". The prompt (`server/src/words/explain.ts`) says "no Arabic script at all". `checkExplanation`, however, accepts the word's own forms, its siblings and its root.
2. **Notes list too many siblings.** One example: "Its siblings mean heavens, being appointed, naming them, any similarity, or the act of naming." The prompt asks for one or two siblings, but the facts carry five (`SIBLINGS = 5` in `server/src/words/routes.ts`). Meanings also arrive in lower case, so the note says "allah".
3. **The first note after an idle spell takes about a minute.** Ollama runs on the CPU only (no GPU found) and unloads the model after 5 minutes idle. Ollama's OpenAI-compatible endpoint ignores a `keep_alive` field in the request (tested), so keep-alive has to be set on the Ollama process (`OLLAMA_KEEP_ALIVE`).
4. **Nothing restarts after a reboot.** Ollama was started by hand. The system `ollama` service runs as another user and would not see `~/.ollama/models`, which is where `quran-3b` is.

## Fixes, in order

## Progress (2026-11-15, uncommitted)

- **1 done.** Two siblings with meanings (`pickSiblings`), "Allah" capitalised (`properNames`), tests in `server/test/words/facts.test.ts`.
- **2 done differently.** A sample of 10 words showed that refusing all Arabic would fail most notes. The prompt now allows exactly what the check allows: the lemma, a sibling or the root, copied as given, one at a time. It also no longer invites "this fact is missing" sentences. `MODEL_ATTEMPTS` went from 2 to 3. Prompt version is now 6.
  - In the v6 sample, 7 of 8 words passed. 1:6:2 (صِرَٰط) failed all three tries because the model invented Arabic words (سُبْحَانَة, صَرْف).
- **3 half done.** The API warms the model when it starts. `OLLAMA_KEEP_ALIVE` waits on 5.
- **4 and 5 not started.**

### 1. Sibling list (quality)

- Send the model only the 2 most frequent siblings that have a meaning, not 5.
- Write "allah" as "Allah" in meanings before they reach the model.
- Raise `PROMPT_VERSION`, so stored notes built from the old facts are written again.

### 2. Arabic in notes (correctness)

- Measure how often `quran-3b` puts Arabic in a note, over a sample of common words.
- If the retry can absorb it, refuse every Arabic word, as the prompt already says. The existing check stays as it is for other models.
- If it can't, use a safe rewrite instead, so the note doesn't fail.

### 3. Warm the model (speed)

- When the API starts, send the model one tiny request, so the first tap doesn't pay for loading it.
- Set `OLLAMA_KEEP_ALIVE=30m` on the Ollama process (see 5).

### 4. Write notes ahead of time (speed)

- Add a script, `server/scripts/pregenerate-explanations.ts`, that writes notes for the ~500 most frequent words. Each note goes through the same check and is stored.
- Run it once overnight: about 2–3 hours on this CPU.
- Read a sample of the stored notes afterwards.

### 5. Start Ollama at login (setup)

- Add a systemd **user** unit for `ollama serve` with `OLLAMA_KEEP_ALIVE=30m`.
- Describe it in `docs/self-hosting-llm.md`.

### 6. Model choice (later; the user decides)

If quality is still poor after 1 and 2, the options are:

- a stronger local model of about 7B, which is slower on this CPU;
- OpenRouter for the overnight batch only.
