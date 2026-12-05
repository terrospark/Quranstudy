# Your memorizing: hifz profile Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the "Your memorizing" page with the approved hifz profile (avatar juz ring, stats, mushaf shelf, milestones, Hijri month calendar, strength bands, target path, surah tabs).

**Architecture:** Server gains a `hifz_days` table (ayat practised per local day), pure functions for strength and milestones, and one read route `GET /learners/:id/hifz/profile`. Mobile gains a `useHifzProfile` hook, a safe Hijri month helper, seven small section components under `mobile/src/features/hifzProfile/`, and a `HifzProfileScreen` on the existing `SkyPage` frame, mounted by both `/memorize` and `/hifz`.

**Tech Stack:** Fastify + zod + pg (server, vitest), Supabase SQL migrations, Expo / React Native + react-native-svg + TanStack Query (mobile, jest).

**Spec:** `docs/superpowers/specs/2026-12-05-your-memorizing-profile-design.md` (read it; mockup `.superpowers/brainstorm/475165-1796450884/content/your-memorizing-v3.html` is the visual reference).

## Global Constraints

- Branch `feat/memorize-mosaic`; commit after each task, ending messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- No streak counts, no percentages anywhere on the page; nothing earned is ever shown as lost.
- All colours from `useSky()` / theme (`skyPalette`), light and dark; buttons use theme `buttonFill` / `buttonInk`.
- New user-facing strings go in `shared/strings/en.json` (plus `ar.json`, `ha.json` entries), regenerated with `node shared/scripts/strings.mjs`; copy functions need fixtures in `mobile/src/test-utils/copyFixtures.ts`.
- React Compiler lint: no manual `useMemo` it can't preserve; compute plainly.
- Any SVG path from Hijri or date maths must guard non-finite numbers (iPhone `Intl` returned NaN before).
- The SwiftUI variant (`MemorizeSwift`) is untouched.
- DB route tests run only with `TEST_DATABASE_URL` (CI sets it; locally they skip). Pure-function tests must run locally.
- Baseline noise to ignore: 6 pre-existing `nowplaying.test` failures, 35 pre-existing lint errors.

## Review Focus

1. Brand-new learner (no ayah_progress rows): every section renders an inviting empty state, no NaN, no crash. Test in Task 7.
2. `Intl` without `islamic-umalqura` (NaN parts): calendar falls back to the Gregorian month, labels omit Hijri dates. Test in Task 4.
3. Resent `POST /hifz` with the same statuses: the day's count does not grow. Test in Task 2.
4. An ayah demoted from memorized back to learning: its chapter leaves Firm/Steady/Revise and milestones based on it become unearned, with no error. Test in Task 1.
5. Learner with 114 memorized surahs: the page stays fast (surah list shows 40 rows plus "Show all") and the "hafiz" milestone is earned. Test in Task 1 (server) and Task 7 (screen).

---

### Task 1: Strength and milestones (pure, server)

**Files:**
- Create: `server/src/progress/hifzProfile.ts`
- Test: `server/test/progress/hifzProfile.test.ts`

**Interfaces:**
- Consumes: `juzOf(verseKey: string): number` from `server/src/progress/target.ts:58`.
- Produces:
  ```ts
  export type Strength = 'firm' | 'steady' | 'revise';
  export interface ProfileAyah { verse_key: string; chapter: number; status: 'learning' | 'memorized'; box: number; next_review_on: string | null; memorized_at: string | null; updated_at: string; }
  export interface Milestone { key: string; earned_at: string | null; have: number; need: number; }
  export function chapterStrength(rows: ProfileAyah[], today: string): Record<number, Strength>;
  export function juzSizes(verseCounts: number[]): number[]; // length 30
  export function milestones(rows: ProfileAyah[], verseCounts: number[]): Milestone[];
  export function memorizingSince(rows: ProfileAyah[]): string | null; // YYYY-MM-DD
  ```

