# QF Content Sync Implementation Plan

> **2026-12-25:** built in part, see ADR 0032. The copy is stored as compressed blocks (`qf.blocks`)
> instead of `qf.records`, so the views under "Interfaces for the search plan" do not exist. Tafsirs
> are not synced, and page fonts (Task 9) still expire after seven days.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The server keeps a local copy of the Quran Foundation content Jariya reads (Quran text, word data, Mushaf layouts, translations, word-by-word, tafsirs) in Postgres through QF Content Sync, re-synced daily (the terms require at least every 7 days), and serves verses and tafsir from that copy. The live QF API stays as the sync source and as the fallback when the copy is missing or expired.

**Architecture:** A sync engine in `server/src/qf/sync/` speaks the Content Sync protocol (`GET /resources/sync`, `GET /resources/snapshots/{group}/{id}`) and applies snapshots and mutations, in one transaction per run, to a generic store: one `qf.records` row per `(resource_group, resource_id, record_type, record_key)` holding QF's row verbatim as `jsonb`. A scheduler in the server process runs it every 24 h under a Postgres advisory lock. A reader (`server/src/content/local/`) rebuilds the exact Content API v4 verse and tafsir response shapes from the store, so the mobile app does not change. A freshness guard decides per request: fresh copy, serve it; QF unreachable for more than 7 days, serve the old copy flagged stale (the terms allow this); expired for any other reason or empty, proxy live as today. On the device, QCF V2 page fonts stop expiring after 7 days, because the terms let us cache or bundle fonts. A new ADR replaces ADR 0004.

**Tech Stack:** Node 22, TypeScript, Fastify 5, `pg`, zod 4, vitest 5 (`TEST_DATABASE_URL` suites skip without a database), Supabase Postgres migrations, Expo/jest for the one mobile task.

**Spec:** `docs/research/2026-12-04-self-hosting-qf-content.md` (approved recommendations 1 and 4). Protocol facts below are from https://api-docs.quran.foundation/docs/tutorials/content-sync/getting-started/, `.../full-copies-and-recovery/`, `.../content_apis_versioned/resources-sync/`, `.../resources-snapshot/` and https://api-docs.quran.foundation/legal/developer-terms/ (read 2026-12-04).

**Follow-up plan that depends on this one:** `docs/superpowers/plans/2026-12-04-own-search.md` consumes the `qf` schema, the views and `onSynced` hooks listed under "Interfaces for the search plan".

## Global Constraints

- Quran text is displayed verbatim, never sliced or normalised. `qf.records.data` holds QF's row exactly as received; readers copy fields out unchanged. Never trim, re-encode, re-join or "fix" `text_uthmani`, `text_imlaei`, `text_indopak*`, `text_uthmani_tajweed`, mushaf glyph `text`, translation `text` or tafsir `text`.
- No secrets in the repo. QF credentials stay in `QF_CLIENT_ID` / `QF_CLIENT_SECRET` env vars; sync tokens live only in the database. No synced content in the repo either: the terms forbid "a prepackaged database or build-time bundle" and call any "downloadable data file" redistribution. Test fixtures are a handful of hand-written rows (1:1–1:2 at most).
- QF terms: Content Sync "is the only permitted path for obtaining and maintaining an offline copy"; "perform a next sync at least every 7 days when connectivity to Quran Foundation permits"; after a longer outage the app "may continue using its previously synced Content Sync copy"; credit Quran Foundation; "The text of the Quran is not modified in any way"; QF content is never used to train, fine-tune or evaluate AI models, and AI never rewrites Quran text.
- Non-synced QF content keeps the existing rule: cached at most 7 days (`MAX_CONTENT_CACHE_TTL_SECONDS` in `server/src/config.ts`).
- Check the licence of anything bundled. QCF V2 fonts: allowed under QF terms only while Alameen Foundation keeps "an active account in the Developer Console" and credits QF, and only "as an integrated part of the Application" (never as a separate download or API).
- Do not self-host KFGQPC fonts or layouts outside QF's terms, modern tafsirs, or audio. Do not use the Quranic Arabic Corpus (GPLv3).
- Keep the two QF environments apart: tokens, cursors and rows from prelive never mix with production (prelive only holds surahs 1–2).
- Sync protocol rules (verbatim from QF): encode `;` in `resources` as `%3B`; `per_page` "cannot exceed 100"; store only the final page's `next_sync_token`; never store `sync_until_sequence` as the checkpoint; never send the sync token to the snapshot endpoint; apply mutations in ascending `sequence`; `ROW_*` `data` "is always the complete row; replace the stored row, do not merge fields".
- Server tests: `cd server && npm test`; DB suites use `describe.skipIf(!TEST_DATABASE_URL)` and `createTestDb()` from `server/test/helpers/testDb.ts`. SQL tests: `supabase/run-tests.sh`.

## Review Focus

