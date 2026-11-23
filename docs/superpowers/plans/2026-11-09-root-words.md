# Root Words Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show each Quran word's root in the word sheet, add a root page listing every occurrence, and add a "Root of the day" card on Today.

**Architecture:**
- The server imports the Quranic Arabic Corpus morphology and QF English word glosses into two Postgres tables.
- It serves three public, cached `/v1/roots` routes.
- The Expo app reads them with TanStack Query hooks and adds:
  - a Root section to the existing word sheet;
  - an "ayah words" sheet;
  - a root page;
  - a Today card.

**Tech Stack:** Fastify + pg + zod + vitest (server); Expo SDK 58, expo-router, TanStack Query, FlashList v2, jest-expo + RNTL v14 (mobile); Supabase migrations.

**Spec:** `docs/superpowers/specs/2026-11-09-root-words-design.md`

## Global Constraints

- **Platform:** Expo Go only. No new native modules.
- **Contrast:** 4.5:1 for text, 3:1 for UI. Use only design tokens from `useJariya()`; no new hard-coded colours.
- **States:** no spinners, so loading uses `Shimmer`. Every screen has an `ErrorCard` with retry.
- **Quran text:** it never animates, blurs or glows. The root-word highlight is a static background tint.
- **Copy:** user-facing copy lives in `mobile/src/copy.ts` and never says "daily portion".
- **Database:** never run `supabase db reset`; apply migrations with `supabase migration up`. Never stage `supabase/config.toml`.
- **Corpus file:** never modified, committed or bundled into the app. The credit "Root and grammar data: Quranic Arabic Corpus (corpus.quran.com), © Kais Dukes, GNU GPL", with a link, appears in About & credits.
- **Commits:** `git -c user.name=terrospark -c user.email=123837678+terrospark@users.noreply.github.com commit`, with messages ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Mobile tests:** route tests live in `mobile/__tests__/app/`. Use `src/test-utils/waitFor.ts`. Run jest with `--forceExit`.
- **Server DB tests:** they need `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres` and skip without it, following `test/helpers/testDb.ts`.

## Review Focus

1. **Corpus vs QF word numbering drift.** If the corpus and QF disagree on word positions, the import must fail loudly (the >0.5% guard) and never store glosses on the wrong words. Task 2 tests this with a shifted fixture.
2. **Arabic letters in URLs.** `/v1/roots/%D8%AD%D9%85%D8%AF` and the app's `router.push('/root/' + encodeURIComponent(letters))` must round-trip. Tasks 3 and 6 test it.
3. **Huge roots.** قول appears over 1,700 times. The root page must not fetch every ayah up front; only visible rows load verses. Task 6 asserts that `useVerse` runs only for rendered rows.
4. **Data not imported yet.** With empty tables the routes return 503 `roots_unavailable`, and the app hides the Root section and the Today card rather than showing errors. Tasks 3, 4 and 7 cover this.
5. **Words with no root**, such as particles and some names. The sheet shows the no-root copy, and the ayah-words list shows "—". Tasks 4 and 5 cover this.

---

### Task 1: Corpus parsing (pure)

**Files:**
- Create: `server/src/roots/corpus.ts`
- Test: `server/test/roots/corpus.test.ts`

**Interfaces:**
- Produces:
  - `bwToArabic(bw: string): string`
  - `type CorpusWord = { location: string /* 'c:v:p' */; chapter: number; verse: number; position: number; rootBw: string | null; lemma: string | null; pos: string; formLabel: string }`
  - `parseCorpus(text: string): CorpusWord[]`, in Quran order, one entry per word.

