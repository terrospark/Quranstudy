# Day Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the child-device Settings no-op, make every memorize session credit the Daily Portion, shorten sign-up to three screens, add morning/evening adhkar to the day (and optionally to a child's Quran Lock), and rewrite the English copy so it reads plainly.

**Architecture:** Server keeps the truth (new columns + one adhkar route; lock state reads them). Mobile changes are small, local edits: two toolbar buttons, one credit component, a new welcome "day" step, an adhkar row on Today, two toggles. Copy changes go through `shared/strings/en.json` and `npm run gen`.

**Tech Stack:** Node 22 + Fastify + zod + pg (server, vitest); Expo / React Native, expo-router, TanStack Query, zustand (mobile, jest-expo); Postgres migrations (supabase/).

**Spec:** `docs/superpowers/specs/2026-12-21-day-polish-design.md`

Worktree: `~/Documents/Jariya/Quranstudy-wt-day-polish`, branch `feat/day-polish` (off `integration/lock-and-portion-ways`).

## Global Constraints

- Quran text only from QF via the server; never type or generate Quran Arabic in code, strings or fixtures (store verse keys).
- Strings only via `shared/strings/*.json` + `cd shared && npm run gen`; never hand-edit `mobile/src/i18n/generated/catalog.ts`. Protected terms unchanged. ar/ha values left as they are.
- Migrations additive, one new file `supabase/migrations/20261221000001_day_polish_adhkar.sql`; server-only writes (no new client grants), same style as `20261220000003_daily_portion_memorize_finished.sql`.
- Child lock decisions stay on the server (`server/src/quranLock/state.ts` + routes); the phone's optimistic mark is a shortcut the server confirms.
- No analytics / tracking SDKs.
- Use CONTEXT.md vocabulary: Learner, Daily Portion, Review, Hifz, ayah/ayat.
- Copy rules: short, concrete; none of "journey", "gentle/gently", "blessed moment", "unlock" (as metaphor), "seamless", em-dash asides, cheerleading.
- Every task: server `npm run lint && npm run typecheck && npx vitest run <files>`; mobile `npm run typecheck && npx jest <files>`. DB test files run in one vitest process (parallel processes collide on `create database`): `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54329/postgres npx vitest run <db files>` (podman `jariya-testpg`).
- Commit style `feat(scope): …` / `fix(scope): …`, ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A memorize run done offline, then the app is killed before sync: the credit must still reach the server (outbox), and must not double-count on replay. → Task 2 test "credits once when the saved status flips twice".
2. Child lock with "Adhkar counts too" on: finishing the portion first must NOT open the phone's shield optimistically; finishing adhkar second must. → Task 6 tests.
3. A Learner who turns adhkar on after Isha sees no slot "now": the row must show the next slot, not vanish or show an error. → Task 7 test "after Isha shows tomorrow's morning adhkar".
4. Sign-in with an existing account after the new welcome: the account's own portion must win; the pending choice is dropped. → Task 8 test "existing settings win over the pending day".
5. A child device tapping any Settings/profile button lands on `/child-menu`, never a silent no-op. → Task 1 tests (3 buttons).

---

### Task 1: Child device Settings buttons (spec A)

**Files:**
- Modify: `mobile/src/screens/today/TodaySwift.tsx` (`SettingsToolbarButton`, ~L27-40)
- Modify: `mobile/src/ui/swift/SwiftScreen.tsx` (`ProfileToolbarButton`, ~L105-112)
- Modify: `mobile/src/features/prayer/PrayerCardSwift.tsx` (~L63), `mobile/src/features/prayer/PrayerCard.tsx` (~L47)
- Create: `mobile/src/ui/settingsHref.ts`
- Test: `mobile/src/ui/__tests__/settingsHref.test.ts`, `mobile/src/features/prayer/__tests__/prayerCardChild.test.tsx`

