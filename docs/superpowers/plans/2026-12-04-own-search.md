# Own Quran Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `GET /v1/search` answers from our own Postgres full-text and Arabic search over the Content Sync copy, and the unauthenticated api.quran.com fallback is gone.

**Architecture:** A search index lives next to the synced copy in the closed `qf` schema: one row per verse with normalised Arabic (from the word `text_imlaei` and from `text_uthmani`) and one row per verse per synced translation with a `tsvector`. A single SQL function, `qf.search_normalize_ar(text)`, normalises both the index and the query, so the two can never drift. The index is rebuilt for the changed resources after every successful sync, through the sync scheduler's `onSynced` hook. Results return the stored `text_uthmani` and translation text unchanged; normalised text never leaves the database. The response keeps the shape the mobile Search screen already parses, so no client change is needed.

**Tech Stack:** Node 22, TypeScript, Fastify 5, `pg`, zod 4, vitest 5, Postgres full-text search (`english` and `simple` configs) and `pg_trgm`, Supabase migrations.

**Spec:** `docs/research/2026-12-04-self-hosting-qf-content.md` (approved recommendation 2: "Self-host search in Postgres and drop the api.quran.com fallback").

**Depends on:** `docs/superpowers/plans/2026-12-04-qf-content-sync.md`, which must be merged first. This plan uses only what that plan lists under "Interfaces for the search plan": the views `qf.verses`, `qf.words`, `qf.translations`, the table `qf.resources`, `ContentSyncScheduler.onSynced` with `SyncResult.changed`, and `ContentFreshness` / `freshness()`.

## Global Constraints

- Quran text is displayed verbatim, never sliced or normalised. Normalisation exists only inside the search index and the query. Responses carry `text_uthmani` and translation `text` copied from `qf.verses` / `qf.translations`. No write ever touches `qf.records`.
- No secrets in the repo.
- QF terms: the index is a "Derived Material" ("excerpts, compilations, indexes, embeddings") and follows the same rules as the copy: it stays in the closed `qf` schema, is rebuilt from each sync (so it is never older than the copy), and is never exported or published. AI never rewrites Quran text; no embeddings in this plan.
- Check the licence of anything bundled: `pg_trgm` ships with Postgres (PostgreSQL licence); nothing else is added. No `@quranjs/api` search calls remain; the package stays because `server/src/content/audioUrls.ts` imports it.
- Do not use the Quranic Arabic Corpus (GPLv3) for roots, lemmas or stemming.
- The Search tab stays hidden (`mobile/src/features/mvp.ts` lists `'search'`). Turning it on is a separate plan.
- Server tests: `cd server && npm test`; DB suites use `describe.skipIf(!TEST_DATABASE_URL)` and `createTestDb()`. SQL tests: `supabase/run-tests.sh`.

## Review Focus