- Mutation application: ordering by `sequence`, `RESOURCE_UPDATE` as a no-op freshness marker, `ROW_DELETE` with `data: null`, and the sync token committed in the same transaction as the rows (a crash mid-run must leave the old token and old rows).
- `410 resync_required` and `422 token_filter_mismatch` recovery: discard the token and bootstrap; never loop forever.
- The local reader's output must equal the live proxy's for the fields the app parses (`mobile/src/api/parse.ts` `parseVerse` / `parseWord`); any field silently missing breaks the reader without an error.
- The freshness guard: stale content is served only when the last failures were QF being unreachable, never when our credentials or code fail.
- The mobile font change must keep the 7-day expiry for cached page verses (`readCachedPageVerses`) while removing it for font files.

## Decisions (made here; reasons inline)

1. **One generic `jsonb` store, not typed tables per record type.** The protocol addresses rows by `(resource_group, resource_id, record_type, record_key)` and always sends complete rows, so a generic table applies every mutation with one code path and never drops a field QF adds later. Typed access comes from views with expression indexes.
2. **Schema `qf`, closed to `anon`/`authenticated`.** `supabase/config.toml` exposes only `public` and `graphql_public` through PostgREST; a separate schema keeps the copy off the public API (anything public would be redistribution). Only the server's service connection reads it.
3. **Serve locally only verse reads and tafsir.** `/chapters`, `/chapters/:id/info`, `/juzs`, `/translations`, reciters and audio routes stay on the live proxy with the existing ≤7-day cache: they are small, already compliant, and `chapter` records lack the translated names the app shows. Audio is not synced (audit: don't rehost audio).
4. **Daily attempt, not weekly.** A 24 h interval means a week of consecutive failures before the 7-day limit is reached.
5. **Mushaf ids** are assumed to match the Content API `mushaf` parameter (1 = QCF V2 Madani, 7 = IndoPak 16-line). Task 1's live probe confirms or corrects this before any reader code is written.

## File structure

| File | Responsibility |
|---|---|
| Modify `server/src/qf/scopes.ts` | add `content.sync.read` to granular scopes |
| Modify `server/src/config.ts` | `QF_SYNC_ENABLED`, `QF_SYNC_RESOURCES`, `QF_SYNC_INTERVAL_HOURS`, `QF_SYNC_BASE_URL` |
| Create `server/test/live/contentSync.live.test.ts` | live probe of record shapes (QF_LIVE=1 only) |
| Create `supabase/migrations/20261204000101_qf_content_sync.sql` | schema `qf`, tables, indexes, views, grants |
| Create `supabase/tests/database/20_qf_content_closed.test.sql` | anon/authenticated cannot read `qf` |
| Create `server/src/qf/sync/syncClient.ts` | HTTP: sync pages, snapshots, error mapping |
| Create `server/src/qf/sync/store.ts` | `ContentStore` interface, `PgContentStore`, `MemoryContentStore` |
| Create `server/src/qf/sync/runSync.ts` | bootstrap / incremental run, recovery, hooks |
| Create `server/src/qf/sync/scheduler.ts` | 24 h timer, advisory lock, `onSynced` hooks |
| Create `server/scripts/qf-sync.ts` | one-off manual run (`npm run qf:sync`) |
| Create `server/src/content/local/localContent.ts` | v4-shaped verses and tafsir from the store |
| Create `server/src/content/freshness.ts` | `contentFreshness()` |
| Modify `server/src/content/routes.ts`, `server/src/content/index.ts`, `server/src/index.ts`, `server/src/app.ts` | local-first routing, `/health/content` |
| Modify `mobile/src/features/reader/qcfFont.ts` | fonts kept, verse cache still 7 days |
| Modify `docs/CREDITS.md`, `mobile/src/features/account/content.ts` (generated) | attribution |
| Create `docs/adr/0007-offline-copy-through-qf-content-sync.md`; modify `docs/adr/0004-...md` | ADR |

---

### Task 1: Sync scope, config and a live probe of record shapes

**Files:**
- Modify: `server/src/qf/scopes.ts`, `server/src/config.ts`, `server/.env.example` (if present; names only, no values)
- Test: `server/test/qf/scopes.test.ts`, `server/test/config.test.ts`
- Create: `server/test/live/contentSync.live.test.ts`

**Interfaces:**
```ts
// scopes.ts — granular adds 'content.sync.read'; legacy stays 'content'
// config.ts (zod, defaults shown)
QF_SYNC_ENABLED: z.stringbool().default(false)
QF_SYNC_BASE_URL: z.url().default('https://apis.quran.foundation/content') // relative next_page_url/snapshot_url are joined to this
QF_SYNC_RESOURCES: z.string().default(DEFAULT_SYNC_RESOURCES)
QF_SYNC_INTERVAL_HOURS: z.coerce.number().int().min(1).max(144).default(24) // max 6 days: a run can never be scheduled past the 7-day limit
export const DEFAULT_SYNC_RESOURCES =
  'quran_core:1;mushafs:1;mushafs:7;translations:20;translations:115;' +
  'word_by_word_translations:<en id>;word_by_word_transliterations:<en id>;' +
  'tafsirs:817;tafsirs:168;tafsirs:169;tafsirs:16;tafsirs:91;tafsirs:14';
export function parseSyncResources(s: string): { group: string; id: number }[] // throws on unknown group
```
Groups accepted by `parseSyncResources`: `quran_core`, `mushafs`, `translations`, `word_by_word_translations`, `word_by_word_transliterations`, `tafsirs`, `recitations`, `chapter_recitations`, `articles`.

The live probe (runs only with `QF_LIVE=1` and real credentials from the environment) bootstraps the default filter against production with `per_page=100`, fetches the `quran_core:1`, `mushafs:1`, `translations:115` and one tafsir snapshot, and asserts the fields the reader relies on: `verse` has `id, chapter_id, verse_number, verse_key, text_uthmani`; `word` has `verse_id, position, location, char_type_name, text_imlaei, text_indopak, text_uthmani_tajweed` and records whether it has `text_uthmani`; `mushaf_word` has `word_id, page_number, line_number, text`; `juz` and `hizb` have `verse_mapping`; tafsir rows have `start_verse_id, end_verse_id, text`. It prints the word-by-word English resource ids and the mushaf ids found. It writes nothing to disk.

- [ ] **Step 1: Write failing tests**: `granular scope includes content.sync.read`; `parseSyncResources splits on ; and rejects unknown groups`; `interval above 144 hours is rejected`; `sync is off by default`.
- [ ] **Step 2: Run** `cd server && npx vitest run test/qf/scopes.test.ts test/config.test.ts` — new tests fail.
- [ ] **Step 3: Implement** the scope, config keys and `parseSyncResources`. Write the live probe.
- [ ] **Step 4: Run** the same command — passes. With credentials, run `npm run test:live -- contentSync`, fill the two `<en id>` placeholders in `DEFAULT_SYNC_RESOURCES` from its output, and if `word` lacks `text_uthmani` or the mushaf ids differ, record the finding in this plan's Open questions and adjust Task 5's field map before starting it. If the token is refused `content.sync.read`, stop: the scope must be enabled in the QF Developer Console first.
- [ ] **Step 5: Commit** `git commit -m "Request the Content Sync scope and configure the sync filter"`

### Task 2: The `qf` schema

**Files:**
- Create: `supabase/migrations/20261204000101_qf_content_sync.sql` (take the next free timestamp after the newest file in `supabase/migrations/`)
- Create: `supabase/tests/database/20_qf_content_closed.test.sql`

**Interfaces:**
```sql
create schema if not exists qf;
create table qf.sync_state (
  filter text primary key,               -- the exact resources string the token belongs to
  sync_token text,                        -- null until the first bootstrap commits
  last_success_at timestamptz,
  last_attempt_at timestamptz,
  last_error_kind text check (last_error_kind in ('unreachable','rejected','failed')),
  last_error text
);
create table qf.resources (
  resource_group text not null, resource_id int not null,
  resource_content_id int, schema_version int,
  name text,                              -- display name from the QF catalog (translations, tafsirs)
  available boolean not null default true,-- false after RESOURCE_DELETE or snapshot_not_found
  synced_at timestamptz not null,
  primary key (resource_group, resource_id)
);
create table qf.records (
  resource_group text not null, resource_id int not null,
  record_type text not null, record_key text not null,
  data jsonb not null,                    -- QF's row exactly as received
  primary key (resource_group, resource_id, record_type, record_key)
);
-- expression indexes: (record_type, (data->>'verse_key')), (record_type, ((data->>'verse_id')::int)),
-- (resource_id, record_type, ((data->>'page_number')::int)) for mushaf_word, ((data->>'word_id')::int) for word-by-word
create view qf.verses  as select (data->>'id')::int id, (data->>'chapter_id')::int chapter_id,
  (data->>'verse_number')::int verse_number, data->>'verse_key' verse_key, data->>'text_uthmani' text_uthmani, data
  from qf.records where resource_group='quran_core' and record_type='verse';
create view qf.words as ...            -- id, verse_id, verse_key, position, location, char_type_name, data
create view qf.translations as ...     -- resource_id, verse_key, text, data (resource_group='translations')
create view qf.mushaf_words as ...     -- mushaf_id, word_id, page_number, line_number, text, data
revoke all on schema qf from public, anon, authenticated;
```
No RLS policies are needed: the schema is not exposed and the roles have no usage on it. `00_rls_enabled.test.sql` only checks `public`.

- [ ] **Step 1: Write the failing SQL test** `20_qf_content_closed.test.sql`: as `anon` and as `authenticated` (`set local role`), `select` from `qf.records` raises `insufficient_privilege`; a `qf.records` insert then select returns `data` byte-identical (`data::text` compared to the inserted literal, including an Arabic string with U+0670 and U+06DF).
- [ ] **Step 2: Run** `SHIM=1 ./supabase/run-tests.sh <scratch db url>` — fails (schema missing).
- [ ] **Step 3: Implement** the migration.
- [ ] **Step 4: Run** the same command, then `cd server && npm test` (DB suites apply every migration) — all pass.
- [ ] **Step 5: Commit** `git commit -m "Add the qf schema for the Content Sync copy"`

### Task 3: Sync HTTP client

**Files:**
- Create: `server/src/qf/sync/syncClient.ts`
- Test: `server/test/qf/syncClient.test.ts`

**Interfaces:**
```ts
export type MutationType = 'RESOURCE_CREATE' | 'RESOURCE_INVALIDATE' | 'RESOURCE_DELETE' | 'RESOURCE_UPDATE'
  | 'ROW_CREATE' | 'ROW_UPDATE' | 'ROW_DELETE';
export interface Mutation {
  sequence: number; type: MutationType;
  resource_group: string; resource_id: number; resource_content_id: number | null;
  record_type: string | null; record_key: string | null;
  data: Record<string, unknown> | null; snapshot_url: string | null;
}
export interface SyncPage { mutations: Mutation[]; hasMore: boolean; nextPageUrl: string | null; nextSyncToken: string | null }
export interface Snapshot {
  resource_group: string; resource_id: number; resource_content_id: number | null;
  schema_version: number; records: Array<Record<string, unknown> & { record_type: string; id: number | string }>;
}
export type SyncErrorCode = 'resync_required' | 'token_filter_mismatch' | 'cursor_filter_mismatch'
  | 'cursor_per_page_mismatch' | 'invalid_resources' | 'invalid_per_page' | 'snapshot_not_found'
  | 'unreachable' | 'rejected';
export class SyncError extends Error { constructor(readonly code: SyncErrorCode, readonly status: number | null) }
export class QfSyncClient {
  constructor(opts: { baseUrl: string; tokens: TokenSource; fetch?: typeof fetch; timeoutMs?: number })
  /** First page: bootstrap=true or sync_token=…; then follow nextPageUrl. */
  firstPage(q: { resources: string; syncToken: string | null }): Promise<SyncPage>
  nextPage(nextPageUrl: string): Promise<SyncPage>
  snapshot(snapshotUrl: string): Promise<Snapshot>
}
```
Rules: `resources` is sent with `;` encoded as `%3B` and `per_page=100`; relative URLs are joined to `baseUrl`; headers are `x-auth-token` and `x-client-id` (reuse `TokenSource` from `server/src/qf/contentClient.ts`, retry once on 401 after `invalidate()`); `snapshot()` never receives a token; 410 → `resync_required`; 422 → the body's `error.code`; 404 on a snapshot → `snapshot_not_found`; network error, timeout, 429, 5xx → `unreachable`; 401/403 after retry → `rejected`. Timeout default 30 s.

- [ ] **Step 1: Write failing tests** with `createFakeFetch`: `bootstrap request encodes ; as %3B and sends bootstrap=true&per_page=100`; `incremental request sends sync_token and no bootstrap`; `relative next_page_url is joined to the base url`; `snapshot request carries auth headers but no sync token`; `410 maps to resync_required`; `422 maps to the error code in the body`; `404 snapshot maps to snapshot_not_found`; `429, 503 and a network error map to unreachable`; `401 twice maps to rejected after one token refresh`.
- [ ] **Step 2: Run** `cd server && npx vitest run test/qf/syncClient.test.ts` — fails.
- [ ] **Step 3: Implement** `syncClient.ts`.
- [ ] **Step 4: Run** the same command — passes.
- [ ] **Step 5: Commit** `git commit -m "Add a Content Sync client with QF's error codes"`

### Task 4: The store

**Files:**
- Create: `server/src/qf/sync/store.ts`
- Test: `server/test/qf/syncStore.test.ts` (Postgres, `describe.skipIf(!TEST_DATABASE_URL)`; the same cases run against `MemoryContentStore` without a DB)

**Interfaces:**
```ts
export interface SyncStateRow { filter: string; syncToken: string | null; lastSuccessAt: Date | null;
  lastAttemptAt: Date | null; lastErrorKind: 'unreachable' | 'rejected' | 'failed' | null; lastError: string | null }
export interface StoreTx {
  replaceResource(s: Snapshot, name: string | null): Promise<void>; // delete all rows of the resource, insert snapshot rows
  deleteResource(group: string, id: number): Promise<void>;          // rows removed, resources.available = false
  markUnavailable(group: string, id: number): Promise<void>;         // snapshot_not_found: keep syncing
  upsertRow(m: Mutation): Promise<void>;                             // full replace, never merge
  deleteRow(m: Mutation): Promise<void>;
  touchResource(group: string, id: number): Promise<void>;           // RESOURCE_UPDATE
  commitToken(filter: string, token: string, at: Date): Promise<void>;
}
export interface ContentStore {
  state(filter: string): Promise<SyncStateRow | null>;
  /** All writes of one run in one transaction; throws roll everything back. */
  transaction<T>(fn: (tx: StoreTx) => Promise<T>): Promise<T>;
  recordFailure(filter: string, kind: 'unreachable' | 'rejected' | 'failed', message: string, at: Date): Promise<void>;
  clearToken(filter: string): Promise<void>;
  /** Session advisory lock so two server instances never sync at once. false = someone else holds it. */
  withLock<T>(fn: () => Promise<T>): Promise<T | false>;
}
export class PgContentStore implements ContentStore { constructor(db: Db) }   // uses db.asService
export class MemoryContentStore implements ContentStore { rows: Map<string, unknown> }
```
`record_key` for snapshot rows is `String(record.id)`; rows are keyed with `record_type` (ids are only unique within a type). Snapshot rows are stored with `data` = the record object exactly as parsed from JSON.

- [ ] **Step 1: Write failing tests**: `replaceResource drops old rows of that resource only`; `upsertRow replaces the whole row (a field missing from the new data is gone)`; `ROW_DELETE with null data deletes by key`; `the same id under two record_types is two rows`; `a throw inside transaction leaves rows and token unchanged`; `stored data round-trips byte-identical (Arabic with U+0670, U+06E1, tajweed markup)`; `withLock returns false while another connection holds the lock` (Pg only).
- [ ] **Step 2: Run** `cd server && npx vitest run test/qf/syncStore.test.ts` — fails.
- [ ] **Step 3: Implement** both stores. Use `pg_try_advisory_lock(hashtext('qf_content_sync'))`.
- [ ] **Step 4: Run** the same command with and without `TEST_DATABASE_URL` — passes.
- [ ] **Step 5: Commit** `git commit -m "Store the Content Sync copy in Postgres, one transaction per run"`

### Task 5: The sync run

**Files:**
- Create: `server/src/qf/sync/runSync.ts`
- Test: `server/test/qf/runSync.test.ts` (fake client, `MemoryContentStore`)

**Interfaces:**
```ts
export interface SyncResult {
  mode: 'bootstrap' | 'incremental';
  /** Resources whose rows changed in this run, e.g. { group: 'translations', id: 115 }. */
  changed: { group: string; id: number }[];
  finishedAt: Date;
}
export type SyncOutcome = { ok: true; result: SyncResult } | { ok: false; kind: 'unreachable' | 'rejected' | 'failed'; error: string } | { ok: false; kind: 'locked' };
export async function runSync(deps: {
  client: Pick<QfSyncClient, 'firstPage' | 'nextPage' | 'snapshot'>;
  store: ContentStore;
  resources: string;                                   // config.QF_SYNC_RESOURCES
  names?: (group: string, id: number) => Promise<string | null>; // catalog display name; default null
  now?: () => Date;
}): Promise<SyncOutcome>
```
Run order: take the lock; read state for the filter; first page with the stored token (or bootstrap); collect every page's mutations; sort by `sequence`; inside one store transaction apply each (`RESOURCE_CREATE`/`RESOURCE_INVALIDATE` → fetch `snapshot_url`, `replaceResource`; `RESOURCE_DELETE` → `deleteResource`; `RESOURCE_UPDATE` → `touchResource`; `ROW_CREATE`/`ROW_UPDATE` → `upsertRow`; `ROW_DELETE` → `deleteRow`; `snapshot_not_found` → `markUnavailable` and continue); `commitToken` with the final page's `next_sync_token` last. On `resync_required` or `token_filter_mismatch`: `clearToken` and start once more as a bootstrap; a second failure ends the run as `failed`. `cursor_*_mismatch`: restart the run once from the first page. `unreachable`/`rejected` end the run and `recordFailure` with that kind; any other throw records `failed`. `names` is used for `translations` and `tafsirs` and comes from the live `/resources/translations` and `/resources/tafsirs` catalog calls (QF content API, refreshed every run). Snapshots are fetched before the transaction opens, so the transaction holds no network wait; mutations are applied after.

- [ ] **Step 1: Write failing tests**: `bootstrap stores rows and the final page's token only`; `incremental applies ROW_UPDATE as a full replace`; `mutations apply in sequence order even when pages arrive out of order`; `RESOURCE_UPDATE changes no rows`; `410 clears the token and bootstraps once`; `a second resync_required fails without looping`; `snapshot_not_found marks the resource unavailable and the run succeeds`; `unreachable mid-run keeps the old token and rows and records kind unreachable`; `locked returns kind locked and touches nothing`; `changed lists every resource with a write`.
- [ ] **Step 2: Run** `cd server && npx vitest run test/qf/runSync.test.ts` — fails.
- [ ] **Step 3: Implement** `runSync.ts`.
- [ ] **Step 4: Run** the same command — passes.
- [ ] **Step 5: Commit** `git commit -m "Run Content Sync: bootstrap, apply mutations, recover from resync_required"`

### Task 6: Scheduler, manual run and wiring

**Files:**
- Create: `server/src/qf/sync/scheduler.ts`, `server/scripts/qf-sync.ts`
- Modify: `server/package.json` (script `"qf:sync": "tsx --env-file-if-exists=.env scripts/qf-sync.ts"`), `server/src/index.ts`
- Test: `server/test/qf/scheduler.test.ts` (vitest fake timers)

**Interfaces:**
```ts
export type SyncedHook = (result: SyncResult) => Promise<void>;
export interface ContentSyncScheduler {
  start(): void; stop(): void;
  /** Hooks run after a successful run, in registration order; a hook failure is logged, never undoes the sync. */
  onSynced(hook: SyncedHook): void;
  runNow(): Promise<SyncOutcome>;
}
export function createSyncScheduler(opts: {
  run: () => Promise<SyncOutcome>; intervalHours: number; log: Pick<FastifyBaseLogger, 'info' | 'warn' | 'error'>;
  now?: () => Date;
}): ContentSyncScheduler
```
Behaviour: on `start()` run once after 60 s, then every `intervalHours`; after a failed run retry after 1 h (min of 1 h and the interval). Log `error` when the last success is older than 5 days, so an operator has two days before the 7-day limit. `index.ts` builds the scheduler only when `QF_SYNC_ENABLED` and `DATABASE_URL` and QF credentials are set, and stops it on shutdown. The script runs `runSync` once and exits non-zero on failure (for an external cron if we ever need one).

- [ ] **Step 1: Write failing tests**: `first run after 60 s then every interval`; `a failure retries after an hour`; `hooks run in order after success and not after failure`; `a throwing hook is logged and the next hook still runs`; `warns at error level when the last success is over 5 days old`; `stop clears the timer`.
- [ ] **Step 2: Run** `cd server && npx vitest run test/qf/scheduler.test.ts` — fails.
- [ ] **Step 3: Implement** the scheduler, the script and the wiring.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint` — pass.
- [ ] **Step 5: Commit** `git commit -m "Re-sync QF content daily in the server, with a manual qf:sync script"`

### Task 7: Read verses and tafsir from the local copy

**Files:**
- Create: `server/src/content/local/localContent.ts`
- Test: `server/test/content/localContent.test.ts` (Postgres; fixture rows for 1:1–1:2 written in the test file)

**Interfaces:**
```ts
export interface VerseListQuery { language: string; translations?: string; mushaf?: 1 | 7; page: number; per_page: number }
export interface LocalContent {
  /** Same JSON as QF v4 /verses/by_page|by_chapter|by_juz with VERSE_QUERY fields, or null if the needed resources are not synced. */
  versesByPage(page: number, q: VerseListQuery): Promise<unknown | null>;
  versesByChapter(chapter: number, q: VerseListQuery): Promise<unknown | null>;
  versesByJuz(juz: number, q: VerseListQuery): Promise<unknown | null>;
  verseByKey(key: string, q: Omit<VerseListQuery, 'page' | 'per_page' | 'mushaf'>): Promise<unknown | null>;
  /** Same JSON as QF /tafsirs/{id}/by_ayah/{key}, so toTafsir() is reused unchanged. */
  tafsirByAyah(resourceId: number, key: string): Promise<unknown | null>;
}
export function createLocalContent(db: Db): LocalContent
```
Field map (every value copied, never rebuilt): verse `id, verse_key, verse_number, text_uthmani` from `qf.verses`; `page_number` = the QCF V2 `mushaf_word.page_number` of the verse's first word; `juz_number` / `hizb_number` from the `juz` / `hizb` record whose `verse_mapping` covers the verse; words ordered by `position`: `position, char_type_name, location, text_imlaei, text_indopak, text_uthmani_tajweed` from `word`, `text_uthmani` from `word` (or the source Task 1 recorded), `code_v2` = mushaf 1 `mushaf_word.text`, `v2_page` = mushaf 1 `page_number`, `page_number`/`line_number` from the requested mushaf (default 1), `audio_url` = `wbw/CCC_VVV_WWW.mp3` from `location` (then `resolveAudioUrls` as today), `translation.text` / `transliteration.text` from the word-by-word resource for `language` (English when that language is not synced); `translations[]` = `{ id, resource_id, text, resource_name, language_name }` from `qf.translations` + `qf.resources.name`. Pagination object `{ per_page, current_page, next_page, total_pages, total_records }` computed from the verse count. Tafsir: the row with non-empty `text` whose `start_verse_id..end_verse_id` includes the verse id (do not use `group_tafsir_id`); `verses` = every verse key in that range; `resource_name` from `qf.resources.name`. Return `null` when a requested translation, mushaf or tafsir is not in `qf.resources` with `available = true`, so the caller proxies live instead.

- [ ] **Step 1: Write failing tests**: `page verses match the recorded live response for the fields parseVerse reads` (store a recorded 1:1 live response trimmed to those fields as the expected value); `text_uthmani, word texts and translation text are byte-identical to qf.records`; `IndoPak mushaf uses mushaf 7 page and line numbers but mushaf 1 code_v2`; `a translation that is not synced returns null`; `pagination over 50 verses`; `tafsir covering 1:1–1:3 is returned for 1:2 with all three keys`; `tafsir with empty text for the verse returns null`.
- [ ] **Step 2: Run** `cd server && npx vitest run test/content/localContent.test.ts` — fails.
- [ ] **Step 3: Implement** with one SQL query per endpoint (verses + words + mushaf words + translations joined by verse id), shaping in TS.
- [ ] **Step 4: Run** the same command — passes.
- [ ] **Step 5: Commit** `git commit -m "Build QF-shaped verse and tafsir responses from the local copy"`

### Task 8: Local-first routes and the staleness guard

**Files:**
- Create: `server/src/content/freshness.ts`
- Modify: `server/src/content/routes.ts` (`ContentRouteDeps` gains `local?: LocalContent | null; freshness?: () => Promise<ContentFreshness>`), `server/src/content/index.ts`, `server/src/app.ts` (`GET /health/content`)
- Test: `server/test/content/freshness.test.ts`, `server/test/content/routes.test.ts`

**Interfaces:**
```ts
export const SYNC_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export type ContentFreshness =
  | { state: 'fresh'; lastSuccessAt: Date }
  | { state: 'outage'; lastSuccessAt: Date }   // > 7 days, and every failure since was 'unreachable'
  | { state: 'expired'; lastSuccessAt: Date }  // > 7 days, last failure 'rejected' or 'failed'
  | { state: 'empty' };                        // never synced
export function contentFreshness(s: SyncStateRow | null, now: Date): ContentFreshness
```
Route rule for `/pages/:page/verses`, `/chapters/:id/verses`, `/juzs/:juz/verses`, `/verses/:key`, `/tafsir/:level/:key`: `fresh` → local; `outage` → local with header `x-content-stale: 1` and a `warn` log; `expired` or `empty`, or local returned `null` → the existing `proxy()` path. Locally served responses send `cache-control: public, max-age=86400` (devices then refresh well inside 7 days). `/health/content` returns `{ state, lastSuccessAt, lastAttemptAt, lastErrorKind }` and no token. The freshness value is read from `qf.sync_state` at most once a minute (in-memory memo).

- [ ] **Step 1: Write failing tests**: freshness — `under 7 days is fresh`; `over 7 days with only unreachable failures is outage`; `over 7 days with a rejected failure is expired`; `no state is empty`. Routes (fake `local`, fake upstream) — `fresh serves local and never calls QF`; `outage serves local with x-content-stale`; `expired proxies live`; `local null proxies live`; `/health/content has no sync_token field`.
- [ ] **Step 2: Run** `cd server && npx vitest run test/content` — fails.
- [ ] **Step 3: Implement** the guard, route switch and health route.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint` — pass.
- [ ] **Step 5: Commit** `git commit -m "Serve verses and tafsir from the synced copy, with a 7-day staleness guard"`

### Task 9: Keep QCF V2 fonts on the device, and credit QF

**Files:**
- Modify: `mobile/src/features/reader/qcfFont.ts`, `docs/CREDITS.md`; regenerate `mobile/src/features/account/content.ts` with `node mobile/scripts/gen-content.mjs`
- Test: `mobile/src/features/reader/__tests__/qcfFont.test.ts`

**Interfaces:**
```ts
/** Page verse JSON cached on the device still expires after 7 days (QF content outside Content Sync). */
export const PAGE_VERSES_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
// QCF_CACHE_TTL_MS is removed; font files are kept until the app removes them (QF terms: fonts may be cached or bundled).
```
Change the file header comment to say fonts are kept under QF's font terms and credited. `downloadAllMushafFonts` stays the way to get the whole Mushaf; fonts are not added to the app binary (Open question 2). `CREDITS.md` gains a "Quran content" section: Quran text, word data, Mushaf layouts, translations, word-by-word and tafsirs "provided by Quran Foundation (quran.foundation) through its Content API and Content Sync"; translation names credited individually (Sahih International; Hausa: Abubakar Mahmoud Gumi, via Quran Foundation); "QCF V2 page fonts © King Fahd Glorious Quran Printing Complex, provided by Quran Foundation". Replace the "Planned: KFGQPC Uthmanic Script HAFS" line only if it is now bundled; otherwise leave it.

- [ ] **Step 1: Write failing tests**: `a font file older than 7 days is still used`; `page verses older than 7 days are not returned`; `credits name Quran Foundation and the QCF V2 fonts` (in `src/features/account/__tests__/content.test.ts`).
- [ ] **Step 2: Run** `cd mobile && npx jest --ci src/features/reader/__tests__/qcfFont.test.ts src/features/account` — fails.
- [ ] **Step 3: Implement** the constant split, the comment, the credits text, and regenerate `content.ts`.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint` in `mobile/` — pass.
- [ ] **Step 5: Commit** `git commit -m "Keep QCF V2 page fonts under QF's font terms and credit Quran Foundation"`

### Task 10: ADR 0007 replaces ADR 0004, and final verification

**Files:**
- Create: `docs/adr/0007-offline-copy-through-qf-content-sync.md`
- Modify: `docs/adr/0004-offline-reading-within-qf-cache-limit.md` (frontmatter `status: superseded by 0007`), `CONTEXT.md` (add **Content Sync copy** to Language, if the glossary style fits)

ADR content, in the house format (frontmatter `status: accepted`, title, short body, Considered Options, Consequences): QF's Content Sync is the sanctioned way to keep an offline copy; Jariya's server keeps one in Postgres and re-syncs daily (terms: at least every 7 days); serving falls back to the live API when the copy is expired, and continues from the old copy only during a QF outage; fonts may be cached or bundled while we keep an active Developer Console account and credit QF; no Quran database ships in the app binary or the repo (terms forbid a prepackaged or build-time bundle); a device-side full offline pack is now allowed if it is downloaded from our server and refreshed at least every 7 days, and is a separate plan; audio keeps its own terms. Considered options: stay on the 7-day request cache (ADR 0004), self-host from Tanzil/QUL/QuranEnc (licences unverified or need KFGQPC permission; audit), Content Sync (chosen).

- [ ] **Step 1: Write** the ADR and supersede 0004.
- [ ] **Step 2: Run** `cd server && npm test && npm run typecheck && npm run lint` and `cd ../mobile && npm test && npm run typecheck` — pass. With credentials and a scratch database, run `npm run qf:sync` once and check `/health/content` reports `fresh`, then compare `GET /v1/content/pages/1/verses?translations=20,115` against the same request with `QF_SYNC_ENABLED=false` for the fields `parseVerse` reads.
- [ ] **Step 3: Run** `git grep -n "QCF_CACHE_TTL_MS\|0004-offline" -- ':!docs/superpowers'` — no stale references.
- [ ] **Step 4: Commit** `git commit -m "ADR 0007: keep an offline copy through QF Content Sync (replaces 0004)"`
- [ ] **Step 5: Update** `~/.claude/skills/jariya/handoff.md` with the sync status and the open questions below.

---

## Interfaces for the search plan

`docs/superpowers/plans/2026-12-04-own-search.md` may rely on exactly these:
- Views `qf.verses (id, chapter_id, verse_number, verse_key, text_uthmani, data)`, `qf.words (id, verse_id, verse_key, position, location, char_type_name, data)`, `qf.translations (resource_id, verse_key, text, data)`; table `qf.resources (resource_group, resource_id, name, available)`.
- `ContentSyncScheduler.onSynced(hook: (result: SyncResult) => Promise<void>)`, with `SyncResult.changed: { group, id }[]`.
- `contentFreshness(state, now): ContentFreshness` and the deps field `freshness: () => Promise<ContentFreshness>` built in `server/src/content/index.ts`.

## Self-review

- Spec coverage: Content Sync copy on the server (Tasks 2–6), weekly-or-better re-sync (Task 6, daily), serve from the copy with QF only as sync source and fallback (Tasks 7–8), attribution (Task 9), staleness guard (Task 8), QCF V2 fonts under QF terms (Task 9), ADR replacing 0004 (Task 10), api.quran.com search fallback (search plan), no KFGQPC/tafsir/audio self-hosting and no Corpus (Global Constraints; audio and Tanzil not synced).
- Types are consistent: `Mutation`, `Snapshot`, `SyncError` (Task 3) used by `StoreTx` (Task 4) and `runSync` (Task 5); `SyncOutcome` feeds the scheduler (Task 6); `SyncStateRow` feeds `contentFreshness` (Task 8).
- Risk carried: the record fields are partly from trimmed doc examples, so Task 1's live probe gates Task 7.

## Open questions (defaults taken)

1. **Word-by-word and mushaf resource ids.** [Default: English word-by-word translation and transliteration only; mushafs 1 and 7. Task 1's probe fills the ids. Other languages fall back to English word glosses, which is what the live API does today.]
2. **Bundle all 604 QCF V2 fonts in the app binary?** They are about 360 KB each (≈215 MB total, sampled 2026-12-04). [Decided 2026-12-05 by the user: no. Fonts download from QF's CDN on demand or through "download whole Mushaf", and are then kept without expiry. This is "cached" under the same font clause and keeps the install small.]
3. **Which recitation data to sync.** [Default: none. Audio and its timings stay on the live proxy with the ≤7-day cache; the audit says don't rehost audio.]
4. **Tanzil text as a fallback** (audit recommendation 3). [Default: not in this plan; Content Sync makes it unnecessary for now.]
5. **Where the scheduler runs.** [Default: inside the API process with an advisory lock; `npm run qf:sync` exists for an external cron if the host sleeps idle processes.]
6. **Behaviour after 7 days without a successful sync when QF is reachable** (our credentials or code broken). [Default: stop serving the copy and proxy live, which keeps the 1-week cache rule; logs reach `error` at 5 days.]
7. **Device offline pack.** [Default: out of scope; ADR 0007 allows it later if downloaded from our server and refreshed at least every 7 days.]
8. **Developer Console account.** The font terms need it kept active. [Default: noted in ADR 0007; no code check.]