**Interfaces:**
- Produces: `settingsHref(isChild: boolean): '/child-menu' | '/settings'` in `mobile/src/ui/settingsHref.ts`. `ProfileButton.tsx:33` switches to it too.

- [ ] Step 1: tests — `settingsHref(true) === '/child-menu'`, `settingsHref(false) === '/settings'`; PrayerCard with `useIsChildDevice` mocked true: city text renders, no element with role button for the city row, pressing it does not call `router.navigate`.
- [ ] Step 2: run, expect FAIL (module missing).
- [ ] Step 3: implement; both toolbar buttons call `router.navigate(settingsHref(useIsChildDevice()))`; prayer city row becomes plain text when child.
- [ ] Step 4: run tests + `npm run typecheck`, expect PASS.
- [ ] Step 5: commit `fix(child): Settings and profile buttons open the child menu on a child's phone`.

### Task 2: Every memorize session credits the Daily Portion (spec B)

**Files:**
- Modify: `mobile/src/features/portion/ways.ts`
- Modify: `mobile/src/features/methods/DailyRun.tsx` (`DailyRunTicker`)
- Modify: `mobile/src/features/methods/MethodSession.tsx` (~L306)
- Test: `mobile/src/features/portion/__tests__/ways.test.ts`, `mobile/src/features/methods/__tests__/dailyrunticker.test.tsx`

**Interfaces:**
- Produces: `memorizeCreditKeys(slice: PortionSlice | null, runKeys: string[]): string[]` in `ways.ts` — keys of the run that are inside today's memorize slice and not yet ticked (reuses `pageTickKeys`); `[]` when no slice or none inside.
- Changes: `DailyRunTicker({ learnerId, keys, ready }: { learnerId: string; keys: string[]; ready: boolean })` — sends only when `ready` (the test is saved) and `memorizeCreditKeys(...)` is non-empty; sends at most once per mount; an empty result shows nothing (no error copy). Drops the "send the whole run" fallback added in the cross-check (keys outside the slice now send nothing).
- `MethodSession` renders `<DailyRunTicker learnerId keys ready={submit.status === 'saved'} />` in summary/done for every session, not only `daily`.

- [ ] Step 1: tests in `ways.test.ts`: run fully inside, untick → all keys; partly inside → only inside, unticked; fully outside → `[]`; slice null → `[]`. In `dailyrunticker.test.tsx`: "waits for the saved test" (ready false → no mutate); "credits a weekday-plan run that sits in today's slice" (daily not set, keys in slice → mutate with those keys, way 'memorize'); "a run outside today's slice sends nothing and says nothing" (no mutate, no `memorizeRunOutsidePortion` text); "credits once when the saved status flips twice" (rerender ready false→true→true → one mutate).
- [ ] Step 2: run, expect FAIL.
- [ ] Step 3: implement as in Interfaces; keep the 4xx refetch + `memorizeRunNotCounted` copy for a real server refusal.
- [ ] Step 4: run both files + `mobile/src/features/methods/__tests__` + typecheck, PASS.
- [ ] Step 5: commit `fix(memorize): every finished session credits today's portion once the test is saved`.

### Task 3: Adhkar on the server — migration, settings, day route (spec D)

**Files:**
- Create: `supabase/migrations/20261221000001_day_polish_adhkar.sql`
- Modify: `server/src/progress/routes.ts` (GET L257, PUT L638 + zod body ~L132, new POST after `/done`)
- Test: `server/test/progress/dailyPortionAdhkar.db.test.ts` (DB), `supabase/tests/database/day_polish_adhkar.test.sql`