- `qf.search_normalize_ar` must be `immutable` and give the same output for the Uthmani, Imlaei and typed spellings listed in Task 1; a mark it misses makes whole words unfindable.
- No path returns normalised text to the client; the hit's `arabic` must be byte-identical to `qf.verses.text_uthmani`.
- The refresh must run in one transaction per call, so a search during a rebuild sees the old or the new index, never an empty one.
- SQL built from user input: the query is always a bind parameter; `like` patterns escape `%`, `_` and `\`.
- Nothing calls `api.quran.com` or QF search any more.

## API contract (unchanged request, compatible response)

`GET /v1/search?q=<1–200 chars>&translation_id=<int>&page=<1–1000, default 1>` (strict: other params are 400).

```jsonc
// 200
{
  "pagination": { "currentPage": 1, "nextPage": 2, "perPage": 30, "totalPages": 4, "totalRecords": 97 },
  "result": {
    "navigation": [],
    "verses": [
      {
        "resultType": "verse",
        "key": "2:255",
        "arabic": "<qf.verses.text_uthmani, verbatim>",
        "name": "<qf.translations.text for translation_id, verbatim (may contain <sup> footnote tags, as today)>",
        "matchedIn": "arabic" // or "translation"; new, optional for the client
      }
    ]
  }
}
// 400 { error: { code: 'bad_request' ... } }               — validation, as today
// 422 { error: { code: 'translation_not_available', message } } — translation_id is not a synced, available translation
// 503 { error: { code: 'search_not_ready', message } }        — freshness is 'empty' or 'expired'
```
In `outage` state the search still answers and adds `x-content-stale: 1`. `cache-control: public, max-age=<CONTENT_CACHE_TTL_SECONDS>` as today. This matches `QuranSearchResponse` / `QuranSearchHit` in `mobile/src/api/types.ts`; `matchedIn` is ignored by the current client.

Matching rules: if `q` contains a character in U+0600–U+06FF, U+0750–U+077F or U+08A0–U+08FF it is an Arabic query, otherwise a translation query.
- Arabic: normalise `q`; hits are verses whose normalised Imlaei or Uthmani text contains it as a substring; rank whole-word phrase hits before substring hits, then Quran order. If there are no phrase hits, fall back to verses containing every normalised token (`tsquery` of tokens with `:*` prefix, `simple` config).
- Translation: `websearch_to_tsquery(<config>, q)` against `tsv` for `translation_id`, `english` config for English translations and `simple` otherwise (no Hausa stemmer exists); rank exact phrase (case-insensitive substring of the tag-stripped text) first, then `ts_rank_cd`, then Quran order.

## Decisions (made here; reasons inline)

1. **Normalise in SQL only.** One `immutable` function used for both index and query; a TypeScript twin would drift.
2. **Index Imlaei and Uthmani.** People type modern spelling (الصلاة), Uthmani writes ٱلصَّلَوٰةَ; indexing the word-level `text_imlaei` (joined with spaces, index only) catches typed spelling, and the Uthmani column catches people who paste Quran text.
3. **No stemming for Arabic.** Snowball `arabic` stems aggressively and wrongly on Quranic forms; prefix tokens are the predictable default.
4. **Rebuild per changed resource after sync**, not generated columns: the index joins words to verses across rows, which generated columns cannot do.
5. **Keep the response shape.** The hidden Search screen already renders it; changing it would force a client change this plan avoids.

## File structure

| File | Responsibility |
|---|---|
| Create `supabase/migrations/20261204000201_qf_search.sql` | `pg_trgm`, normaliser, index tables, refresh function |
| Create `supabase/tests/database/21_qf_search_normalize.test.sql` | normaliser cases, stored text untouched |
| Create `server/src/search/indexRefresh.ts` | `refreshSearchIndex()`, the `onSynced` hook |
| Create `server/src/search/localSearch.ts` | Arabic and translation queries, paging |
| Create `server/src/search/contract.ts` | zod response schema and types |
| Modify `server/src/search/routes.ts`, `server/src/search/index.ts`, `server/src/index.ts`, `server/src/config.ts` | new deps, errors, freshness; fallback and QF search removed |
| Modify `server/src/cache/contentCache.ts` | `clear()` if it does not exist |
| Test `server/test/search/*.test.ts`, `server/test/live/search.live.test.ts` | |

---

### Task 1: Normaliser and index tables

**Files:**
- Create: `supabase/migrations/20261204000201_qf_search.sql` (next free timestamp after the content-sync migration)
- Create: `supabase/tests/database/21_qf_search_normalize.test.sql`

**Interfaces:**
```sql
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;
create function qf.search_normalize_ar(t text) returns text
  language sql immutable strict parallel safe set search_path = '' as $$ ... $$;
-- 1. delete: U+0610–U+061A, U+064B–U+065F, U+0670 (dagger alef), U+06D6–U+06ED (Quranic annotation marks,
--    small high/low letters, end-of-ayah, rub el hizb, sajdah), U+08D3–U+08FF, U+0640 (tatweel), Arabic-Indic digits U+0660–U+0669 and U+06F0–U+06F9
-- 2. map: أ إ آ ٱ (U+0623 U+0625 U+0622 U+0671) → ا ; ى U+0649 → ي ; ی U+06CC → ي ; ک U+06A9 → ك ;
--    ة → ه ; ؤ → و ; ئ → ي ; standalone ء U+0621 deleted
-- 3. collapse runs of whitespace to one space; trim
create table qf.search_verses (
  verse_key text primary key, verse_id int not null, chapter_id int not null, verse_number int not null,
  imlaei_norm text not null, uthmani_norm text not null, tokens tsvector not null);
create table qf.search_translations (
  resource_id int not null, verse_key text not null, verse_id int not null,
  plain text not null,            -- tag-stripped, lower-cased; index only
  tsv tsvector not null, primary key (resource_id, verse_key));
-- gin (imlaei_norm extensions.gin_trgm_ops), gin (uthmani_norm extensions.gin_trgm_ops), gin (tokens), gin (tsv)
create function qf.refresh_search(p_quran boolean, p_translation_ids int[]) returns void language plpgsql ...
-- p_quran: delete + insert all search_verses from qf.verses / qf.words (char_type_name = 'word', ordered by position)
-- p_translation_ids: delete + insert those resources from qf.translations; plain = lower(strip '<sup…</sup>' then '<[^>]+>')
-- config: 'english' when qf.resources for the translation has language english (data->>'language_name'), else 'simple'
revoke all on all tables in schema qf from public, anon, authenticated;
revoke all on function qf.search_normalize_ar(text), qf.refresh_search(boolean, int[]) from public;
```

- [ ] **Step 1: Write the failing SQL test**: `search_normalize_ar('ٱلرَّحْمَٰنِ') = search_normalize_ar('الرحمن')`; Imlaei `الصَّلَاةَ` = typed `الصلاة` (Uthmani `ٱلصَّلَوٰةَ` is found through the Imlaei column, not by folding و into ا); `إِيَّاكَ` = `اياك`; tatweel and U+06DF/U+06E1/U+06E5 vanish; `ى`/`ی` = `ي`; whitespace collapses; and after `qf.refresh_search(true, '{20}')` on inserted fixture rows, `qf.records.data::text` is unchanged (compare a stored copy taken before). Also: `anon` cannot execute `qf.search_normalize_ar`.
- [ ] **Step 2: Run** `SHIM=1 ./supabase/run-tests.sh <scratch db url>` — fails.
- [ ] **Step 3: Implement** the migration with `translate()` and `regexp_replace(..., 'g')`.
- [ ] **Step 4: Run** the same command and `cd server && npm test` — pass.
- [ ] **Step 5: Commit** `git commit -m "Add search-only Arabic normalisation and the verse search index"`

### Task 2: Rebuild the index after every sync

**Files:**
- Create: `server/src/search/indexRefresh.ts`
- Modify: `server/src/index.ts` (register the hook on the content-sync scheduler)
- Test: `server/test/search/indexRefresh.test.ts` (Postgres)

**Interfaces:**
```ts
/** Rebuilds what `changed` touched: quran_core → verses; translations:<id> → that translation. One transaction. */
export async function refreshSearchIndex(db: Db, changed: SyncResult['changed']): Promise<{ verses: boolean; translations: number[] }>
export function searchIndexHook(db: Db, onRefreshed?: () => void): SyncedHook // onRefreshed clears the search response cache
```
On startup, when `qf.search_verses` is empty but `qf.verses` is not (first deploy after the sync plan), run a full refresh once.

- [ ] **Step 1: Write failing tests**: `quran_core change rebuilds verse rows`; `translations:115 change rebuilds only 115`; `mushafs or tafsirs changes do nothing`; `a failing refresh leaves the previous index intact`; `the hook calls onRefreshed after success`.
- [ ] **Step 2: Run** `cd server && npx vitest run test/search/indexRefresh.test.ts` — fails.
- [ ] **Step 3: Implement** the refresh, the hook and the startup backfill.
- [ ] **Step 4: Run** the same command — passes.
- [ ] **Step 5: Commit** `git commit -m "Rebuild the search index after each Content Sync run"`

### Task 3: The search query

**Files:**
- Create: `server/src/search/localSearch.ts`
- Test: `server/test/search/localSearch.test.ts` (Postgres; fixture verses 1:1–1:7 and 2:255 with words and translations 20 and 115, hand-entered in the test)

**Interfaces:**
```ts
export const SEARCH_PAGE_SIZE = 30;
export interface SearchQuery { q: string; translationId: number; page: number }
export interface SearchHitRow { verseKey: string; arabic: string; translation: string; matchedIn: 'arabic' | 'translation' }
export type LocalSearchResult =
  | { ok: true; hits: SearchHitRow[]; total: number }
  | { ok: false; reason: 'translation_not_available' };