- [ ] **Step 1: Write failing tests.**
  - `it('converts Buckwalter letters')` covers every symbol listed in spec §3.2: `'`→ء, `>`→أ, `<`→إ, `&`→ؤ, `}`→ئ, `|`→آ, `{`→ٱ, `` ` ``→ٰ, `*`→ذ, `$`→ش, `v`→ث, `H`→ح, `x`→خ, `S`→ص, `D`→ض, `T`→ط, `Z`→ظ, `E`→ع, `g`→غ, `p`→ة, `Y`→ى, plus the plain letters. It also checks `bwToArabic('Hmd') === 'حمد'`, `bwToArabic('ktb') === 'كتب'` and `bwToArabic('>mn') === 'أمن'`.
  - `it('groups segments into words and takes root from the stem')` uses lines `(1:2:1:1)\tAlo\tDET\tPREFIX|Al+` and `(1:2:1:2)\tHamodu\tN\tSTEM|POS:N|LEM:Hamod|ROOT:Hmd|M|NOM`. It expects one word `{ location: '1:2:1', rootBw: 'Hmd', lemma: 'Hamod', pos: 'N', formLabel: 'noun' }`.
  - `it('word without root')` uses a particle line (`(1:1:1:1)\tbi\tP\tPREFIX|bi+` alone). It expects `rootBw: null` and `formLabel: 'word'`.
  - `it('verb form label')` uses features `STEM|POS:V|PERF|(II)|LEM:...|ROOT:...` and expects `'verb (form II)'`. A form-I verb with no `(N)` gives `'verb'`.
  - `it('participles, adjectives, proper nouns, verbal nouns')` expects `ACT_PCPL`→'active participle', `PASS_PCPL`→'passive participle', ADJ→'adjective', PN→'proper noun' and VN→'verbal noun'.
  - `it('skips # comment and header lines')`.
- [ ] **Step 2: Run** `cd server && npx vitest run test/roots/corpus.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement.** Participle and verbal-noun markers appear in the features field (`ACT_PCPL`, `PASS_PCPL`, `VN`) and take precedence over POS. Verb forms appear as `(II)`…`(X)`.
- [ ] **Step 4: Run** it. Expected: PASS. Run `npm run typecheck && npm run lint`.
- [ ] **Step 5: Commit** with `feat(server): parse Quranic Arabic Corpus morphology`.

### Task 2: Schema and import

**Files:**
- Create:
  - `supabase/migrations/20261110000001_word_roots.sql`
  - `server/src/roots/importRoots.ts`
  - `server/scripts/import-roots.ts`
  - `server/test/roots/import.test.ts`
  - `server/test/roots/fixtures/mini.corpus.txt`, covering 3 ayat of Al-Fatiha. Hand-written in corpus format, using only the lines needed.
- Modify: `.gitignore`. Add `*.corpus.txt` and `quranic-corpus-morphology*`, then `!server/test/roots/fixtures/*.corpus.txt`.

**Interfaces:**
- Consumes: `parseCorpus`, `bwToArabic` (Task 1); `QfContentClient`-like `{ get(path, query): Promise<unknown> }`; `Db.asService`.
- Produces:
  - tables `quran_roots(root text pk, root_bw text not null, occurrences int not null, forms int not null)`;
  - `quran_words(location text pk, chapter int, verse int, position int, root text null references quran_roots, lemma text null, pos text not null, form_label text not null, gloss text null)`, with index `(root, chapter, verse, position)`;
  - RLS enabled on both tables, with no policies;
  - `importRoots(opts: { db: Db; corpusText: string; qf: { get(path: string, query?: Record<string,string>): Promise<unknown> }; chapters?: number[] }): Promise<{ words: number; roots: number; unmatched: number }>`.

- [ ] **Step 1: Write failing tests**, skipped without `TEST_DATABASE_URL`, using `createTestDb()`.
  - **The fake QF.** It returns `{ verses: [{ verse_key, words: [{ position, char_type_name: 'word' | 'end', translation: { text } }] }] }` for `/verses/by_chapter/1`.
  - **The QF query.** The import calls `/verses/by_chapter/:n` with `{ words: 'true', word_fields: 'location', per_page: '300', page: 'n' }` and pages until there is no `pagination.next_page`.
  - `it('imports words, roots, glosses and counts')`:
    - `quran_words` rows equal the fixture word count;
    - root `حمد` has `occurrences` equal to its fixture count;
    - `forms` equals the distinct lemma count;
    - `gloss` comes from the fake QF.
  - `it('is safe to re-run')`: running twice gives the same row counts.
  - `it('fails when more than 0.5% of words have no QF match')`: the fake QF positions are shifted by one. Expect a rejection whose message contains `numbering`, and no rows written, because everything runs in one transaction.
  - `it('skips QF end markers')`.