- [ ] **Step 1: Write the failing tests** using the real verse counts (114 numbers, sum 6236) as a const in the test file, so `juzSizes` matches the real juz boundaries.
  - `chapterStrength`: chapter with all memorized ayat box ≥ 4 and `next_review_on >= today` → `'firm'`; one ayah box 2 → `'steady'`; one ayah `next_review_on < today` → `'revise'` (revise wins over firm); chapter with only learning ayat → absent from the result.
  - `milestones` order is exactly `first_surah, al_fatihah, ayat_100, al_mulk, juz_amma, ayat_1000, juz_tabarak`, then `juz_N` for every other complete juz ascending, then `hafiz`.
  - `first_surah.earned_at` = the latest `memorized_at` of the earliest-completed chapter; `ayat_100.earned_at` = the 100th `memorized_at` in time order; unearned ones have `earned_at: null` and `have`/`need` (e.g. `al_mulk` with 9 of 30 → `{have: 9, need: 30}`).
  - Demotion: same fixture with one ch.67 ayah switched to `'learning'` → `al_mulk.earned_at === null`.
  - All 6236-equivalent ayat memorized → `hafiz` earned.
  - `memorizingSince`: earliest `memorized_at` date; with no memorized rows, earliest `updated_at` of a learning row; empty → `null`.