**Interfaces:**
- Migration: `alter table public.daily_portion_settings add column include_adhkar boolean not null default false;` `alter table public.daily_portion_days add column adhkar_morning boolean not null default false, add column adhkar_evening boolean not null default false;` `alter table public.quran_lock_settings add column require_adhkar boolean not null default false;` No new grants.
- GET `/learners/:id/daily-portion`: `settings.include_adhkar` (bool), `today.adhkar_morning`, `today.adhkar_evening` (bool, false when no day row).
- PUT body: `include_adhkar: z.boolean().optional()`; omitted keeps the stored value.
- New `POST /learners/:id/daily-portion/adhkar` body `{ slot: 'morning'|'evening', date: 'YYYY-MM-DD', request_id: uuid }` → upsert `daily_portion_days (learner_id, local_date)` setting the slot column true (never false); does not touch `completed`; replay-safe via the same `request_id` ledger `/done` uses; returns the same shape as GET. 404 for a learner the caller can't see (RLS), 400 for a bad slot/date, date more than 1 day from the server's today in the portion zone → 400 `bad_date` (same rule as `/done`).

- [ ] Step 1: DB tests: "include_adhkar defaults off and saves"; "marking morning adhkar sets only morning"; "marking twice is harmless (same request_id and new request_id)"; "adhkar does not complete the day"; "another family's learner gets 404"; SQL test: the four columns exist with default false, and a signed-in Learner cannot update `quran_lock_settings.require_adhkar` directly (mirror the existing `daily_portion_ways` SQL test).
- [ ] Step 2: run, FAIL.
- [ ] Step 3: implement migration + routes.
- [ ] Step 4: run DB tests in one process + full server `npm test`, lint, typecheck; SQL tests via `SHIM=1 ./supabase/run-tests.sh` or `podman exec -i jariya-testpg psql`.
- [ ] Step 5: commit `feat(portion): record morning and evening adhkar on the day`.

### Task 4: Child lock "Adhkar counts too" on the server (spec D)

**Files:**
- Modify: `server/src/quranLock/state.ts`, `server/src/quranLock/settingsInput.ts` (`putBody`), `server/src/quranLock/routes.ts` (settings GET ~L96/137, PUT upsert ~L335, child state ~L463-518)
- Test: `server/test/quranLock/state.test.ts` (or existing state file), `server/test/quranLock/settingsInput.test.ts`, `server/test/quranLock/state-route.test.ts`

**Interfaces:**
- Produces: `dayCountsForLock(day: { completed: boolean; adhkar_morning: boolean; adhkar_evening: boolean } | undefined, requireAdhkar: boolean): boolean` in `state.ts` = `!!day?.completed && (!requireAdhkar || day.adhkar_morning || day.adhkar_evening)`.
- `putBody` gains `requireAdhkar: z.boolean()` (partial); settings GET returns `requireAdhkar`; child state response gains `requireAdhkar: boolean` and `adhkarDone: boolean`; `doneToday` uses `dayCountsForLock`.

- [ ] Step 1: tests: pure — portion done, adhkar off → true; portion done, require on, none → false; morning only → true; evening only → true; adhkar done, portion not → false. Route — PUT `{requireAdhkar:true}` persists and GET shows it; child state with require on + completed day + no adhkar → `locked: true, doneToday: false`; after POST adhkar evening → `doneToday: true`.
- [ ] Step 2–4: fail, implement, pass (server suite + lint + typecheck).
- [ ] Step 5: commit `feat(quran-lock): a parent can require the day's adhkar before a child's lock opens`.

### Task 5: Mobile API for adhkar (spec D)

**Files:**
- Modify: `mobile/src/api/types.ts` (`DailyPortionSettings.includeAdhkar: boolean`, `DailyPortionToday.adhkarMorning/adhkarEvening: boolean`), `mobile/src/api/parse.ts` (missing → false), `mobile/src/api/family.ts` (`DailyPortionInput.includeAdhkar?: boolean` → `include_adhkar`), `mobile/src/sync/outbox.ts` (`'daily_portion_adhkar'`), `mobile/src/api/queries.ts`
- Modify: `mobile/src/api/quranLock.ts` (settings `requireAdhkar`, input `requireAdhkar?`), `mobile/src/features/quranLock/child/model.ts` (`requireAdhkar`, `adhkarDone`, missing → false)
- Test: `mobile/src/api/__tests__/parse.test.ts`, `mobile/src/api/__tests__/markAdhkar.test.tsx`, `mobile/src/features/quranLock/child/__tests__/model.test.ts`

