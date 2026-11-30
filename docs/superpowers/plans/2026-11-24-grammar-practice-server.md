# Grammar Practice — Milestone 1 (Server) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Serve a validated bank of Grammar Topics, Rule Cards and Grammar Items over the API, and schedule Grammar Items with the existing FSRS scheduler in the shared Review queue.

**Architecture:** Hand-authored content lives in `server/content/grammar/` and is validated with zod at load (same pattern as `server/src/lessons/catalog.ts`). Quran items for the case/definiteness/word-type/gender/number/tense topics are generated at runtime from `quran_words.segments` (chapters 1 and 78–114) and cached in memory, so no corpus-derived data is committed. A new `grammar_progress` table stores one FSRS card per (Learner, Grammar Item); `GET /reviews/due` unions it in as `item_type: 'grammar_item'`.

**Tech Stack:** Node 22, TypeScript, Fastify 5, zod 4, ts-fsrs 5.2.3 (via `server/src/progress/fsrs.ts`), Postgres/Supabase migrations, vitest.

**Spec:** Design settled in the grilling session; recorded in `CONTEXT.md` (Grammar Topic, Rule Card, Grammar Item, Grammar Drill, Grammar mastery) and `docs/adr/0002-grammar-items-share-the-review-queue.md`. The decisions this plan depends on are copied into Global Constraints.

## Global Constraints

- Work in worktree `~/Documents/Jariya/Quranstudy-wt-grammar`, branch `feat/grammar-practice` (based on `feat/sand-redesign`).
- All content is original. Nothing is copied from nahww.com / Nahw Academy.
- English only (no Urdu). Rule Card text is plain enough for a 10-year-old.
- Every Rule Card has: Arabic term, transliteration, English name, plain rule, exactly 2 examples.
- Topics (13, in this order). Beginner: `word-types`, `definite-indefinite`, `gender`, `number`, `cases`, `prepositions`, `nominal-sentence`. Intermediate: `verbal-sentence`, `idafa`, `naat`, `verb-tenses`, `inna-sisters`, `kana-sisters`. No Advanced topics.
- Item types (exactly 5): `multiple_choice`, `tap_word`, `choose_ending`, `build_sentence`, `find_root`.
- Hand-authored items: 12–15 per topic. Sources: invented sentences, or Quran from chapter 1 or chapters 78–114 only. Every Quran item shows `chapter:verse`.
- Corpus-generated items only for words whose case ending is visible (last stem character is a Buckwalter vowel or tanwin: `u a i N F K`). Syntactic-role items (mubtada, khabar, fa'il, maf'ul bihi, etc.) are hand-authored only.
- Item IDs are stable forever: hand-authored `<topic>.<nn>` (e.g. `cases.07`); generated `q.<topic>.<chapter>:<verse>:<position>`. Never renumber an existing ID.
- Grading: wrong on first try → `again`; right after opening the hint → `hard`; right first try → `good`. Never `easy`. Retries after a wrong answer do not change the rating. The server maps the outcome to the rating; the client never sends a rating.
- Grammar mastery: no card → `new`; FSRS `state` `mastered` → `mastered`; otherwise `learning`.
- Grammar Items count toward the existing daily review cap (`dueQueueCap`, `max_vocab_reviews`). One mixed queue.
- No feature flag. Never commit the Quranic Arabic Corpus file (`server/scripts/import-roots.ts` header); corpus data stays in the database, so generated items are built at runtime.
- DB tests use `describe.skipIf(!TEST_DATABASE_URL)` like `server/test/progress/reviewRoutes.test.ts`. If `TEST_DATABASE_URL` is unset, report them as skipped — do not claim they passed.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A Grammar Item removed or renamed in the bank while a Learner still has a card for it** — the due queue must silently skip it, not return an item the client cannot render. Test in Task 5.
2. **Corpus words with no visible ending (e.g. pausal or indeclinable forms) or missing features** — the generator must emit no item rather than an item with a wrong answer. Test in Task 3.
3. **Duplicate review submissions (offline replay, double tap)** — the same `request_id` returns the stored result without rescheduling twice. Test in Task 4.
4. **Hand-authored item whose answer is not among its options, or a Quran reference outside 1 / 78–114** — bank load must fail, so a bad edit breaks CI rather than the app. Test in Task 1.
5. **Fresh database with no `quran_words` rows (dev, tests)** — `GET /v1/grammar` still returns the hand-authored bank with an empty generated set. Test in Task 3.