export function isArabicQuery(q: string): boolean
export async function searchLocal(db: Db, query: SearchQuery): Promise<LocalSearchResult>
```
Arabic and translation rules as in "API contract" above. `arabic` comes from `qf.verses.text_uthmani` and `translation` from `qf.translations.text` for `translationId` (empty string if that verse has none), selected in the same query. `like` patterns escape `\`, `%`, `_`.

- [ ] **Step 1: Write failing tests**: `typed الرحمن finds 1:1 and 1:3`; `pasted Uthmani ٱلْحَمْدُ لِلَّهِ finds 1:2`; `phrase hits rank before token hits`; `prefix token الحم finds 1:2`; `English "mercy" finds 1:1 in translation 20 and returns the stored text verbatim`; `Hausa query searches translation 115 with the simple config`; `unsynced translation_id returns translation_not_available`; `page 2 skips 30 hits and total counts all`; `% and _ in the query match literally`; `arabic field equals qf.verses.text_uthmani byte for byte`.
- [ ] **Step 2: Run** `cd server && npx vitest run test/search/localSearch.test.ts` — fails.
- [ ] **Step 3: Implement** `localSearch.ts` (one SQL statement per mode, with `count(*) over ()` for `total`).
- [ ] **Step 4: Run** the same command — passes.
- [ ] **Step 5: Commit** `git commit -m "Search verses and translations in Postgres"`

### Task 4: Contract, routes, and the end of the api.quran.com fallback

**Files:**
- Create: `server/src/search/contract.ts`
- Modify: `server/src/search/routes.ts`, `server/src/search/index.ts`, `server/src/index.ts`, `server/src/config.ts` (remove `QF_SEARCH_BASE_URL`), `server/src/cache/contentCache.ts` (`clear()` if missing), `server/.env.example` (drop `QF_SEARCH_BASE_URL` if listed)
- Test: `server/test/search/routes.test.ts`, `server/test/search/contract.test.ts`

**Interfaces:**
```ts
// contract.ts
export const searchResponseSchema: z.ZodType<SearchResponse>
export interface SearchResponse {
  pagination: { currentPage: number; nextPage: number | null; perPage: number; totalPages: number; totalRecords: number };
  result: { navigation: []; verses: Array<{ resultType: 'verse'; key: string; name: string; arabic: string; matchedIn: 'arabic' | 'translation' }> };
}
export function toSearchResponse(r: Extract<LocalSearchResult, { ok: true }>, page: number): SearchResponse
// routes.ts
export interface SearchRouteDeps {
  search: (query: SearchQuery) => Promise<LocalSearchResult>;
  freshness: () => Promise<ContentFreshness>;
  cache: ContentCache;
}
// index.ts
export function createSearchDeps(db: Db | null, freshness: (() => Promise<ContentFreshness>) | null, config: Config): SearchRouteDeps | null
```
Delete from `server/src/search/index.ts`: `QURAN_COM_SEARCH_URL`, `fallbackPublicSearch`, `isMissingSearchScope`, `scopeUnavailable`, the `createServerClient` / `SearchMode` imports and the `ServerClient` type in `routes.ts`. `createSearchDeps` returns null without a database. Route order: validate → freshness (`empty`/`expired` → 503 `search_not_ready`; `outage` → continue with `x-content-stale: 1`) → cache → `search` → `translation_not_available` → 422, else `toSearchResponse`. Errors from `search` → 502 `search_failed` (the old `upstream_error` code no longer fits).

- [ ] **Step 1: Write failing tests**: keep `validates, normalizes, and caches exact-search requests` and `rejects blank, oversized, malformed, or unexpected query parameters` with the new deps; add `empty or expired copy returns 503 search_not_ready`; `outage answers with x-content-stale`; `unsynced translation returns 422`; `response validates against searchResponseSchema`; `createSearchDeps never calls fetch` (pass a fetch spy through config wiring and assert zero calls after a search); contract: `nextPage is null on the last page`, `totalPages is ceil(total / 30)`.
- [ ] **Step 2: Run** `cd server && npx vitest run test/search` — fails.
- [ ] **Step 3: Implement** the contract, the new deps and route, and delete the fallback.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint`, then `git grep -n "api.quran.com\|QF_SEARCH_BASE_URL\|search.v1" -- server/src server/test` — tests pass and the grep finds nothing.
- [ ] **Step 5: Commit** `git commit -m "Answer /v1/search from our own index and remove the api.quran.com fallback"`

