# Lapis Redesign Stage 2: Daily Loop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Today, the Daily Portion sheet and the Done screen take the prototype's layout, so one thing leads the day: today's portion.

**Architecture:** The data hooks and `portionCard()` stay as they are; only what is drawn changes. Each Today card is a small RN component with a SwiftUI twin fed by the same hook, as the code does today. Nothing new is fetched from the server.

**Tech Stack:** Expo SDK 58, React Native 0.88, expo-router 58, `@expo/ui/swift-ui` on iOS tab screens, zustand, Jest 30 + React Native Testing Library 14.

**Spec:** prototype boards Main, Today2, Portion, Done at https://claude.ai/artifact/3BrboNaD6fRTwQDCSK62LP, and Stage 1 plan `docs/plans/2026-11-27-lapis-redesign-foundations.md` (stage table, "Existing features with no prototype board").

## Global Constraints

- Change `mobile/` and `shared/strings/` only. No server, no `app/` (Flutter) edits other than the ARB files `npm run gen` rewrites.
- Quran text is shown exactly as the API returns it (`Verse.textUthmani`): never cut, truncated, ellipsized or re-spelled. If it does not fit the rule in Task 1, it is not shown.
- Nothing invented: every number on screen comes from an existing hook. No card for a feature that does not exist yet (the prototype's "Recite it from memory" row waits for Stage 5).
- No new dependencies. No new server endpoints.
- New copy goes in `shared/strings/{en,ar,ha}.json`, generated with `npm run gen` and `npm run check` in `shared/`, read through `mobile/src/copy.ts`. Arabic and Hausa wording is flagged in the ledger for speaker review.
- Every screen that has a SwiftUI twin (`swiftUIScreens()`) changes in both; both get tests.
- Text contrast at least 4.5:1 in Lapis light and dark, including text on the hero gradient; honour Increase Contrast and `useGlassOn()`.
- Arabic uses `fontFamily: 'AmiriQuran'`, `writingDirection: 'rtl'`, `accessibilityLanguage="ar"`, line height at least 2.25 × font size.
- Text scales to `MAX_FONT_SCALE` (2) without clipping at 320 pt width.
- From `mobile/`: `npx jest --ci <path>`, `npm run typecheck`, `npm run lint`. The two tests already failing (`src/__tests__/config.test.ts`, "shows About & credits" in `__tests__/app/account.test.tsx`) are not this plan's.
- One commit per task, message as given.

## Decisions this plan makes (confirm or change before execution)

1. **Quick-actions strip removed from Today.** Lessons becomes the lesson card, Hifz is the Memorize tab, Qibla becomes a link on the prayer card.
2. **Week card and Memorize card removed from Today.** The week dots move into the portion hero's done state; the Memorize card is replaced by "Review and strengthen", shown only when reviews are due.
3. **Reading totals get a home on Today** (returning learners): three tiles, Streak / Ayat read / This week. They also stay on Done.
4. **Qur'an completion ring** (`features/progress/KhatmahRing.tsx`) stays unreachable until Stage 6 puts it on the profile.
5. **Reflection card stays** at the foot of Today; reflect step and session summary keep their layout (new colours only).
6. **Family river** (`RiverView`) stays for accounts with more than one learner.
7. **Done keeps the ripples** as its one motion moment; the prototype's numbered ayah markers are not built (they do not scale to 300 ayat).
8. **Go further on Done** lists the real steps (review, root, reflect) plus the next lesson as rows; no recite row.

## Review Focus

1. Portion in minutes, or a portion whose first ayah is long (2:282): the hero shows no Arabic line and no gap where it would be; nothing is truncated.
2. Offline or verse fetch fails: the hero still shows title, amount and its button; no spinner that never ends.
3. Font scale 2.0 at 320 pt, light and dark: hero amount, button label and the three stat tiles do not clip or overlap.
4. Guest, or learner with no Daily Portion: the hero is the "Set a Daily Portion" state; stats tiles and lesson card do not show zeros for someone who has not started.
5. All lessons complete, or lessons fail to load: no lesson card on Today and no lesson row on Done, not an empty card.

---

### Task 1: Portion hero

**Files:**
- Create: `mobile/src/features/today/PortionHero.tsx`, `mobile/src/features/today/usePortionHero.ts`, `mobile/src/screens/today/PortionHeroSwift.tsx`
- Delete after move: `mobile/src/features/river/YourStreamCard.tsx`, `mobile/src/screens/today/YourStreamSwift.tsx`
- Modify: `mobile/app/(tabs)/today.tsx`, `mobile/src/screens/today/TodaySwift.tsx` (swap the card only)
- Test: `mobile/src/features/today/__tests__/usePortionHero.test.tsx`, `mobile/src/features/today/__tests__/portionhero.test.tsx`, `mobile/__tests__/app/today.test.tsx`, `mobile/__tests__/app/today-swift.test.tsx`

**Interfaces:**
- Consumes: `useReadingStats` is in `mobile/src/api/reading.ts`, `useHifzDue` in `mobile/src/api/hifz.ts` (Task 3). `portionCard(state, chapters, lastReaderPath): PortionCard`, `useVerse(verseKey): VerseLookup`, `useDailyPortionHistory(learnerId, 7)`, `Drops`, palette `washes.progress`.
- Produces:
  - `usePortionHero(state: DailyPortionState | undefined, learnerId: string | null): PortionHeroView` where
    `PortionHeroView = { kind: 'loading' } | { kind: 'unset' } | { kind: 'open'; amount: string; arabic: string | null; title: string; detail: string | null; action: string; path: string; done: number; goal: number; unit: DailyPortionUnit } | { kind: 'done'; read: string; streak: string | null; detail: string | null; path: string }`
  - `PortionHero({ learnerId, state, error, onRetry, dueCount })` (same props as `YourStreamCard`, testID stays `your-stream`), `PortionHeroSwift` with the same props.
  - `HERO_ARABIC_MAX_WORDS = 10`.

Rules: `amount` = `copy.unitLabel`-based "7 ayat" from `goal`; `read` = `copy.portionReadToday(amountDone, unit)`; `streak` = `copy.streakDays(current)` or null when `showStats` is off; `arabic` = `verse.textUthmani` of `portion.keys[0]` only when the portion exists, the verse is loaded and it has at most `HERO_ARABIC_MAX_WORDS` words (count `verse.words` where `charType === 'word'`), else null. Open state: gradient `washes.progress`, text white in light and `#F1F2F8` in dark, eyebrow `copy.todayPortion`, amount (Fraunces-SemiBold 34), Arabic (AmiriQuran 26, lineHeight 60, centred), title, detail, filled button in `goldFaint`/`goldText`. Done state: card surface, `copy.doneToday`, `read`, `streak`, `Drops` for the week, `copy.keepReading`, plain `copy.changePortion`. Unset state as today. Increase Contrast: solid `washes.progress[0]`, no gradient.

- [ ] **Step 1: Write failing tests.** `usePortionHero.test.tsx`: 'gives the first ayah exactly as fetched when it is short' (1:1 fixture → `arabic === verse.textUthmani`), 'gives no Arabic for a long first ayah' (11 words → null), 'gives no Arabic for a minutes portion', 'gives no Arabic while the verse is missing or failed, and still an action', 'hides the streak when stats are off'. `portionhero.test.tsx`: 'open: amount, title and Start reading', 'done: Done today, read amount, week dots and Keep reading', 'unset: Set a Daily Portion opens the sheet', 'hero text passes 4.5:1 on both gradient stops, light and dark' (use `contrast` from `src/theme/contrast`), 'Arabic line has rtl direction, ar language and line height ≥ 2.25×', 'allows font scaling to 2 and wraps instead of clipping' (no `numberOfLines` on amount/title, `maxFontSizeMultiplier` ≤ 2).
- [ ] **Step 2:** `npx jest --ci src/features/today` → FAIL (modules missing).
- [ ] **Step 3:** Implement hook, RN hero, Swift hero (`linearGradient` background modifier); swap into both Today screens; update the two Today test files for the new card (existing portion-state cases keep their intent).
- [ ] **Step 4:** `npx jest --ci src/features/today src/features/river __tests__/app/today.test.tsx __tests__/app/today-swift.test.tsx` → PASS; `npm run typecheck` clean.
- [ ] **Step 5:** Commit `feat(mobile): today's portion leads Today as a hero card`.

### Task 2: Today header and prayer card link

**Files:**
- Modify: `mobile/src/features/today/TodayHeader.tsx`, `mobile/src/screens/today/TodayBarSwift.tsx`, `mobile/src/features/prayer/PrayerCard.tsx`, `mobile/src/features/prayer/PrayerCardSwift.tsx`, `shared/strings/{en,ar,ha}.json`, `mobile/src/copy.ts`
- Create: `mobile/src/features/today/dateLine.ts`
- Test: `mobile/src/features/today/__tests__/dateLine.test.ts`, `mobile/__tests__/app/today.test.tsx`, `mobile/__tests__/app/today-swift.test.tsx`, prayer card tests beside the card

**Interfaces:**
- Produces: `dateLine(date: Date, hijriFormatted: string | null, locale: string): string` → "Friday 27 November, 17 Jumada II 1448" (Gregorian part via `Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' })`; Hijri part is `usePrayerData().hijri.formatted` unchanged; without it, Gregorian only). New string `qiblaLink` ("Qibla").

Header: date line (muted, `scale.small`), then the greeting as the title (`copy.greeting(name)` / `copy.greetingNoName`, Fraunces-SemiBold 28). The time-of-day river title and the band line are removed from Today (`bands.ts` stays for other users). Streak pill removed (streak lives in the hero and tiles). Prayer card header gains a "Qibla" link → `router.navigate('/prayer/qibla')`, min touch target 44 pt.

- [ ] **Step 1: Failing tests.** `dateLine.test.ts`: 'joins the weekday date and the Hijri date', 'gives the weekday date alone when there is no Hijri date'. Today tests: 'greets the learner by name under the date', 'greets without a name for a guest', replace 'titles the river by the time of day' and the streak-chip cases. Prayer: 'Qibla link opens the Qibla screen' (both twins).
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** `npx jest --ci src/features/today src/features/prayer __tests__/app/today.test.tsx __tests__/app/today-swift.test.tsx` → PASS; in `shared/`: `npm run gen && npm run check`.
- [ ] **Step 5:** Commit `feat(mobile): Today opens with the date and a greeting; Qibla link on prayer times`.

### Task 3: Today cards and order

**Files:**
- Create: `mobile/src/features/today/StatTiles.tsx`, `mobile/src/features/today/NextLessonCard.tsx`, `mobile/src/features/today/ReviewCard.tsx`, `mobile/src/features/today/useTodayCards.ts`, `mobile/src/screens/today/TodayCardsSwift.tsx`
- Modify: `mobile/app/(tabs)/today.tsx`, `mobile/src/screens/today/TodaySwift.tsx`, `mobile/src/screens/today/cards.tsx` (drop `WeekLineSwift`, `MemorizeSwift`), `mobile/src/features/roots/RootOfTheDayCard.tsx` (string for "Explore"), strings + `copy.ts`
- Delete: `mobile/src/features/today/MemorizeCard.tsx`, `useMemorizeSummary.ts` if nothing else imports them; quick-actions strip (RN and Swift)
- Test: `mobile/src/features/today/__tests__/useTodayCards.test.tsx`, `mobile/__tests__/app/today.test.tsx`, `mobile/__tests__/app/today-swift.test.tsx`

**Interfaces:**
- Produces: `useTodayCards(learnerId: string | null, state: DailyPortionState | undefined): { stats: { streak: number; ayatRead: number; week: number } | null; lesson: { id: string; title: string; minutes: number; first: boolean } | null; reviewDue: number }`.
  - `stats` is null for guests, when there is no Daily Portion, when `showStats` is off, when `useReadingStats` has not loaded, or when `ayatRead === 0`.
  - `lesson` from `usePracticeLessons().nextLesson`; null while loading, on error, or when `allComplete`. `first` = it is `stage1-lesson-1`.
  - `reviewDue` from `useHifzDue(learnerId)`; card shown only when > 0, opens `/review`.
- New strings: `statStreak` "Streak", `statThisWeek` "This week", `daysCount` "{n, plural, one {# day} other {# days}}", `firstLessonCard` "Your first lesson, {min} minutes", `nextLessonCard` "Next lesson, {min} minutes", `reviewStrengthen` "Review and strengthen", `dueCount` "{n} due", `explore` "Explore".

Order on Today (both twins): PortionHero, guest nudge, StatTiles, PrayerCard, NextLessonCard (→ `/practice/lesson?id=<id>`), ReviewCard, RiverView (more than one learner), RootOfTheDayCard, guest account card, ReflectionCard. Section heading `copy.exploreReflect` and the ornament divider go.

- [ ] **Step 1: Failing tests.** Hook: 'no stats before the first ayah is read', 'no stats for a guest or with stats off', 'stats carry streak, ayat read and this week', 'no lesson when all are complete or lessons failed', 'marks the very first lesson', 'review due count comes from hifz due'. Screens (each twin): 'orders Today: portion, tiles, prayer times, lesson, review, root, reflection', 'has no quick-actions strip', 'lesson card opens that lesson', 'review card is absent with nothing due', 'tiles do not clip: three equal columns, minWidth 0, font scaling ≤ 2'.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement. **Step 4:** `npx jest --ci src/features/today src/features/roots __tests__/app/today.test.tsx __tests__/app/today-swift.test.tsx` → PASS; typecheck; `npm run gen && npm run check`.
- [ ] **Step 5:** Commit `feat(mobile): Today shows progress, the next lesson and reviews due`.

### Task 4: Daily Portion sheet

**Files:**
- Modify: `mobile/app/family/daily-goal.tsx`, strings + `copy.ts`
- Test: create `mobile/__tests__/app/daily-goal.test.tsx` (the sheet has no test file of its own today; `__tests__/app/today.test.tsx` only covers opening it)

Layout to the Portion board: sub-line `portionSubtitle` ("A small amount, every day", new string, my wording) under the title; labelled groups "Portion unit" (`portionUnit`, new), amount stepper with the amount at Fraunces-SemiBold 34 between 44 pt round buttons, `copy.startFrom` group; "Set a Daily Portion" as the filled Lapis button. Limits (300 / 40 / 120), default (5 ayat), auto-save and the surah list are untouched.

- [ ] **Step 1: Failing tests.** 'shows the sub-line and the Portion unit label', 'stepper buttons are at least 44 pt and labelled', 'still stops at 300 ayat, 40 pages, 120 minutes', 'hides Start from for minutes', 'amount does not clip at font scale 2'.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS + `npm run gen && npm run check`.
- [ ] **Step 5:** Commit `feat(mobile): Daily Portion sheet in the new layout`.

### Task 5: Done screen

**Files:**
- Modify: `mobile/app/done.tsx`, strings + `copy.ts`
- Create: `mobile/src/features/session/GoFurtherList.tsx`
- Test: `mobile/__tests__/app/done.test.tsx`, `mobile/__tests__/app/done-stack.test.tsx`, `mobile/src/features/session/__tests__/gofurtherlist.test.tsx`

**Interfaces:**
- Consumes: `useGoFurther(learnerId)`, `routeFor(kind)`, `useTodayCards(...).lesson` (Task 3).
- Produces: `GoFurtherList({ steps, lesson, onStep, onLesson })`: one row per real step (`copy.stepLabel[kind]`) and one lesson row (`copy.firstLessonCard` / `copy.nextLessonCard` + lesson title); renders nothing when both are empty. Pressing a step dismisses to Today and pushes `routeFor(kind)`; testID `go-further` kept.
- New string: `firstDay` "Your first day".

Layout: ripples, range line (`copy.readRange`), `copy.portionReadToday`, a "This week" card with `copy.firstDay` when `streak.current === 1` else `copy.streakDays`, `copy.longest` and `WeekDrops`; `ReadingTotals`; `copy.goFurther` heading + `GoFurtherList`; family line as today; `copy.done` filled, `copy.keepReading` plain.

- [ ] **Step 1: Failing tests.** 'says "Your first day" on day one and the streak after', 'lists each optional step as its own row', 'a step row opens that step', 'offers the next lesson', 'shows no Go further section when nothing is left and lessons are complete', 'never offers reciting aloud'. Keep loading, error and Keep reading cases.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** `npx jest --ci __tests__/app/done.test.tsx __tests__/app/done-stack.test.tsx src/features/session` → PASS.
- [ ] **Step 5:** Whole suite `npx jest --ci`, `npm run typecheck`, `npm run lint`: only the two known failures. Commit `feat(mobile): Done screen with the week and what to do next`.

---

## Not in this stage

- Reader, Listen, Tafsir, roots (Stage 3); Learn screens (Stage 4); Memorize and recite aloud (Stage 5); profile, settings, onboarding, completion ring (Stage 6).
- A device check. Stage 1's is still owed; this stage adds: hero gradient and Arabic line on a small Android phone, Today at large text, the Daily Portion stepper.