- [ ] **Step 2: Run** `TEST_DATABASE_URL=… npx vitest run test/roots/import.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The migration and `importRoots` do all writes in one `db.asService` transaction: upsert words, then recompute the counts in `quran_roots`.
  - The `chapters` option defaults to 1–114 and lets tests limit the work.
  - The script `server/scripts/import-roots.ts <file>` builds `QfContentClient` the way `src/index.ts` does, reads the file, runs the import and prints the summary.
- [ ] **Step 4: Run** the tests, then `npm run typecheck && npm run lint`. Apply the migration locally with `npx supabase migration up` from the repo root. Expected: PASS and the migration applied.
- [ ] **Step 5: Commit** with `feat(server): import word roots and glosses`.

### Task 3: Root routes

**Files:**
- Create: `server/src/roots/routes.ts`, `server/test/roots/routes.test.ts`
- Modify: `server/src/app.ts`. Register under prefix `/v1/roots` when a db is available (`deps.userData?.db` or a new `deps.roots?: { db: Db }`; pick whichever matches how app.ts builds deps), otherwise reply 503 `roots_unavailable`.

**Interfaces:**
- Consumes: the tables from Task 2.
- Produces the JSON shapes, which mobile Task 4 parses:
  - `WordRoot = { location: string; root: { letters: string; occurrences: number; forms: number; meaning: string[] } | null; lemma: string | null; formLabel: string; gloss: string | null }`
  - `RootDetail = { letters: string; occurrences: number; meaning: string[]; forms: { lemma: string | null; formLabel: string; gloss: string | null; count: number; occurrences: { location: string; verseKey: string }[] }[] }`
  - `RootOfTheDay = { letters: string; meaning: string[]; words: { location: string; gloss: string | null }[] }`
  - routes: `GET /v1/roots/word/:location`, `GET /v1/roots/of-the-day?chapter&date` (registered before `/:letters`), and `GET /v1/roots/:letters`.

- [ ] **Step 1: Write failing tests** (DB-backed, seeded by `importRoots` with the Task 2 fixture and fake QF).
  - `it('word route returns root, meaning, form and gloss')`. `meaning` has at most 4 entries, most frequent first, lower-cased, with brackets removed, so `"(be) to Allah"` becomes `"to allah"`.
  - `it('word with no root returns root null')`.
  - `it('unknown location and root return 404 not_found')`.
  - `it('root route groups forms by count with occurrences in Quran order')`. Request it with the URI-encoded letters: `encodeURIComponent('حمد')`.
  - `it('of-the-day is deterministic for date+chapter and has 3 words')`. Call it twice with the same params and get an equal body. For the fixture, relax the "≥3 occurrences" rule to the threshold constant `MIN_ROOT_OCCURRENCES = 3`, exported so the test can seed enough rows.
  - `it('empty tables give 503 roots_unavailable')`.
  - `it('sets cache-control public, max-age=86400')`.
  - `it('rejects malformed location with 400')`. `location` must match `^\d{1,3}:\d{1,3}:\d{1,3}$` and `date` must match `^\d{4}-\d{2}-\d{2}$`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Hash for of-the-day:** a stable string hash (e.g. FNV-1a) of `${date}|${chapter ?? 'all'}`, modulo the ordered list of eligible roots (sorted by `root`).
  - **Words for of-the-day:** the first 3 occurrences in Quran order, preferring that chapter.
- [ ] **Step 4: Run** the full server suite with `TEST_DATABASE_URL`, then typecheck and lint. Expected: green.
- [ ] **Step 5: Commit** with `feat(server): /v1/roots word, root and root-of-the-day routes`.

### Task 4: App data hooks, word sheet Root section, credits

**Files:**
- Create: `mobile/src/api/roots.ts`, `mobile/src/api/__tests__/roots.test.tsx`
- Modify:
  - `mobile/src/features/reader/WordSheet.tsx`;
  - `mobile/src/copy.ts`;
  - `docs/CREDITS.md`, then run `node mobile/scripts/gen-content.mjs`;
  - `mobile/src/features/reader/__tests__/` (word sheet test, new or extended).

**Interfaces:**
- Consumes: the Task 3 shapes and the `api<T>()` helper in `mobile/src/api/client.ts`.
- Produces:
  - `useWordRoot(location: string)`, `useRoot(letters: string)` and `useRootOfTheDay(chapter: number | null, date: string)`, each with `staleTime: Infinity` and keys `['roots','word',loc]`, `['roots','root',letters]` and `['roots','day',chapter,date]`;
  - `isRootsUnavailable(error): boolean`, true for a 503 with code `roots_unavailable`;
  - copy:
    - `copy.rootMeaning(m: string[])`, which gives `Root meaning: ${m.join(' · ')}`;
    - `copy.thisWord(label)`, which gives `This word: ${label}`;
    - `copy.appearsTimes(n, forms)`, which gives `Appears ${n} times in ${forms} forms`, singular-aware;
    - `copy.noRoot`, set to `"This word has no root (it's a particle or a name)"`;
    - `copy.seeAll`, set to `'See all'`;
    - `copy.wordsAndRoots`, set to `'Words and roots'`;
    - `copy.rootOfTheDay`, set to `'Root of the day'`.
  - The root letters display spaced, as `letters.split('').join(' ')`.

- [ ] **Step 1: Write failing tests.**
  - The hooks parse and validate responses the way `parse.ts` does, so a bad shape throws.
  - The word sheet shows `ح م د`, the meaning line, `This word: noun` and `Appears 68 times in 16 forms`.
  - "See all" pushes `/root/${encodeURIComponent('حمد')}`.
  - `root: null` shows `copy.noRoot`.
  - A root error shows an ErrorCard inside the sheet while the word and the Play button remain.
  - A 503 `roots_unavailable` hides the section entirely.
  - The copy test asserts `CREDITS_MD` contains `Quranic Arabic Corpus` and `corpus.quran.com`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** The root letters use the Arabic UI font already used for Arabic in the app; check `WordSheet`/`VerseTile` for the family. They wrap and grow with Dynamic Type.
- [ ] **Step 4: Run** the full jest suite (`--forceExit`), tsc and lint. Expected: green.
- [ ] **Step 5: Commit** with `feat(mobile): word sheet shows the word's root`.