### Task 5: Search quality check against a real sync, and hand-off

**Files:**
- Create: `server/test/live/search.live.test.ts` (runs only with `QF_LIVE=1` and a `TEST_DATABASE_URL`; syncs `quran_core:1;translations:20;translations:115` into a scratch DB, refreshes, then queries)
- Modify: `~/.claude/skills/jariya/handoff.md`

Queries and the verse each must return in its top 3 (expected keys are facts, not stored text): `الرحمن الرحيم` → 1:3; `اياك نعبد` → 1:5; `الله لا اله الا هو الحي القيوم` → 2:255; `قل هو الله احد` → 112:1; pasted `ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ` → 2:255 or 3:2; `throne` (20) → 2:255 in the hits; `patience` (20) → at least 10 hits; a Hausa word from 1:2 in translation 115 → 1:2.

- [ ] **Step 1: Write** the live test with these cases.
- [ ] **Step 2: Run** `QF_LIVE=1 TEST_DATABASE_URL=… npm run test:live -- search` — record any miss; fix the normaliser (Task 1 test first) only for misses caused by a mark or letter variant.
- [ ] **Step 3: Run** `npm test && npm run typecheck && npm run lint` — pass.
- [ ] **Step 4: Commit** `git commit -m "Add live search quality checks"`
- [ ] **Step 5: Update** the Jariya handoff note: search is self-hosted; the Search tab is still hidden, and the separate plan to show it should check the hit layout with `matchedIn`.

