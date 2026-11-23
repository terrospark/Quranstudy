# Sand Phase 3: Read home and the stats strip — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the Read tab in the Sand look (spec §6.1): a stats strip (streak, week circles, points, time read, % completed), a "Continue reading" carousel, the Surah/Juz pill, and surah rows with the star badge, a gold subtitle and a progress ring — on top of the new reading data (spec §8: points at 10 per Arabic letter, time read, % completed).

**Architecture:** The server gains one table (`reading_time`) and two routes under the learner: `GET /reading/stats` (ayat read, points, seconds, per-surah reads — derived from `daily_portion_ayah_done` plus a cached letter count per surah from the content API) and `POST /reading/time` (adds seconds to a day). The client gets `useReadingStats`, a reader-side timer that posts foreground seconds, three new Sand pieces (`WeekCircles`, `StatsStrip`, `ContinueCard`), and the restyled Read screen; Settings' "Reading counter" and "Qur'an completion" rows become real.

**Tech Stack:** Fastify + zod + pg (server), vitest; Expo SDK 58, expo-router 58, `@tanstack/react-query`, Reanimated 4, react-native-svg, the Sand components, `SegmentedControl`, `SfSymbol`; jest + RNTL v14.

**Spec:** `docs/superpowers/specs/2026-11-11-sand-redesign-design.md` — §6.1, §8, §4.4 (performance rules), §5 (layout), §7, §9.

## Global Constraints

Those of the Phase 1c/2 plans apply unchanged: Expo Go only; colours only from `useJariya()` tokens; contrast 4.5:1 text / 3:1 UI in sand light and dark; all strings in `mobile/src/copy.ts`; never `prettier --write` on existing files in `mobile/`; RNTL v14 (`await render`, `await fireEvent`); the gate = `npx jest`, `npx tsc --noEmit`, `npx eslint .` in `mobile/` and `npm test`, `npm run typecheck`, `npm run lint` in `server/`; commit author = `git log -1` identity, trailer `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`; never stage `supabase/config.toml`; migrations apply with `supabase migration up`, never `db reset`; no component named after a JS global; no per-frame JS scroll hops and no looping animation (§4.4); heavy tab bodies mount on first focus (`useFirstFocus`).

Server DB tests run only with `TEST_DATABASE_URL` set; locally use `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm test` (the helper creates and drops a scratch database per run).

## Rulings written into this plan (spec §6.1 silent or contradicted)