### Task 5: Words and roots for an ayah

**Files:**
- Create: `mobile/app/reader/ayah-words.tsx` (sheet), `mobile/src/features/reader/AyahWordsSheet.tsx`
- Modify:
  - `mobile/src/features/reader/AyahActions.tsx`: add a row labelled `copy.wordsAndRoots` that pushes `/reader/ayah-words?key=${verseKey}`;
  - `mobile/app/_layout.tsx`: register the screen with the same `sheet` options as `reader/word`, inside `Stack.Protected`.
- Test: `mobile/__tests__/app/ayah-words.test.tsx`

**Interfaces:**
- Consumes: `useVerse(verseKey)` (existing) and `useWordRoot` (Task 4). Each row calls `useWordRoot(word.location)`, and the cache is shared with the word sheet.

- [ ] **Step 1: Write failing tests.**
  - `it('lists each word with gloss and root letters')`.
  - `it('shows — for a word with no root')`.
  - `it('tapping a row opens the word sheet')`, which pushes `/reader/word?loc=1:2:1`.
  - `it('ayah actions has Words and roots')`.
  - `it('verse error shows ErrorCard with retry')`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** QF `end` markers aren't listed.
- [ ] **Step 4: Run** jest, tsc and lint. Expected: green.
- [ ] **Step 5: Commit** with `feat(mobile): words and roots for an ayah`.

### Task 6: Root page