**Interfaces:**
- Produces: `useMarkAdhkar(learnerId: string | null)` → mutation `(slot: 'morning' | 'evening') => Promise<void>`; date from `doneDate(qc, learnerId)`; goes through `writeOrQueue({ type: 'daily_portion_adhkar', ... })`; optimistic cache set of `today.adhkarMorning|adhkarEvening`.
- Produces: `adhkarSlotFor(chapterId: number, slot: string | null): 'morning' | 'evening' | null` in `mobile/src/features/adhkar/logic.ts` (chapter 27 morning/evening only).

- [ ] Step 1: tests: parse defaults; `useMarkAdhkar('morning')` posts `{slot:'morning', date, request_id}` and sets the cache; offline → queued with type `daily_portion_adhkar`; `adhkarSlotFor(27,'morning')==='morning'`, `adhkarSlotFor(1,'morning')===null`; child model parses `requireAdhkar`.
- [ ] Step 2–4: fail, implement, pass.
- [ ] Step 5: commit `feat(mobile): adhkar day marks in the API layer`.

### Task 6: Adhkar marks reach the day and the child lock (spec D)

**Files:**
- Modify: `mobile/app/adhkar/[id].tsx` (when `closing` becomes true), `mobile/src/features/quranLock/child/bridge.ts`, `mobile/src/features/quranLock/child/syncChild.ts`, `mobile/src/api/queries.ts` (`useMarkDone` L~514, `useMarkAdhkar`)
- Test: `mobile/src/features/quranLock/child/__tests__/bridge.test.ts`, `mobile/src/api/__tests__/queries.test.tsx`, `mobile/app/adhkar/__tests__/closingMark.test.tsx`

**Interfaces:**
- `CHILD_REQUIRE_ADHKAR_KEY = 'jariya.quranLockChild.require-adhkar'`; `syncChild` stores `state.requireAdhkar` there.
- `markChildLockDone(learnerId, now = new Date(), opts: { adhkarDone?: boolean } = {})` — when the stored flag is on and `!opts.adhkarDone`, does nothing.
- `useMarkDone` passes `adhkarDone: today.adhkarMorning || today.adhkarEvening` from the cache; `useMarkAdhkar` on success calls `markChildLockDone(learnerId, now, { adhkarDone: true })` only if the cached `today.completed`.
- Adhkar screen: on first `closing` for a slot where `adhkarSlotFor(chapter.id, slot)` is non-null and the active Learner exists → `markAdhkar.mutate(slot)` once per mount.

- [ ] Step 1: tests: flag on + portion done → native `markDoneToday` not called; flag on + adhkar then portion → called once; flag off unchanged; adhkar screen reaching closing for chapter 27 morning mutates once, chapter 1 never.
- [ ] Step 2–4: fail, implement, pass (+ existing `queries.test.tsx` "both iPhone locks open on a memorize finish" still passes).
- [ ] Step 5: commit `feat(adhkar): finishing morning or evening adhkar marks the day`.

### Task 7: Adhkar on Today, portion page, Settings; parent toggle (spec D)

**Files:**
- Create: `mobile/src/features/today/AdhkarStep.tsx`, `mobile/src/features/today/adhkarStep.ts`
- Modify: `mobile/src/screens/today/cards.tsx` (render under the portion card when `includeAdhkar`), `mobile/src/features/portion/PortionPage.tsx` (switch), Settings > Reminders screen beside the adhkar-of-the-day reminder (find with `grep -rn adhkarOfDay mobile/app/settings*`), `mobile/app/family/quran-lock.tsx` (switch "Adhkar counts too" → PUT `requireAdhkar`), `shared/strings/en.json` (new keys in English only; ar/ha may lack them, the generator only reports coverage)
- Test: `mobile/src/features/today/__tests__/adhkarStep.test.ts`, `mobile/src/features/today/__tests__/AdhkarStep.test.tsx`, parent page test beside existing quran-lock page tests