- [ ] **Step 2: Run** `cd server && npx vitest run test/progress/hifzProfile.test.ts` — Expected: FAIL (module not found).
- [ ] **Step 3: Implement** the four functions in `server/src/progress/hifzProfile.ts`. `juzSizes` iterates every `c:v` from `verseCounts` through `juzOf`. Juz-complete milestones compare memorized-per-juz with `juzSizes`; `earned_at` is the max `memorized_at` among that juz's ayat. Dates returned as `YYYY-MM-DD` (first 10 chars).
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): hifz strength bands and milestones`.

### Task 2: `hifz_days` table and day accumulation

**Files:**
- Create: `supabase/migrations/20261205000001_hifz_days.sql`
- Create: `server/src/progress/hifzDays.ts`
- Modify: `server/src/progress/routes.ts` (`POST /learners/:id/hifz` ~l.525, `POST /learners/:id/hifz/:verse/review` ~l.574)
- Test: `server/test/progress/progress.test.ts` (add a `describe` block in the existing Postgres suite)

**Interfaces:**
- Produces: `export async function addHifzDay(q: Queryable, learnerId: string, day: string, ayat: number): Promise<void>` (no-op when `ayat <= 0`).

- [ ] **Step 1: Write the failing route tests** (inside the existing `describe.skipIf(!TEST_DATABASE_URL)` suite, using its `call` helper):
  - `POST /hifz {status:'memorized', date:'2026-11-07', items:[112:1..112:4]}` then `select ayat from hifz_days where day='2026-11-07'` → `4`.
  - Re-POST the same body → still `4` (Review Focus 3).
  - `POST /hifz {status:'new', …}` for 112:1 → still `4` (un-memorizing is not practice).
  - `POST /hifz/112:2/review {result:'good', date:'2026-11-08', request_id:R}` twice with the same `R` → `hifz_days` for 2026-11-08 is `1`.
  - USER_B cannot read USER_A's `hifz_days` rows (RLS).
- [ ] **Step 2: Run** `cd server && npx vitest run test/progress/progress.test.ts` — Expected: FAIL locally only if `TEST_DATABASE_URL` is set; otherwise SKIPPED (note it; CI runs it).
- [ ] **Step 3: Write the migration**: table `public.hifz_days (learner_id uuid not null references public.learners (id) on delete cascade, day date not null, ayat int not null default 0 check (ayat >= 0), primary key (learner_id, day))`; RLS + grants + policy `hifz_days_owner` exactly like `20261128000001_grammar_progress.sql`. Backfill: insert one row per learner per local date from `ayah_progress.memorized_at` and `last_reviewed_at` (count of ayat per date, `on conflict do update set ayat = hifz_days.ayat + excluded.ayat`), converting with the learner's daily-portion settings `timezone` (table was renamed in `20261126000001_rename_wird_to_daily_portion.sql`; use its current name), else `'Africa/Lagos'`.
- [ ] **Step 4: Implement** `addHifzDay` (insert … on conflict add). In `POST /hifz`: before the loop, select current `status` for the posted `verse_key`s; after the loop call `addHifzDay(q, id, today, n)` where `n` = items whose new status is `learning` or `memorized` and differs from the current one. In the review route call `addHifzDay(q, p.id, today, 1)` inside `mutate` so replays skip it.
- [ ] **Step 5: Run** the server suite `cd server && npx vitest run` and `npx tsc --noEmit -p server` — Expected: PASS (DB suites skipped locally).
- [ ] **Step 6: Commit** `feat(server): record hifz practice days`.

### Task 3: `GET /learners/:id/hifz/profile`

**Files:**
- Modify: `server/src/progress/routes.ts` (after `/hifz/summary`)
- Test: `server/test/progress/progress.test.ts`

**Interfaces:**
- Consumes: Task 1 functions, `meta.verseCounts()`.
- Produces: query `?date=YYYY-MM-DD&from=YYYY-MM-DD&to=YYYY-MM-DD` (`from <= to`, at most 31 days apart, else 400). Response:
  ```ts
  { since: string | null; days_total: number;
    days: { date: string; ayat: number }[];            // only days in [from,to] with ayat > 0
    chapters: { chapter: number; strength: Strength | null; memorized: number; learning: number; last_reviewed_at: string | null }[];
    milestones: Milestone[] }
  ```
  503 `Quran data is not available` when `meta` is missing (same as target route).

- [ ] **Step 1: Write failing tests**: after Task 2's setup, `GET /hifz/profile?date=2026-11-08&from=2026-11-01&to=2026-11-30` → `days` contains `{date:'2026-11-07', ayat:4}`, `days_total` ≥ 1, ch.112 present with a strength, `milestones[0].key === 'first_surah'`; `from` after `to` → 400; 40-day span → 400; other user's learner id → 404.
- [ ] **Step 2: Run** — Expected: FAIL (404 route) when DB is available.
- [ ] **Step 3: Implement** with `db.asUser` + `ownLearner`; one select of the learner's `ayah_progress` (fields of `ProfileAyah` plus `last_reviewed_at`), one select of `hifz_days` in range, one `count(*)` of all `hifz_days` rows.
- [ ] **Step 4: Run** server tests + tsc — Expected: PASS.
- [ ] **Step 5: Commit** `feat(server): hifz profile route`.

### Task 4: Mobile data — hook and safe Hijri month

**Files:**
- Modify: `mobile/src/api/hifz.ts`, `mobile/src/api/parse.ts`
- Create: `mobile/src/features/hifzProfile/hijriMonth.ts`
- Test: `mobile/src/api/__tests__/parse.test.ts`, `mobile/src/features/hifzProfile/__tests__/hijriMonth.test.ts`

**Interfaces:**
- Consumes: `hijriDate(date, adjustment, locale)` from `mobile/src/features/prayer/hijri.ts`.
- Produces:
  ```ts
  // api/hifz.ts
  export interface HifzProfile { since: string | null; daysTotal: number; days: Record<string, number>; chapters: { chapter: number; strength: 'firm' | 'steady' | 'revise' | null; memorized: number; learning: number; lastReviewedAt: string | null }[]; milestones: { key: string; earnedAt: string | null; have: number; need: number }[] }
  export const profileKey = (id: string | null) => ['hifz-profile', id];
  export function useHifzProfile(learnerId: string | null, month: MonthGrid | null): UseQueryResult<HifzProfile>;
  // parse.ts
  export function parseHifzProfile(json: unknown): HifzProfile;
  // hijriMonth.ts
  export interface MonthGrid { title: string; hijri: boolean; from: string; to: string; leading: number; days: { date: string; label: number }[] } // leading = blanks before day 1 in a Sa–Fr week
  export function monthGrid(today: Date): MonthGrid;
  export function hijriMonthLabel(iso: string): string | null; // "Rajab 1447", null when Intl fails
  ```
  `useSetAyahStatus` and `useReview` must also invalidate `profileKey`.

- [ ] **Step 1: Write failing tests**: `parseHifzProfile` maps snake_case and drops malformed rows; `monthGrid(new Date('2026-12-05'))` returns `hijri: true`, a title like `Jumada II 1448`, 29 or 30 days, `days[0].label === 1`, consecutive ISO dates, `leading` in 0–6 with Saturday = 0; with `Intl.DateTimeFormat` mocked to return NaN parts → `hijri: false`, title `December 2026`, 31 days (Review Focus 2); `hijriMonthLabel` returns `null` under the same mock.
- [ ] **Step 2: Run** `cd mobile && npx jest src/api/__tests__/parse.test.ts src/features/hifzProfile` — Expected: FAIL.
- [ ] **Step 3: Implement**. `monthGrid` walks back from `today` until `hijriDate(...).day === 1` (max 31 steps) and forward until the month number changes; any non-finite day → Gregorian fallback. Hook fetches `/v1/learners/${id}/hifz/profile?date=${localDate()}&from=${month.from}&to=${month.to}`, `enabled: !!learnerId && !!month`, `staleTime: LIVE_STALE_MS`.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): hifz profile data and safe Hijri month`.