## File Structure

- Create `server/src/grammar/bank.ts` — zod schemas, types, `loadGrammarBank`, `gradeGrammarAnswer`.
- Create `server/content/grammar/topics.json` — 13 topics with Rule Cards.
- Create `server/content/grammar/items/<topic-id>.json` — one file per topic, hand-authored items.
- Create `server/src/grammar/corpusItems.ts` — pure generator + cached DB source.
- Create `server/src/grammar/grammarReview.ts` — FSRS review of one Grammar Item.
- Create `server/src/grammar/routes.ts` — public bank route, learner progress + review routes.
- Create `supabase/migrations/20261128000001_grammar_progress.sql`.
- Modify `server/src/progress/reviewRoutes.ts` — union `grammar_progress`.
- Modify `server/src/app.ts`, `server/src/progress/routes.ts` — register routes.
- Tests in `server/test/grammar/`.

---

### Task 1: Bank schema, loader and grading

**Files:**
- Create: `server/src/grammar/bank.ts`
- Create: `server/content/grammar/topics.json` (all 13 topics, Rule Cards complete), `server/content/grammar/items/cases.json` (2 items only, as a fixture to prove loading; Tasks 6–7 fill it)
- Test: `server/test/grammar/bank.test.ts`, fixtures in `server/test/grammar/fixtures/`

**Interfaces:**
- Produces:
  - `type GrammarLevel = 'beginner' | 'intermediate'`
  - `type GrammarTopic = { id: string; level: GrammarLevel; order: number; title: string; arabicTerm: string; transliteration: string; rule: string; examples: [{ arabic: string; english: string }, { arabic: string; english: string }] }`
  - `type GrammarSource = { kind: 'invented' } | { kind: 'quran'; chapter: number; verse: number }`
  - `type GrammarItem` — discriminated union on `type`, all variants share `{ id: string; topic: string; prompt: string; explanation: string; source: GrammarSource }`:
    - `multiple_choice`: `{ arabic?: string; options: string[]; answer: number }`
    - `tap_word`: `{ words: string[]; answer: number }` (words in reading order)
    - `choose_ending`: `{ arabic: string; options: string[]; answer: number }` (options are full word forms)
    - `build_sentence`: `{ english: string; tokens: string[] }` (tokens in correct order; client shuffles)
    - `find_root`: `{ word: string; options: string[]; answer: number }`
  - `type GrammarBank = { version: number; topics: GrammarTopic[]; items: GrammarItem[] }`
  - `loadGrammarBank(dir?: URL | string): GrammarBank` — default dir `../../content/grammar/` relative to the module.
  - `type GrammarOutcome = { correctFirstTry: boolean; usedHint: boolean }`
  - `gradeGrammarAnswer(o: GrammarOutcome): 'again' | 'hard' | 'good'`

- [ ] **Step 1: Write failing tests** in `server/test/grammar/bank.test.ts`:
  - `loads the shipped bank`: `loadGrammarBank()` returns 13 topics whose ids equal the Global Constraints list in order; every topic has 2 examples.
  - `rejects duplicate item ids`, `rejects an item whose topic does not exist`, `rejects answer index out of range`, `rejects options with fewer than 2 or more than 4 entries`, `rejects build_sentence with fewer than 2 tokens`, `rejects a Quran source outside chapter 1 and 78–114` (e.g. `{chapter: 2, verse: 2}`), `rejects verse < 1`, `rejects an item id not matching its topic prefix` (`gender.01` in `cases.json`) — each loads a fixture dir and expects `toThrow()`.
  - `grades outcomes`: `{true,false}→'good'`, `{true,true}→'hard'`, `{false,false}→'again'`, `{false,true}→'again'`.