- **Hizb and Page segments** are deferred to Phase 4 (the reader's surah/juz/page navigator), where page starts are needed anyway. A 604-row page list inside the title scroll view breaks §4.4. The pill shows **Surah / Juz** in Phase 3.
- **Bookmark button** opens the one saved place (`useReaderPosition.lastReaderPath`); it is disabled when there is none. There is no bookmarks list yet.
- **Mic** is hidden (§9). **"See progress ›"** is omitted until a progress screen exists (Phase 6).
- **Points** count Arabic letters in the Uthmani text: code points U+0621–U+063A, U+0641–U+064A and U+0671 (alif wasla); marks, tatweel and small letters are not letters. Al-Fatihah 1:1 counts 19. When the content API is unreachable the server returns `points: null` and the strip shows "—".
- **Time read** is foreground seconds while a reader is mounted, posted every 60 s and on unmount/background when ≥ 5 s have accrued; nothing is posted without an active learner.
- A surah whose every ayah has been read shows "Completed · N verses"; a surah with some reads shows "Continue from Verse N" (N = the last read ayah + 1, capped at the surah's length); otherwise "N verses · Makkah/Madinah". Rows open the reader at that verse.

## Review Focus

1. Content API down: stats return `points: null` and the client renders the strip with "—" for points, everything else live — no crash, no error card. — Task 1 (server) and Task 3 (`StatsStrip`) tests.
2. The reading timer never double-posts: background then foreground then unmount posts the two separate spans, not the sum twice; a reader mounted without a learner posts nothing. — Task 2 test.
3. Week circles use the learner's local dates (`localDate`), so a session just after midnight lights today, not yesterday. — Task 3 test (fixed clock).
4. A surah read to its last ayah is "Completed", with a full ring, and its row opens the reader at ayah 1, not at "verse N+1". — Task 4 test.
5. Dynamic Type 1.3×: the strip's numbers stay on one line (`numberOfLines={1}`, `maxFontSizeMultiplier`), and the Continue cards keep their fixed size. — Task 3 test.

---

### Task 1: Server — `reading_time`, letter counts, `GET /reading/stats`, `POST /reading/time`

**Files:**
- Create: `supabase/migrations/20261112000001_reading_time.sql`, `server/src/progress/letters.ts`, `server/src/progress/reading.ts`
- Modify: `server/src/progress/quranMeta.ts` (add `letterCounts`), `server/src/progress/routes.ts` (register the two routes from `reading.ts`), `server/src/account/routes.ts:190` (export `reading_time` after `daily_portion_ayah_done`)
- Test: `server/test/progress/letters.test.ts`, `server/test/progress/quranMeta.test.ts` (one case), `server/test/progress/reading.test.ts`

**Interfaces:**
- Migration: `public.reading_time (learner_id uuid not null references public.learners(id) on delete cascade, local_date date not null, seconds int not null default 0 check (seconds >= 0), primary key (learner_id, local_date))`, RLS on, grants and an owner policy exactly as `daily_portion_ayah_done` has (`public.is_my_learner(learner_id)`).
- `letters.ts`: `export function countLetters(text: string): number` — code points in U+0621–U+063A, U+0641–U+064A, U+0671.
- `quranMeta.ts`: `QuranMeta` gains `letterCounts(chapter: number): Promise<number[]>` (index 0 = ayah 1), loading `/verses/by_chapter/${chapter}` with `{ fields: 'text_uthmani', per_page: '50', page }` through the same `load` + cache, following `pagination.next_page` until null. The fake metas in `test/progress/dailyPortionDone.test.ts` and `progress.test.ts` get `letterCounts: async () => []` so they still type-check.
- `reading.ts`: `export async function readingRoutes(app: FastifyInstance, deps: ProgressRouteDeps)` registering:
  - `GET /learners/:id/reading/stats` → `{ ayat_read: number, points: number | null, seconds: number, chapters: { chapter: number, read: number, last_verse: number, last_date: string }[] }`. `ayat_read` = `count(distinct verse_key)` from `daily_portion_ayah_done`; `chapters` = per chapter the distinct count, the highest ayah number read and the latest `local_date` (`YYYY-MM-DD`), ordered by `last_date desc, chapter`; `seconds` = `sum(seconds)` from `reading_time`; `points` = 10 × the letters of each distinct read verse via `meta.letterCounts(chapter)` (one call per chapter with reads; `null` when `meta` is null or any call throws — log at warn).
  - `POST /learners/:id/reading/time` body `{ date?: localDate, seconds: int 1..3600 }` (strict) → upsert add on `(learner_id, resolveToday(date, settings?.timezone))`; returns `{ date, seconds }` (the day's total). Works without daily portion settings (timezone falls back as `resolveToday` does). Both routes go through `db.asUser` + `ownLearner` like the daily portion routes; move `resolveToday` and `ownLearner` into a small shared helper only if `routes.ts` cannot export them cleanly — otherwise register `readingRoutes` from inside `progressRoutes` so they share scope.

- [ ] **Step 1: Failing tests.** `letters.test.ts`: `countLetters('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ') === 19`, `countLetters('ـــ') === 0`, `countLetters('') === 0`. `quranMeta.test.ts`: `letterCounts(1)` with a fake client returning two pages (`next_page: 2` then `null`) yields the per-ayah counts and calls the client twice. `reading.test.ts` (Postgres, `describe.skipIf(!TEST_DATABASE_URL)`, fake meta with `letterCounts: async (c) => c === 1 ? [19, 17, 12, 11, 19, 18, 43] : []`): (a) fresh learner → `{ ayat_read: 0, points: 0, seconds: 0, chapters: [] }`; (b) after setting an ayah daily portion from 1:1 and `POST /daily-portion/done` for 1:1 and 1:2 → `ayat_read 2`, `points 360`, `chapters [{ chapter: 1, read: 2, last_verse: 2, last_date: D1 }]`; (c) `POST /reading/time { seconds: 90 }` twice → second returns `seconds 180`, stats `seconds 180`; (d) `seconds: 0` and `seconds: 3601` → 400; (e) meta `null` app → `points: null`; (f) `USER_B` → 404 on both routes.
- [ ] **Step 2: Run** `cd server && TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npx vitest run test/progress/letters.test.ts test/progress/quranMeta.test.ts test/progress/reading.test.ts` — Expected: FAIL (module not found / 404).
- [ ] **Step 3: Implement**, then `supabase migration up` (never `db reset`) so the local API has the table.
- [ ] **Step 4: Run** the same — PASS; then `npm test`, `npm run typecheck`, `npm run lint` in `server/` — clean.
- [ ] **Step 5: Commit** `feat(server): reading stats and time — points, ayat read, per-surah reads`

---

### Task 2: Mobile data — types, parser, queries, formatters, the reading timer

**Files:**
- Create: `mobile/src/api/reading.ts`, `mobile/src/format.ts`, `mobile/src/features/reader/useReadingTimer.ts`
- Modify: `mobile/src/api/types.ts`, `mobile/src/api/parse.ts`, `mobile/src/api/family.ts:57` (`LEARNER_KEYS` adds `'reading-stats'`), `mobile/src/api/queries.ts` (`useMarkDone.onSuccess` invalidates `['reading-stats', learnerId]`), `mobile/src/features/reader/ReaderScreen.tsx` (call `useReadingTimer(learnerId)`)
- Test: `mobile/src/api/__tests__/reading.test.tsx`, `mobile/src/__tests__/format.test.ts`, `mobile/src/features/reader/__tests__/readingtimer.test.tsx`, `mobile/src/features/reader/__tests__/reader.test.tsx` (mock `useReadingStats`/`useLogReadingTime` if the module is imported; the timer test owns the behaviour)

**Interfaces:**
- `types.ts`: `export interface ChapterRead { chapter: number; read: number; lastVerse: number; lastDate: string }`, `export interface ReadingStats { ayatRead: number; points: number | null; seconds: number; chapters: ChapterRead[] }`, `export const TOTAL_AYAT = 6236`.
- `parse.ts`: `export function parseReadingStats(json: unknown): ReadingStats` (never throws; missing → zeros/empty; `points` non-number → `null`).
- `reading.ts`: `export const useReadingStats = (learnerId: string | null) => useQuery<ReadingStats>({ queryKey: ['reading-stats', learnerId], staleTime: LIVE_STALE_MS, enabled: !!learnerId, queryFn: GET /v1/learners/${id}/reading/stats })`; `export function useLogReadingTime(learnerId: string | null)` → `useMutation` posting `{ date: localDate(), seconds }` to `/v1/learners/${id}/reading/time`, `onSuccess` invalidates `['reading-stats', learnerId]`, `onError` silent (no haptic: it is background bookkeeping); `export function chapterReads(stats: ReadingStats | undefined): Map<number, ChapterRead>`; `export function recentReads(stats: ReadingStats | undefined, limit = 5): ChapterRead[]` (by `lastDate` desc, then chapter).
- `format.ts`: `export function formatCompact(n: number): string` — `< 1000` → digits; `< 1_000_000` → one decimal + `k` (`894.7k`, `12.0k` → `12k`); else `m`; `export function formatDuration(seconds: number): string` — `16h 30m`, `45m`, `0m` for `< 60`; `export function formatPercent(part: number, total: number): string` → `12%` (rounded, `0%` when total 0).
- `useReadingTimer.ts`: `export function useReadingTimer(learnerId: string | null): void` — on mount with a learner start a span at `Date.now()`; `AppState` `background`/`inactive` closes the span and posts it (≥ 5 s), `active` opens a new one; a 60 s `setInterval` posts the accrued span and restarts it; unmount posts the open span. Uses `useLogReadingTime(learnerId).mutate`. Constants `FLUSH_MS = 60_000`, `MIN_SECONDS = 5` exported for tests.

- [ ] **Step 1: Failing tests.** `format.test.ts`: the examples above. `reading.test.tsx` (mock `api`): `parseReadingStats` on the server shape and on `{}`; `useReadingStats` disabled without a learner; `chapterReads`/`recentReads` ordering. `readingtimer.test.tsx` (fake timers, mock `../../../api/reading` `useLogReadingTime` → `{ mutate }`): (a) 61 s elapsed → one `mutate(60)` (±1); (b) 10 s then `AppState` → `background` → `mutate(10)`; `active`, 20 s, unmount → `mutate(20)`; never `mutate(30)`; (c) 3 s then unmount → no call; (d) `learnerId null` → no call after 120 s.
- [ ] **Step 2: Run** `cd mobile && npx jest src/__tests__/format.test.ts src/api/__tests__/reading.test.tsx src/features/reader/__tests__/readingtimer.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement**; mount the timer in `ReaderScreen` next to `useMarkDone`.
- [ ] **Step 4: Run** the same plus `src/features/reader __tests__/app/reader.test.tsx` — PASS.
- [ ] **Step 5: Commit** `feat(mobile): reading stats query, formatters, and the reader's time log`

---

### Task 3: Sand pieces — icons, `WeekCircles`, `StatsStrip`, `ContinueCard`

**Files:**
- Create: `mobile/src/ui/sand/WeekCircles.tsx`, `mobile/src/features/read/StatsStrip.tsx`, `mobile/src/features/read/ContinueCard.tsx`
- Modify: `mobile/src/ui/icons.tsx` (add `flame`, `clock`, `star4`), `mobile/src/ui/native/Symbol.tsx` (`flame: 'flame'`, `clock: 'clock'`, `star4: 'sparkle'`), `mobile/src/copy.ts`
- Test: `mobile/src/ui/sand/__tests__/components.test.tsx` (WeekCircles, icons), `mobile/src/features/read/__tests__/strip.test.tsx`

**Interfaces:**
- `copy.ts` adds: `readTitle: 'The Holy Qur’an'`, `continueReading: 'Continue reading'`, `statStreak: 'Streak'`, `statPoints: 'Points'`, `statTime: 'Time read'`, `statCompleted: 'Completed'`, `verseAt: (n: number) => \`Verse ${n}\``, `continueFrom: (n: number) => \`Continue from Verse ${n}\``, `versesPlace: (n: number, place: 'makkah' | 'madinah' | string) => \`${n} verses · ${place === 'madinah' ? 'Madinah' : 'Makkah'}\``, `completedVerses: (n: number) => \`Completed · ${n} verses\``, `readToday: 'Today'`, `readYesterday: 'Yesterday'`, `bookmark: 'Saved place'`, `noPoints: '—'`.
- `WeekCircles`: `export type WeekDay = { date: string; status: 'done' | 'today' | 'rest' | 'missed' }`; `export function weekDays(history: DailyPortionDay[] | undefined, today = localDate()): WeekDay[]` (7 entries oldest first; `done` where history says done, else `today` for today's date, else `rest` for a grace day, else `missed`); `export function WeekCircles({ days }: { days: WeekDay[] })` — 28 pt circles: done = `j.teal` fill with a `check` icon in `j.buttonInk`? **no** — the check is drawn in `j.card` (contrast-tested ≥ 3:1 against `teal`); today = 1.5 pt `j.ink` outline, the weekday letter in `j.ink`; others = `j.sand` fill, the letter in `j.soft`. The letter is the first letter of the weekday (`toLocaleDateString('en', { weekday: 'narrow' })`). `accessibilityLabel` per circle: "Monday, done" / "Tuesday, today" / "Wednesday, missed".
- `StatsStrip`: `export function StatsStrip({ streak, week, points, seconds, ayatRead }: { streak: number; week: WeekDay[]; points: number | null; seconds: number; ayatRead: number })` — tiles in order: streak (flame icon in `j.flame`, the count), `WeekCircles`, points (`star4` in `j.goldText`, `formatCompact(points)` or `copy.noPoints`), time (`clock`, `formatDuration(seconds)`), completed (`book`, `formatPercent(ayatRead, TOTAL_AYAT)`). Each tile is a `Card` (padding 12, gap 6, value `font.uiSemiBold` 17 `j.ink`, caption `font.ui` 12 `j.muted`, both `numberOfLines={1}` `maxFontSizeMultiplier={1.3}`). On tablets one row with `flex: 1` tiles; on phones a horizontal `ScrollView` (`showsHorizontalScrollIndicator={false}`, tiles `minWidth: 120`). Root `testID="stats-strip"`.
- `ContinueCard`: `export function ContinueCard({ chapter, verse, when, onPress }: { chapter: Chapter; verse: number; when: string; onPress: () => void })` — a `Pressable` `Card` 280 × 96 on tablets, 240 × 88 on phones (`useLayout().isTablet`); `StarBadge n={chapter.id} size={36}`, `chapter.nameSimple` (`font.uiSemiBold` 16), `${copy.verseAt(verse)} · ${when}` (`font.ui` 13 `j.muted`), and the surah number again as a `font.display` 64 pt `j.goldFaint` text positioned `right: -4, bottom: -22` inside the clipped card. `accessibilityLabel` = `${nameSimple}, ${copy.verseAt(verse)}, ${when}`. Also `export function relativeDay(date: string, today = localDate()): string` → `copy.readToday`, `copy.readYesterday`, else the date as `d MMM` (`toLocaleDateString('en', { day: 'numeric', month: 'short' })`).

- [ ] **Step 1: Failing tests.** `components.test.tsx`: `weekDays` maps a 7-day history (done/grace/missed, today last) to statuses; `WeekCircles` renders seven circles with those labels; contrast `j.card` on `j.teal` ≥ 3 and `j.soft` on `j.sand` ≥ 4.5 in sand light and dark; `ICON_NAMES` contains `flame`, `clock`, `star4` and `SF` maps them. `strip.test.tsx`: `StatsStrip` shows `894.7k`, `16h 30m`, `12%` (748 of 6236), the streak count, and `—` when `points` is null; tablet width → no horizontal `ScrollView` (`queryByTestId('stats-scroll')` null), phone width → present; values have `numberOfLines 1`. `ContinueCard`: 280 × 96 at width 1194 and 240 × 88 at 390; `relativeDay` today/yesterday/`3 Nov`; presses call `onPress`.
- [ ] **Step 2: Run** `npx jest src/ui/sand/__tests__/components.test.tsx src/features/read/__tests__/strip.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.** Keep all colours from tokens (the `components use no hard-coded colours` test scans `src/ui/sand`; put the strip and card under `src/features/read` but obey it anyway).
- [ ] **Step 4: Run** the same — PASS.
- [ ] **Step 5: Commit** `feat(mobile): WeekCircles, StatsStrip and ContinueCard`

---

### Task 4: The Read home, the restyled surah rows, the Settings rows, docs

**Files:**
- Modify: `mobile/app/(tabs)/read.tsx`, `mobile/src/features/reader/SurahList.tsx`, `mobile/src/features/reader/JuzList.tsx` (`NumberRing` → `StarBadge` for consistency; `Juz N` + `Starts at` stays), `mobile/app/(tabs)/settings.tsx` (Reading counter and Qur'an completion rows), `mobile/README.md`, `docs/superpowers/specs/2026-11-11-sand-redesign-design.md` (§6.1 rulings block as above; §11 marks 1c and 2 shipped, 3 in progress)
- Test: `mobile/__tests__/app/read.test.tsx`, `mobile/src/features/reader/__tests__/lists.test.tsx` (new), `mobile/__tests__/app/settings-screen.test.tsx`

**Interfaces:**
- `read.tsx`: `LargeTitle title={copy.readTitle}` with `right` = a row of 44 pt icon `Pressable`s — bookmark (`SfSymbol name="bookmark"`, `accessibilityLabel copy.bookmark`, `disabled` + `j.muted` when `useReaderPosition((s) => s.lastReaderPath)` is null, else `router.push(lastReaderPath)`), search (`router.navigate('/search')`), then `ProfileButton`. Body in a `Column wide`: `StatsStrip` (data: `useDailyPortion(activeId).data?.streak.current ?? 0`, `weekDays(useDailyPortionHistory(activeId, 7).data)`, `useReadingStats(activeId).data`), the Continue strip (label `copy.continueReading` + a horizontal `ScrollView` of `ContinueCard`s from `recentReads(stats)` joined to `useChapters`, pressing → `openReader(\`/reader/${chapter}?verse=${lastVerse}\`)`; hidden when empty), then the pinned `SegmentedControl` (`label copy.read`, `hideLabel`, options Surah/Juz) replacing `Switcher`, then the lists. `useFirstFocus` keeps gating the lists; the strip and cards render at once (cheap). `scrollY`/offset restore unchanged.
- `SurahList({ reads }: { reads: Map<number, ChapterRead> })`: `SurahRow` = `StarBadge n={c.id}`, `nameSimple` (`font.uiSemiBold` 17 `j.ink`), subtitle in `j.goldText` (`font.ui` 13) per the ruling (`completedVerses` / `continueFrom(min(lastVerse + 1, versesCount))` / `versesPlace`), `ProgressRing value={read / versesCount} size={40} label={nameSimple}` on the right; the Arabic name is dropped from the row (the reference has none; the reader header shows it). Press → `/reader/${id}` when unread or completed, else `/reader/${id}?verse=${lastVerse + 1}`. Rows stay `memo`.
- `settings.tsx`: `Row icon="star" label={copy.settingsCounter} subtitle={stats ? formatCompact(stats.points ?? 0) + ' points' : undefined} onPress={() => router.navigate('/read')}` and `Row icon="check" label={copy.settingsCompletion} subtitle={stats ? \`${formatPercent(ayatRead, TOTAL_AYAT)} · ${ayatRead.toLocaleString()} of ${TOTAL_AYAT.toLocaleString()} ayat\` : undefined} onPress={…'/read'}` — no longer `comingSoon`; `copy.ts` adds `pointsSuffix: ' points'`, `ofAyat: (read: number, total: number) => …`.

- [ ] **Step 1: Failing tests.** `read.test.tsx` (mock `useReadingStats`, `useDailyPortionHistory`, `useDailyPortion`, `useReaderPosition`): title `The Holy Qur’an`; the strip shows the streak and `12%`; a Continue card for the most recent surah opens `/reader/1?verse=3`; the pill still switches lists and restores offsets (existing test adapted to `SegmentedControl`'s roles); bookmark disabled with no saved place and pushes the path when there is one. `lists.test.tsx`: three rows — unread (`7 verses · Makkah`, ring 0, opens `/reader/1`), partial (`Continue from Verse 3`, opens `/reader/2?verse=3`), completed (`Completed · 7 verses`, ring 100 %, opens `/reader/1`); `goldText` on `j.card` ≥ 4.5 in both modes; Juz rows show a `StarBadge`. `settings-screen.test.tsx`: the two rows are buttons that navigate to `/read` and show the live subtitle when stats are present.
- [ ] **Step 2: Run** `npx jest __tests__/app/read.test.tsx src/features/reader/__tests__/lists.test.tsx __tests__/app/settings-screen.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement**; update the README ("## Read (phase 3)") and the spec.
- [ ] **Step 4: Run** the full gate (`npx jest`, `npx tsc --noEmit`, `npx eslint .`; `npx expo export --platform ios` smoke) — clean.
- [ ] **Step 5: Commit** `feat(mobile): the Sand Read home — stats strip, continue cards, surah rows with rings`

---

## Self-review

- **Spec coverage (§6.1):** stats strip (T3/T4), title row (T4; mic hidden per §9), Continue carousel (T3/T4; "See progress" omitted — ruled), segmented pill (T4; Hizb/Page deferred — ruled), list rows (T4). **§8:** points, time, % completed (T1/T2); vocabulary rows are Phase 5.
- **Types:** `ChapterRead`/`ReadingStats` defined in T2 and consumed in T3/T4 by those names; `WeekDay`/`weekDays` defined in T3, consumed in T4; `formatCompact`/`formatDuration`/`formatPercent` from `src/format.ts`.
- **Review Focus** lines each name their owning task's test.
- **Proportion:** four tasks, each with its own test file; no code bodies beyond signatures and pinned values.