### Task 5: Header, stats and mushaf shelf

**Files:**
- Create: `mobile/src/features/hifzProfile/ProfileHeader.tsx`, `StatRow.tsx`, `MushafShelf.tsx`
- Test: `mobile/src/features/hifzProfile/__tests__/header.test.tsx`

**Interfaces:**
- Consumes: `useSky()` / `SkyPanel` / `SkySection` from `mobile/src/features/orbits/SkyPage.tsx`; `JUZ_SIZES` from `mobile/src/features/progress/quranIndex.ts`; `HifzSummary` (`juzs: Record<number, {learning, memorized}>`).
- Produces:
  ```ts
  export function juzShares(summary: HifzSummary | undefined): { held: number; learning: number }[]; // 30 entries, 0..1, in ProfileHeader.tsx
  export function ProfileHeader(p: { name: string; since: string | null; summary: HifzSummary | undefined; onEdit(): void }): JSX.Element;
  export function StatRow(p: { ayat: number; surahs: number; juz: number; days: number }): JSX.Element;
  export function MushafShelf(p: { summary: HifzSummary | undefined; onOpenJuz(juz: number): void }): JSX.Element;
  ```
  Title rule (spec §2): name of the highest complete juz (`Juz ʿAmma` for 30, `Juz Tabārak` for 29, else `Juz N`) prefixed "Ḥāfiẓ of"; no title when none complete. Seal: "N of 30 juz". Ring: one SVG, 30 arcs, track + gold + accent.

- [ ] **Step 1: Write failing tests**: `juzShares` with juz 30 fully memorized (`JUZ_SIZES[29]`) → `held 1`; header shows `Ḥāfiẓ of Juz ʿAmma` and `1 of 30 juz`; empty summary → no title text, `0 of 30 juz`; shelf: first tap on spine `juz-29` shows caption naming Juz 29 and its state, second tap calls `onOpenJuz(29)`; every spine has an accessibilityLabel ("Juz 29, 18 of 99 ayat memorized" style counts, no percent).
- [ ] **Step 2: Run** `cd mobile && npx jest src/features/hifzProfile` — Expected: FAIL.
- [ ] **Step 3: Implement** the three components following the v3 mockup layout; strings via `copy`.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): profile header, stats and mushaf shelf`.

### Task 6: Milestones, month calendar, strength, target path, surah tabs

**Files:**
- Create: `mobile/src/features/hifzProfile/Milestones.tsx`, `MonthCalendar.tsx`, `StrengthBands.tsx`, `TargetPath.tsx`, `SurahTabs.tsx`
- Test: `mobile/src/features/hifzProfile/__tests__/sections.test.tsx`

**Interfaces:**
- Consumes: Task 4 `HifzProfile`, `MonthGrid`, `hijriMonthLabel`; `useTarget` / `targetLabel` from `mobile/src/api/hifz.ts`; `Chapter` (`versesCount`, names) from `useChapters()`; existing moon geometry guard pattern from `mobile/src/features/methods/PlanVisuals.tsx`.
- Produces:
  ```ts
  export function Milestones(p: { items: HifzProfile['milestones'] }): JSX.Element;
  export function MonthCalendar(p: { grid: MonthGrid; days: Record<string, number>; today: string }): JSX.Element; // fill: 0 none, 1–9 "a little", ≥10 "a full session"
  export function StrengthBands(p: { chapters: HifzProfile['chapters']; names: Record<number, string> }): JSX.Element;
  export function TargetPath(p: { learnerId: string }): JSX.Element; // "Change" → router.push('/memorize/plan'); no target → set-target card
  export function SurahTabs(p: { chapters: HifzProfile['chapters']; list: Chapter[]; today: string }): JSX.Element; // tabs Learning / Memorized / Fading(= strength 'revise')
  export function freshness(lastReviewedAt: string | null, today: string): number; // 1 today … 0.12 at ≥14 days, in SurahTabs.tsx
  ```

- [ ] **Step 1: Write failing tests**: milestone earned shows its Hijri month (or no date when `hijriMonthLabel` is null), next one has testID `milestone-next` and "9 of 30 ayat"; calendar renders `grid.days.length` cells with testIDs `day-<date>`, today has `accessibilityState.selected`, caption "<n> days with practice"; strength counts per band match input and lists at most 6 revise chips; `freshness(today, today) === 1`, `freshness(null, today) === 0.12`; Fading tab rows link to `/memorize/surah/<n>` and "Revise these now" pushes `/review`; with an empty profile every section shows its empty copy (Review Focus 1); no rendered text contains `%`.
- [ ] **Step 2: Run** `cd mobile && npx jest src/features/hifzProfile` — Expected: FAIL.
- [ ] **Step 3: Implement** per mockup v3; glow on calendar days only when the sky is dark; the surah list renders the first 40 rows as plain Views inside `SkyPage`'s scroll, then a "Show all" row that expands to the rest (no nested FlatList).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): profile milestones, calendar, strength, target and surahs`.