- [ ] **Step 2: Run** `cd server && npx vitest run test/grammar/bank.test.ts` — expect FAIL (module not found).
- [ ] **Step 3: Implement `server/src/grammar/bank.ts`.** Reads `topics.json` (`{ version, topics }`) and every `items/*.json` (each an array of items). Item id regex `^[a-z-]+\.\d{2}$` for hand-authored items, prefix must equal `topic`. Topic id regex `^[a-z-]{1,30}$`. Write `topics.json` with all 13 Rule Cards now (original wording, constraints above).
- [ ] **Step 4: Run the test** — PASS. Run `npm run typecheck` — clean.
- [ ] **Step 5: Commit** `feat(grammar): bank schema, loader and auto-grading`.

### Task 2: `grammar_progress` table and FSRS review

**Files:**
- Create: `supabase/migrations/20261128000001_grammar_progress.sql`
- Create: `server/src/grammar/grammarReview.ts`
- Test: `server/test/grammar/grammarReview.test.ts` (DB, skipIf)

**Interfaces:**
- Consumes: `scheduleWordReview`, `currentSchedulerVersion`, `StoredWordCard` from `server/src/progress/fsrs.ts`.
- Produces:
  - Table `public.grammar_progress (learner_id uuid references learners on delete cascade, item_id text, topic text not null, state text check in ('learning','mastered'), due_on date not null, <same FSRS columns and checks as word_progress in 20261117000001_fsrs_word_path.sql>, last_rating, scheduler_version, last_reviewed_at timestamptz, last_reviewed_on date, created_at timestamptz default now(), primary key (learner_id, item_id))`, index `(learner_id, due_on)`, RLS policy via `public.is_my_learner(learner_id)`, grants as `progress_review_events`.
  - Same migration replaces `progress_review_events_item_type_check` with `item_type in ('word', 'ayah', 'grammar_item')`.
  - `type GrammarReviewResult = { item_type: 'grammar_item'; key: string; topic: string; rating: 'again'|'hard'|'good'; state: 'learning'|'mastered'; stability: number; difficulty: number; due_on: string; scheduled_days: number; reps: number; lapses: number; last_reviewed_at: string }`
  - `reviewGrammarItem(o: { queryable: Queryable; learnerId: string; itemId: string; topic: string; rating: 'again'|'hard'|'good'; today: string; requestId: string }): Promise<GrammarReviewResult>` — mirrors `reviewWord` in `server/src/progress/wordReview.ts` (advisory lock key `grammar-card:<learner>:<item>`, replay via `progress_review_events`, upsert). No `requireStarted`: the first review creates the card.

