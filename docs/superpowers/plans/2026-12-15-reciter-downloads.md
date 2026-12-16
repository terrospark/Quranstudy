# Offline Reciter Downloads Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Learners download a reciter's surahs (one or all 114) and play them with no connection.

**Architecture:** A `mobile/src/audio/downloads/` module keeps files in the documents folder with a
JSON manifest per reciter (each finished surah's ayah list, file URLs, bytes, `syncedAt`). A zustand
store mirrors manifests, runs a resumable queue (3 files in parallel, Wi-Fi unless allowed) and
answers two synchronous lookups that playback uses: the saved list for a surah, and the local
copy of a file URL. Lists older than 7 days are never used; older than 3 days are refetched when online.

**Tech Stack:** Expo SDK 58, expo-file-system (`File`, `Directory`, `Paths.document`),
expo-network (new), zustand + persist (AsyncStorage), React Query, jest-expo.

**Spec:** `docs/superpowers/specs/2026-12-15-reciter-downloads-design.md`

## Global Constraints

- Quran content (ayah lists with word timings) is used from the phone only while `now - syncedAt <= 7 days`; refetch when `> 3 days` and online.
- Files live under `Paths.document/jariya-reciter-audio/`, never `Paths.cache`.
- A surah enters the manifest only after every one of its files is complete.
- Strings only via `shared/strings/en.json` (new group `reciterDownloads`) + `cd shared && npm run gen`; accessed through a `reciterDownloadsText` getter object like `mobile/src/features/reader/reciterText.ts`.
- Vocabulary: "Learner", "surah", "ayah"; no percent shown except download progress (`{percent}%` as in `dockText.downloadingBody`).
- Mobile checks: `npm run typecheck`, `npx eslint <changed>`, relevant `npx jest`; `cd shared && npm run check && npm test`.
- Don't commit unless the owner asks (owner rule).

## Review Focus

- Learner kills the app mid-download → partial surah never shows as downloaded; reopening resumes, skipping complete files (test in Task 3).
- Phone on mobile data, setting off → queue waits with "Waiting for Wi-Fi"; turning the setting on starts it (Task 3).
- Downloaded surah, phone offline 8 days → player streams (fails offline) instead of using expired timings; row says "Connect to refresh your downloads" (Tasks 1, 4).
- Whole-surah reciters (mp3quran, QF chapter): every ayah shares one URL → downloaded once, bytes counted once (Task 1).
- Removing Al-Fatihah while other surahs of a QF ayah reciter remain → Al-Fatihah kept for the basmala (Task 2).

---

### Task 1: Manifest model (pure)

**Files:**
- Create: `mobile/src/audio/downloads/manifest.ts`
- Test: `mobile/src/audio/downloads/__tests__/manifest.test.ts`

**Interfaces:**
- Produces:
  - `type DownloadRef = { source: ReciterSource; id: ReciterId; kind: ReciterKind }`
  - `refKey(ref): string` → `"qf-7-ayah"`, ids sanitised to `[A-Za-z0-9_-]`
  - `type SurahDownload = { chapter: number; list: AyahAudio[]; files: string[]; bytes: number; syncedAt: number }`
  - `type Manifest = { ref: DownloadRef; surahs: Record<number, SurahDownload> }`
  - `FRESH_MS = 7 days`, `REFRESH_AFTER_MS = 3 days`
  - `isFresh(s, now): boolean`, `needsRefresh(s, now): boolean`
  - `filesOf(list: AyahAudio[]): string[]` (unique URLs, list order)
  - `needsFatihah(ref): boolean` (`source==='qf' && kind==='ayah'`)
  - `totals(m: Manifest | undefined): { surahs: number; bytes: number }`

- [ ] Test: `refKey({source:'mp3quran',id:'a b/c',kind:'chapter'})` → `'mp3quran-a_b_c-chapter'`; `filesOf` of three ayat sharing one URL → one entry; `isFresh` true at exactly 7 days, false after; `needsRefresh` false at 3 days, true after; `totals` sums bytes of surahs; `needsFatihah` only for qf/ayah.
- [ ] Implement, run `npx jest src/audio/downloads/__tests__/manifest.test.ts` → PASS.

### Task 2: Store, files and lookups

**Files:**
- Create: `mobile/src/audio/fileName.ts` (move `fileNameForUrl` out of `alQuranCloudCache.ts`, export it; that file imports it)
- Create: `mobile/src/audio/downloads/files.ts` (expo-file-system access, `require`d lazily like `alQuranCloudCache.ts:loadFileSystem`)
- Create: `mobile/src/audio/downloads/store.ts`
- Test: `mobile/src/audio/downloads/__tests__/store.test.ts` (fake file module injected via `setDownloadFiles`)

**Interfaces:**
- `files.ts`: `interface DownloadFiles { fileUri(key, name): string; size(key, name): number /* 0 if absent */; download(url, key, name): Promise<number>; remove(key, name): void; removeFolder(key): void; readManifests(): Manifest[]; writeManifest(m: Manifest): void }`, `downloadFiles(): DownloadFiles | null`, `setDownloadFiles(f | null)` (tests). Manifest file: `<folder>/manifest.json`. `download` writes to `<name>.part` then moves, so a killed app never leaves a complete-looking file.
- `store.ts`: `useDownloads` (zustand, persist key `jariya-downloads`, partialize `{ allowCellular, pending }`):
  - state `manifests: Record<string, Manifest>`, `pending: Job[]` (`Job = { ref: DownloadRef; chapter: number }`), `active: { key: string; chapter: number; done: number; total: number } | null`, `waiting: 'wifi' | 'offline' | null`, `failed: Record<string, number[]>`, `allowCellular: boolean` (default false)
  - `loadManifests(): void`, `setAllowCellular(v)`, `removeSurah(ref, chapter)`, `removeReciter(ref)`
  - `savedList(ref, chapter, now = Date.now()): AyahAudio[] | null` (fresh only)
  - `localAudio(url, now = Date.now()): string | null` — local URI if url belongs to a fresh downloaded surah of any reciter (index rebuilt on manifest change: `Map<url, {key, name, chapter}>`)
- [ ] Tests: `savedList` returns list when fresh, null when 8 days old; `localAudio` returns `fileUri` for a downloaded URL and null for another; `removeSurah(ref, 1)` keeps Al-Fatihah when `needsFatihah(ref)` and another surah exists, removes it otherwise and deletes files not used by any remaining surah; `removeReciter` drops manifest and folder.
- [ ] Implement, run tests → PASS. Run `npx jest src/audio/__tests__/alQuranCloudCache.test.ts` → still PASS.

### Task 3: Queue (download, resume, Wi-Fi, refresh)

**Files:**
- Modify: `mobile/src/api/recitationQuery.ts` — export `fetchRecitation(reciterId, chapter, kind, source, signal?): Promise<AyahAudio[]>` (the current network fetches); `recitationQuery(...).queryFn` returns `useDownloads.getState().savedList(ref, chapter)` when non-null, else `fetchRecitation`.
- Create: `mobile/src/audio/downloads/queue.ts`
- Install: `npx expo install expo-network`; jest mock in the test file.
- Test: `mobile/src/audio/downloads/__tests__/queue.test.ts`, add a case to `mobile/src/api/__tests__/` for the saved-list path.

**Interfaces:**
- `downloadSurah(ref, chapter)`, `downloadAll(ref)` (chapters 1–114 not already fresh, in order), `cancelDownloads(ref)`, `runQueue(): Promise<void>` (single-flight), `refreshStale(now?)`, `startDownloads()` (load manifests, refreshStale, runQueue; re-run both on AppState `active`; idempotent).
- Rules: `downloadSurah` for a `needsFatihah` ref enqueues chapter 1 first if absent. A job: check network (`Network.getNetworkStateAsync()`: not connected → `waiting:'offline'`; `type === CELLULAR && !allowCellular` → `waiting:'wifi'`, stop); fetch list via `fetchRecitation`; download `filesOf(list)` with 3 in flight, skipping files whose `size > 0`; on success write manifest entry `{ list, files, bytes, syncedAt: now }` and drop the job; on error keep the job, record `failed`, move to next job. `refreshStale` refetches lists where `needsRefresh`, downloads any new URL, updates `syncedAt`.
- [ ] Tests: job completes → manifest written, `pending` empty; second run after a crash (first 2 files present) downloads only the rest; cellular + `allowCellular:false` → nothing downloaded, `waiting:'wifi'`; qf/ayah ref enqueues chapter 1 first; failing file leaves surah out of manifest and job in `pending`; `recitationQuery` queryFn returns saved list without calling `api`.
- [ ] Implement, run tests → PASS.

### Task 4: Playback uses local files

**Files:**
- Modify: `mobile/src/audio/player.ts` (`startAyah` ~line 490, `warm`), `mobile/app/_layout.tsx` (call `startDownloads()` once in an effect)
- Test: `mobile/src/audio/__tests__/player.test.ts`

- [ ] Test: with `localAudio` returning `file:///x.mp3` for an ayah URL, `engine.load` receives `file:///x.mp3`; translation audio URL never mapped; `warm` not called for a local file.
- [ ] Implement: `const local = kind !== 'translation' ? useDownloads.getState().localAudio(sourceUrl) : null; playbackUrl = local ?? <existing>`; same check in `warmWhatFollows` before warming.
- [ ] Run `npx jest src/audio` → PASS.

### Task 5: UI and strings

**Files:**
- Modify: `shared/strings/en.json` (group `reciterDownloads`), run `cd shared && npm run gen`
- Create: `mobile/src/features/reader/downloads/downloadText.ts`, `downloadState.ts` (pure: `surahRow(...)`, `reciterLine(...)`), `SurahDownloadRow.tsx`, `ReciterDownloads.tsx`
- Modify: `mobile/src/features/reader/PlaybackSheet.tsx` (row under the reciter row), `mobile/src/features/reader/ReciterSheet.tsx` (`ReciterDownloads` under the Hero)
- Test: `mobile/src/features/reader/downloads/__tests__/downloadState.test.ts`, `downloadsUi.test.tsx`

Strings (exact):
- `downloadSurah` "Download this surah for offline", `downloading` "Downloading, {percent}%", `onPhone` "On your phone · {size}", `remove` "Remove", `removeSurahLabel` "Remove this surah from your phone", `waitingWifi` "Waiting for Wi-Fi", `waitingOffline` "Waiting for a connection", `failed` "Couldn't finish. Tap to try again.", `stale` "Connect to refresh your downloads", `reciterNone` "Nothing on your phone yet", `reciterSome` "On your phone: {count, plural, one {# surah} other {# surahs}}, {size}", `downloadAll` "Download all 114", `removeAll` "Remove all", `cancel` "Stop", `allowCellular` "Download over mobile data", `sizeMb` "{mb} MB", `sizeGb` "{gb} GB".
- Row states (`surahRow`): idle → `downloadSurah`; queued/active → `downloading` with percent from `active.done/total` (0 when queued); waiting → wifi/offline line; failed → `failed`; done & fresh → `onPhone` + remove; done & stale → `stale`.
- `ReciterDownloads`: `reciterLine` (none/some), buttons Download all / Stop / Remove all, `allowCellular` switch (Switch, accessibilityRole switch). testIDs `reciter-downloads`, `downloads-all`, `downloads-remove`, `downloads-cellular`, `surah-download`.
- [ ] Tests: `surahRow` for each state; size formatting (`< 1024 MB` → MB rounded, else GB one decimal); rendering `SurahDownloadRow` idle → press calls `downloadSurah(ref, chapter)`.
- [ ] Implement, run tests, `npm run typecheck`, eslint, `cd shared && npm run check && npm test` → PASS.