### Task 7: `HifzProfileScreen` and routes

**Files:**
- Create: `mobile/src/screens/practice/HifzProfileScreen.tsx`
- Modify: `mobile/app/memorize/index.tsx`, `mobile/app/hifz.tsx` (native branch renders `HifzProfileScreen`), `shared/strings/{en,ar,ha}.json`, `mobile/src/test-utils/copyFixtures.ts`
- Delete: `mobile/src/screens/practice/MemorizeWorkspaceNative.tsx` once nothing imports it
- Test: replace `mobile/__tests__/app/memorize.test.tsx` cases that used `MemorizeWorkspaceNative` with `HifzProfileScreen` cases

**Interfaces:**
- Consumes: everything above; `useMe`, `useActiveLearnerId`, `useHifzSummary`, `useChapters` from `mobile/src/api/queries.ts`; `SkyPage` from `mobile/src/features/orbits/SkyPage.tsx`; `ErrorCard`.
- Produces: `export function HifzProfileScreen(): JSX.Element`.

- [ ] **Step 1: Write failing screen tests** (mock `useHifzProfile`, `useHifzSummary`, `useTarget` like the current test mocks `../../src/api/hifz`): learner in progress renders name, `1 of 30 juz`, the calendar and `Memorized · 39`; brand-new learner renders without NaN text and shows empty copy; `me` error shows `ErrorCard`; no learner shows `copy.learnAddProfile`; edit button pushes `/account/profile`; back button leaves; 114 memorized chapters render 40 rows plus "Show all".
- [ ] **Step 2: Run** `cd mobile && npx jest __tests__/app/memorize.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** the screen: sections in spec order on `SkyPage`, `monthGrid(new Date())` computed plainly, stats from summary + `profile.daysTotal`; add strings, run `node shared/scripts/strings.mjs`, add copy fixtures; switch both routes; delete the old screen.
- [ ] **Step 4: Run** `cd mobile && npx jest && npx tsc --noEmit && npm run lint` — Expected: only the 6 known nowplaying failures; lint error count still 35.
- [ ] **Step 5: Commit** `feat(mobile): Your memorizing becomes the hifz profile`.

### Task 8: Verify and hand off

- [ ] **Step 1:** `cd server && npx vitest run && npx tsc --noEmit` — Expected: PASS (DB suites skip locally).
- [ ] **Step 2:** Start the API and Expo (`npx expo start --port 8082 --go --clear` from `mobile/`), screenshot the page in light and dark (playwright script in the scratchpad, or ask the user for phone screenshots) and compare with mockup v3.
- [ ] **Step 3:** Update `~/.claude/skills/jariya/handoff.md`.