- [ ] **Step 1: Write failing DB tests**: `creates a card on first review` (rating `good` → row exists, `reps` 1, `due_on` > today); `again resets to learning and increments lapses on a reviewed card`; `same request_id returns the stored result and reps stay 1`; `RLS: USER_B cannot read USER_A grammar_progress` (query as USER_B returns 0 rows).
- [ ] **Step 2: Run** `npx vitest run test/grammar/grammarReview.test.ts` — FAIL (or skipped without `TEST_DATABASE_URL`; then run against a local Supabase: `supabase start` and export `TEST_DATABASE_URL` as the repo's other DB tests expect — check `server/test/helpers/testDb.ts`).
- [ ] **Step 3: Write the migration and `reviewGrammarItem`.**
- [ ] **Step 4: Run tests** — PASS; `npm test` whole suite still green.
- [ ] **Step 5: Commit** `feat(grammar): grammar_progress table and FSRS review`.

### Task 3: Corpus-generated Quran items

**Files:**
- Create: `server/src/grammar/corpusItems.ts`
- Test: `server/test/grammar/corpusItems.test.ts` (pure, uses segments built by hand or parsed from `server/test/roots/fixtures/mini.corpus.txt` via `parseCorpus`)

**Interfaces:**
- Consumes: `CorpusSegment`, `bwToArabic` (`server/src/roots/corpus.ts`), `parseWordGrammar` (`server/src/roots/grammar.ts`), `GrammarItem` (Task 1).
- Produces:
  - `type CorpusWordRow = { location: string; chapter: number; verse: number; segments: CorpusSegment[] }`
  - `generateCorpusItems(words: CorpusWordRow[]): GrammarItem[]` — deterministic; sorted by location; at most 40 items per topic (first 40 by location).
  - `createCorpusItemSource(db: Db): { get(): Promise<GrammarItem[]> }` — queries `quran_words` (as service) where `chapter = 1 or chapter between 78 and 114`, generates once, caches the resolved promise; on query error returns `[]` and does not cache the failure.

Generation rules (all `multiple_choice` unless noted; `source: {kind:'quran', chapter, verse}`; Arabic word built as in `server/src/roots/routes.ts:238`):
| Topic | Words used | Question |
|---|---|---|
| `word-types` | stem pos N, V, or a particle tag | Noun, verb or particle? |
| `definite-indefinite` | state `definite` or `indefinite` | Definite or indefinite? |
| `gender` | noun with gender | Masculine or feminine? |
| `number` | noun with number | Singular, dual or plural? |
| `cases` | noun with case and visible ending | `choose_ending`: the word with its real ending + the other two case endings swapped onto the stem; also a `multiple_choice` "Which case?" |
| `verb-tenses` | verb with aspect | Past, present or command? |

Only one item per (topic, location). Skip a word whenever the needed feature is null. `explanation` is a generated one-liner (e.g. "It ends in a kasra, so it is majrur (genitive).").

- [ ] **Step 1: Write failing tests**: `generates a cases choose_ending item for a word with a visible kasra` (answer option equals the real form); `skips words without a visible case ending` (stem ending in `o`/sukun or a letter → no `cases` item); `skips words outside chapters 1 and 78–114`; `ids look like q.<topic>.<location>`; `caps each topic at 40`; `is deterministic` (two runs deep-equal); `source returns [] when the query throws`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS; typecheck clean.
- [ ] **Step 5: Commit** `feat(grammar): generate Quran items from corpus features`.

### Task 4: Grammar API routes

**Files:**
- Create: `server/src/grammar/routes.ts`
- Modify: `server/src/app.ts` (register public route beside `publicLessonRoutes` at `server/src/app.ts:129`; accept optional `deps.grammarBank` for tests, default `loadGrammarBank()`), `server/src/progress/routes.ts` (register learner routes beside `reviewRoutes` at `:137`)
- Test: `server/test/grammar/routes.test.ts` (public route: no DB needed with a fake corpus source; learner routes: DB, skipIf)

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  - `type GrammarCatalog = { get(): Promise<{ bank: GrammarBank; byId: Map<string, GrammarItem> }> }` and `createGrammarCatalog(bank: GrammarBank, corpus: { get(): Promise<GrammarItem[]> }): GrammarCatalog` — merges hand + generated items.
  - `GET /v1/grammar` (public, `cache-control: public, max-age=3600`) → `{ version, topics, items }`.
  - `GET /v1/learners/:id/grammar/progress` → `{ topics: Array<{ topic: string; new: number; learning: number; mastered: number }>, items: Array<{ item_id: string; state: 'learning'|'mastered'; due_on: string }> }` — counts use the catalog so `new = total − learning − mastered`.
  - `POST /v1/learners/:id/grammar/items/:itemId/review` body `{ correct_first_try: boolean, used_hint: boolean, request_id: uuid, date?: YYYY-MM-DD }` (strict) → `GrammarReviewResult`. 404 `Unknown grammar item` if not in catalog. Rating from `gradeGrammarAnswer`.

- [ ] **Step 1: Write failing tests**: `GET /v1/grammar returns 13 topics and hand items with an empty corpus source`; `GET /v1/grammar includes generated items`; `review with correct_first_try=false stores rating again`; `review with used_hint=true stores hard`; `rejects a body containing rating` (400); `unknown item → 404`; `USER_B → 404 on USER_A learner`; `progress counts new/learning/mastered per topic`; `same request_id twice → identical body, reps 1`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement and register.**
- [ ] **Step 4: Run** `npm test` — PASS; `npm run lint` and `npm run typecheck` clean.
- [ ] **Step 5: Commit** `feat(grammar): bank, progress and review API`.

### Task 5: Grammar Items in the shared Review queue

**Files:**
- Modify: `server/src/progress/reviewRoutes.ts`
- Test: `server/test/progress/reviewRoutes.test.ts` (extend)

**Interfaces:**
- Consumes: `GrammarCatalog` (Task 4), added to `ReviewRouteDeps` as `grammar: GrammarCatalog`.
- Produces: `GET /reviews/due` rows gain `item_type: 'grammar_item'`, `key: item_id`, `lemma: null`, `example: null`, `topic: string`. Union branch `select item_id as lemma, null as example, due_on, 'grammar_progress' as source, ... from grammar_progress where learner_id = $1 and due_on <= $2::date and item_id = any($4::text[])` where `$4` is the catalog's current id list. Ordering and cap unchanged (`order by due_on asc, source asc, lemma asc`, `dueQueueCap`).

- [ ] **Step 1: Write failing tests**: `includes due grammar items with item_type grammar_item and topic`; `grammar items share the cap` (insert more due rows than the cap across both types; total length equals the cap); `skips grammar cards whose item is no longer in the bank`; existing word/vocab test still passes unchanged.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test` — PASS.
- [ ] **Step 5: Commit** `feat(review): include Grammar Items in the due queue`.

Note for milestone 2: once drills write `grammar_progress` rows, this queue returns `grammar_item` rows. The mobile Review screen must ignore `item_type === 'grammar_item'` until milestone 3 renders them.

### Task 6: Beginner content (7 topics)

**Files:**
- Create/complete: `server/content/grammar/items/{word-types,definite-indefinite,gender,number,cases,prepositions,nominal-sentence}.json`
- Test: `server/test/grammar/bankContent.test.ts`

- [ ] **Step 1: Write failing test** `bankContent.test.ts`: for every Beginner topic, 12–15 hand-authored items; each topic uses at least 3 of the 5 item types; at least 3 items per topic are Quran-sourced; `nominal-sentence` items are hand-authored (no `q.` ids in file).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Author the items.** Original sentences, fully voweled Arabic, English prompts. Quran items quote the exact word(s) from the cited ayah; check each quoted word against `GET /v1/roots/...` data or the Quran reader before committing. `explanation` is one short line.
- [ ] **Step 4: Run** `npm test` — PASS.
- [ ] **Step 5: Commit** `content(grammar): beginner topics`.

### Task 7: Intermediate content (6 topics)

Same as Task 6 for `verbal-sentence`, `idafa`, `naat`, `verb-tenses`, `inna-sisters`, `kana-sisters`; extend `bankContent.test.ts` to cover Intermediate. Commit `content(grammar): intermediate topics`.

---

## Self-review notes

- The summary of the design said "12 topics" but listed 13 names; this plan follows the 13 names.
- Mood was listed as a corpus-generated feature, but no settled topic covers mood (Advanced was deferred), so no mood items are generated.
- Corpus items are generated at runtime from `quran_words` rather than committed as JSON, because the repo never commits the GPL corpus file (`server/scripts/import-roots.ts`) and keeps corpus data in the database only.