**Files:**
- Create: `mobile/app/root/[letters].tsx`, `mobile/src/features/roots/RootScreen.tsx`, `mobile/src/features/roots/RootAyahRow.tsx`
- Modify: `mobile/app/_layout.tsx`. Register `root/[letters]` as a card screen inside `Stack.Protected`, following the existing full-screen pages such as `family/[id]`.
- Test: `mobile/__tests__/app/root.test.tsx`

**Interfaces:**
- Consumes: `useRoot(letters)` (Task 4) and `useVerse(verseKey)` (existing).

- [ ] **Step 1: Write failing tests.**
  - `it('header shows letters, meaning and "N times · F forms"')`.
  - `it('one section per form with lemma, label, gloss and count')`.
  - `it('tapping an ayah row opens the reader at that ayah')`, which pushes `/reader/67?verse=1`.
  - `it('root word highlight has no animated style')`. The highlighted word's style has a static `backgroundColor` and no Reanimated or `Animated` style.
  - `it('loads verses only for rendered rows')`. With a 2,000-occurrence fixture, the `useVerse` mock is called fewer than 100 times on first render. This is Review Focus 3.
  - `it('decodes URI-encoded letters')`, where the route param is `%D8%AD%D9%85%D8%AF`. This is Review Focus 2.
  - `it('error shows ErrorCard with retry; 503 shows a calm "Roots aren't available yet" line')`. Add that line to copy as `copy.rootsUnavailable`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Use a FlashList with flattened items of kinds `header`, `form` and `ayah`, using `getItemType`.
  - Back sits above the title.
  - The ayah row shows a `Shimmer` until its verse loads.
  - Highlight the word whose `location` matches with `withAlpha(j.accent, 0.18)`, or an existing highlight token if `VerseTile` has one.
- [ ] **Step 4: Run** jest, tsc and lint. Expected: green.
- [ ] **Step 5: Commit** with `feat(mobile): root page with every occurrence`.

### Task 7: Root of the day on Today

**Files:**
- Create: `mobile/src/features/roots/RootOfTheDayCard.tsx`
- Modify: `mobile/app/(tabs)/today.tsx`. Place the card below the "Your stream" card and above the memorize summary.
- Test: `mobile/__tests__/app/today.test.tsx` (extend)

**Interfaces:**
- Consumes:
  - `useRootOfTheDay(chapter, date)` (Task 4);
  - the chapter from `useReaderPosition`'s saved Continue path. Parse `/reader/(\d+)` and use `null` if it is absent;
  - the local date `YYYY-MM-DD` from the device clock. Reuse the helper `/done` uses (`localDate`), if exported.

- [ ] **Step 1: Write failing tests.**
  - `it('shows the root of the day with letters, meaning and three words')`.
  - `it('passes the Continue chapter to the request')`.
  - `it('tapping opens the root page')`.
  - `it('hidden when the request fails or roots are unavailable')`.
  - `it('loading shows a Shimmer, not a spinner')`.
- [ ] **Step 2: Run** the tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Use `Glass` with the default `card` kind, like the other Today cards. The card's accessibility label reads the letters with spaces, followed by the meaning.
- [ ] **Step 4: Run** jest, tsc and lint. Expected: green.
- [ ] **Step 5: Commit** with `feat(mobile): root of the day on Today`.

### Task 8: Stage check

- [ ] **Step 1: Run checks.** Expected: all green.
  - In `mobile/`: `npx jest --forceExit`, `npx tsc --noEmit` and `npx expo lint`.
  - Also in `mobile/`: `npx expo export --platform ios` into a scratch directory, then delete it.
  - In `server/`: `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npx vitest run`, `npm run typecheck` and `npm run lint`.
- [ ] **Step 2: Update the README.** Add a "Root words" entry to `mobile/README.md`, written for the user. It explains how to tap a word, open the root page and find Root of the day. It also covers the one-time setup: download from corpus.quran.com, then run `cd server && npx tsx --env-file=.env scripts/import-roots.ts <file>`.
- [ ] **Step 3: Commit** with `docs(mobile): root words notes`.
- [ ] **Step 4: Hand over.** Once the user gives the file path, run the import against local Supabase and report the summary line. Then do the device check: Al-Fatiha words, قول, both themes, and large text.