**Interfaces:**
- Produces: `adhkarStepState(now: Date, prayer: PrayerTimes | null, today: { adhkarMorning: boolean; adhkarEvening: boolean }): { slot: 'morning' | 'evening'; due: boolean; done: boolean; tomorrow: boolean }` using `slotByClock` windows from `mobile/src/features/adhkar/logic.ts`; between Dhuhr and Asr shows evening as upcoming (`due:false`); after Isha shows morning with `tomorrow:true`. No prayer times → morning before 12:00, evening after.
- Row taps go to `/adhkar/27?slot=<slot>`.

- [ ] Step 1: tests: before Fajr → morning upcoming; 08:00 → morning due; morning done → tick; 13:00 → evening upcoming; after Isha shows tomorrow's morning adhkar; null prayer fallback; row hidden when `includeAdhkar` false; parent switch sends `{ requireAdhkar: true }`.
- [ ] Step 2–4: fail, implement, `cd shared && npm run gen && npm run check && npm test`, pass.
- [ ] Step 5: commit `feat(today): morning and evening adhkar as part of the day`.

### Task 8: Sign-up in three screens (spec C)

**Files:**
- Create: `mobile/src/features/onboarding/DayStep.tsx`, `mobile/src/features/onboarding/dayChoice.ts`
- Modify: `mobile/app/welcome.tsx` (`type Step = 'who' | 'level' | 'day' | 'start'`; drop `look` and `portion`), `mobile/src/features/onboarding/portionChoice.ts` (pending becomes a `DayChoice`, store version 2, v1 values migrate to `{ ways: 'read', unit, amount, includeAdhkar: false }`), `mobile/src/features/onboarding/usePendingPortion.ts`, `mobile/src/state/welcome.ts` (`fresh: boolean`, set by `complete`)
- Test: `mobile/src/features/onboarding/__tests__/dayChoice.test.ts`, `mobile/src/features/onboarding/__tests__/usePendingPortion.test.tsx`, `mobile/app/__tests__/welcome.test.tsx` (update)

**Interfaces:**
- Produces: `type DayPreset = 'read' | 'memorize' | 'both'`; `DayChoice { ways: PortionWays; unit: DailyPortionUnit; amount: number; memorizeUnit: MemorizeUnit | null; memorizeAmount: number | null; includeAdhkar: boolean }`; `dayChoiceFor(preset: DayPreset, includeAdhkar: boolean): DayChoice` — read → `{ways:'read', unit:'pages', amount:1, memorize null}`; memorize → `{ways:'memorize', unit:'ayahs', amount:5, memorizeUnit:'ayahs', memorizeAmount:3}`; both → `{ways:'either', unit:'pages', amount:1, memorizeUnit:'ayahs', memorizeAmount:3}` (server constraint needs `memorize_*` for memorize/either). `dayInput(choice: DayChoice, timezone: string): DailyPortionInput`. `goalFor(preset: DayPreset | null, level: ArabicLevel | null): Goal` — beginner → `learn_to_read`; memorize/both → `memorize`; else `daily_reading`.
- `useWelcome` stores `preset: DayPreset | null` and `fresh: boolean`.
- DayStep: three cards (Read / Memorize / Both, each showing its preset), a "Change" link to `/family/daily-goal` only when signed in, and one switch "Morning and evening adhkar".

- [ ] Step 1: tests: `dayChoiceFor` values above; `dayInput` maps every field; v1 persisted `{unit:'ayahs',amount:7}` migrates to read with 7 ayat; `goalFor` table; "existing settings win over the pending day" (current settings present → pending cleared, no PUT); pending day saved with ways/memorize/include_adhkar once; welcome goes who → level → day → start, no look/portion screens.
- [ ] Step 2–4: fail, implement, pass.
- [ ] Step 5: commit `feat(welcome): three-screen sign-up — Arabic level, your day, start`.