---

## Self-review

- Spec coverage: Postgres full-text and Arabic search over the synced copy (Tasks 1–3), api.quran.com fallback removed (Task 4, grep step), search-only normalisation with display text untouched (Global Constraints, Task 1 and Task 3 byte-identity tests), API contract (section above, Task 4 schema), client: no change needed, the Search tab stays hidden (Global Constraints).
- Dependency: only the content-sync plan's listed interfaces are used (`qf.verses`, `qf.words`, `qf.translations`, `qf.resources`, `onSynced`, `SyncResult.changed`, `ContentFreshness`).
- Types: `SearchQuery` (Task 3) is the route's parsed query; `LocalSearchResult` feeds `toSearchResponse` (Task 4); `SyncedHook` from the sync plan is what `searchIndexHook` returns (Task 2).

## Open questions (defaults taken)

1. **Which translations are searchable.** [Default: the ones synced (20 and 115). Any other `translation_id` returns 422 `translation_not_available`; the client only offers synced ones once Search is shown.]
2. **Surah-name and verse-key search** (`navigation`). [Default: `navigation` is always `[]`; the client already jumps on "2:255" itself and lists surahs from `/chapters`.]
3. **Arabic stemming or root search.** [Default: none. Normalised substring and prefix tokens only; the Quranic Arabic Corpus is GPLv3 and the existing `roots` feature is separate.]
4. **Search when the copy is expired or empty.** [Default: 503 `search_not_ready`, no live fallback; QF search would need the search scope again, which the audit moves away from.]
5. **Should `name` strip footnote tags?** [Default: no, kept verbatim as today; the client's `translationForDisplay` already handles it.]
6. **Hamza and ة folding** may over-match (e.g. ة → ه). [Default: fold; recall matters more for a study app, and results always show the exact text.]