### Task 9: Profile without the goal question (spec C)

**Files:**
- Modify: `mobile/src/features/family/CreateProfileForm.tsx` (`type Step = 'name' | 'begin'`; remove `GOAL_CARDS`; goal = `goalFor(useWelcome.preset, useWelcome.level)`; after create `router.replace('/today')` — no push to `/family/daily-goal`; parent-only still pushes `/family/add`), `shared/strings/en.json` (move the form's hard-coded English)
- Test: `mobile/src/features/family/__tests__/CreateProfileForm.test.tsx`

- [ ] Step 1: tests: no goal screen; create posts the derived goal (memorize preset → `memorize`); lands on Today; parent-only goes to add a child.
- [ ] Step 2–4: fail, implement, `npm run gen`, pass.
- [ ] Step 5: commit `feat(profile): name and age only; the goal comes from the welcome`.

### Task 10: "Make it yours" card (spec C)

**Files:**
- Create: `mobile/src/features/today/MakeItYoursCard.tsx`, `mobile/src/features/today/makeItYours.ts`
- Modify: `mobile/src/screens/today/cards.tsx`, `mobile/src/state/welcome.ts` (`lookDismissed: boolean`, `dismissLook()`)
- Test: `mobile/src/features/today/__tests__/makeItYours.test.ts`

**Interfaces:**
- Produces: `showMakeItYours(s: { fresh: boolean; lookDismissed: boolean; isChild: boolean; dayCompleted: boolean }): boolean` = `fresh && !lookDismissed && !isChild && dayCompleted`.
- Card reuses `LookStep` from `mobile/src/features/onboarding/LookStep.tsx` plus the display switches from `PortionStep`, with a Done button calling `dismissLook()`.

- [ ] Step 1: tests: truth table of `showMakeItYours` (child false, not fresh false, dismissed false, day open false).
- [ ] Step 2–4: fail, implement, pass.
- [ ] Step 5: commit `feat(today): look settings in a one-time card after the first finished day`.

### Task 11: Copy pass (spec E)

**Files:**
- Modify: `shared/strings/en.json` (all English values), hard-coded English in files touched by Tasks 1–10, `mobile/src/__tests__/copy.golden.test.ts` snapshot
- Create: `shared/scripts/plainCopy.test.mjs` (picked up by `node --test scripts/*.test.mjs`)

- [ ] Step 1: test: no `en.json` value matches `/\bjourney\b|\bgentl(e|y)\b|blessed moment|\bunlocks?\b|seamless|—/i` (allowlist only for keys whose value is a protected term or a source citation; list them in the test).
- [ ] Step 2: run, FAIL with the current offenders.
- [ ] Step 3: rewrite values (short, concrete, same placeholders `{…}` and plural forms); `cd shared && npm run gen`.
- [ ] Step 4: `cd shared && npm run check && npm test`; mobile `npx jest src/__tests__/copy.golden.test.ts -u` then review the snapshot diff by eye; typecheck.
- [ ] Step 5: commit `chore(copy): plain English across the app`.

### Task 12: Bug audit (spec F)

- [ ] Step 1: review `git diff main...HEAD` (server, mobile, lock, migrations) with three independent reviewers (server+DB, mobile day/portion/welcome, lock+adhkar); each finding needs file:line + a failing scenario.
- [ ] Step 2: confirm each finding by reading the code or a failing test; drop unconfirmed ones into a list for the founder.
- [ ] Step 3: per confirmed finding: failing test → fix → pass → commit `fix(<scope>): …`.
- [ ] Step 4: full checks: server lint/typecheck/`npm test` with DB; mobile typecheck, lint, `npx jest --changedSince origin/main` (pre-existing failures on main noted: 12 reader, 6 memorize); shared check/test.
- [ ] Step 5: update `~/.claude/skills/jariya/handoff.md`.
