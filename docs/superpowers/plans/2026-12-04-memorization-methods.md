# Memorization Methods Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Learner learning new ayat can follow a guided method (3x3, Kuttab, or a repeat counter with resume), each made of listen, repeat and "test yourself" steps, and can make a weekday plan that splits a chosen range into daily portions of new ayat.

**Architecture:** Methods are data, not screens: `methods.ts` turns a method id and the ayat of today's portion into an ordered list of `MethodStep`s, tested as pure functions. A persisted zustand store (`methodProgress.ts`) remembers the step and repeat count per Learner so a session resumes where it stopped. A single `MethodSession` screen walks the steps: listen steps call the existing player with a custom range and repeat prefs from `audio/plan.ts`; repeat steps are a large tap counter; test steps mount `HifzTestSession` from the Hifz test plan. `weekdayPlan.ts` splits a range over chosen weekdays with string-date maths; the plan is stored locally per Learner.

**Tech Stack:** Expo SDK 58, React Native, expo-router, zustand + AsyncStorage persist, TanStack Query, Jest (`jest-expo`) + React Native Testing Library. ICU strings in `shared/strings/*.json`.

**Spec:** `docs/research/2026-12-04-quran-app-feature-gaps.md` row #3 and the approved brief. **Depends on** `docs/superpowers/plans/2026-12-04-hifz-test.md` (execute it first): uses `HifzTestSession`, `HideUnit`, `RevealMode`, `AyahTally`, `useSubmitTest`, `TestSummary`, `useTestPassage`, `useReciteReady`, `passageFromVerses`.

## Open questions

Each has a default this plan builds; method shapes are data in `methods.ts`, so changing them is a one-file edit.

1. **What exactly is "6446"?** Sources differ. *Default:* four stages per ayah — read looking 6 times, recite without looking 4 times, read looking 4 times, recite without looking 6 times — with a tap counter and resume. Confirm with the foundation's teachers.
2. **3x3 pairs.** *Default:* ayat a, b, c each alone (3 repeats), then pairs a+b and b+c (3 repeats each), then a+b+c (3 repeats), then test. Some teachers use a+b then a+b+c only.
3. **Kuttab chain.** *Default:* 5 ayat, each listened to and repeated 3 times, then a growing chain 1–2, 1–3, 1–4, 1–5 (once each), then test of all 5.
4. **Weekday plan storage.** *Default:* on the device only (like `dailySession.ts`). The server already has a memorization target (`useTarget`, weekly pace); syncing the plan between devices or showing it to a parent needs a server table — a follow-up.
5. **Does finishing a method change ayah status?** *Default:* finishing offers "Add to my memorizing" which sets the portion's ayat to Learning (`useSetAyahStatus`); the Hifz test summary's existing "Mark as memorized" handles Memorized. Nothing changes status silently.
6. **Missed plan days.** *Default:* the plan never shows "behind" or red. Unfinished portions roll forward: today's portion is the first portion not finished, and the end date moves. Recomputed, not stored as debt.
7. **Hausa and Arabic copy** need a native reader before release (`reviewed: false`).

## Global Constraints

- Change only `mobile/` and `shared/strings/`. No server change, no migration, no new dependency.
- Listening uses the existing `usePlayer().playChapter` with `bounds.custom` and `prefs` built by the existing `PlaybackPrefs` shape (`repeatAyah: 1|2|3|5`, `repeatRange: 1|2|3`); repeat counting during playback is done by `audio/plan.ts` `nextCursor`, not by new audio code. Reciter comes from `useReaderSettings` as in `features/review/ReviewCard.tsx`.
- Testing uses `HifzTestSession` unchanged; results reach Review only through `useSubmitTest` (which already skips non-Memorized ayat).
- Quran text shown exactly as the API returns it. Method screens show whole ayat via existing verse rendering; no splitting.
- Every visible string through `copy` (`mobile/src/copy.ts`) from `shared/strings/en.json` with `ha.json` and `ar.json`; shaped strings get fixtures in `mobile/src/test-utils/copyFixtures.ts`; run `cd shared && npm run gen`. Protected terms: ayah → "ay…", ayat → "ayoyi", surah → "sur…", "Hifz" kept. Method names are our own wording ("Three by three", "Kuttab way", "Count my repeats") — nothing copied from Tasmi or AlKetab.
- Domain words (CONTEXT.md): Learner, Hifz, Review, Learning/Memorized, Daily Portion, ayah/ayat. The weekday plan's daily chunk is a **Daily Portion of new ayat**.
- Gentle: no streak counter, score, points, hasanat, rank, or "behind"; completion text is calm ("Today's new ayat are done"). Haptics via `mobile/src/haptics.ts` only.
- Gate with `mobile/src/features/mvp.ts`: add `'memorizationMethods'` to `MvpFeature`; check `inMvp('memorizationMethods')` at every entry.
- Tests: `cd mobile && npx jest --ci <path>`; full `npm test && npm run typecheck && npm run lint`; strings `cd shared && npm test && npm run check`.

## Review Focus

- **Step generation correctness:** every method's steps cover each ayah of the portion, in mushaf order, with the counts in the open questions; portions shorter than the method's size (e.g. 2 ayat for 3x3, end of surah) still produce sensible steps.
- **Resume:** progress keyed by Learner + method + portion; a changed portion must not resume old counts; finishing clears it.
- **Date maths:** weekday split uses local `YYYY-MM-DD` strings (`localDate()`), no `Date` timezone drift; weeks with no chosen weekday cannot loop forever.
- **Player lifecycle:** listen steps stop playback when leaving the step or screen; a listen step never auto-advances past the portion.
- **Copy and tone** as in the Hifz test plan.

## File Structure

| File | Responsibility |
|---|---|
| `mobile/src/features/methods/methods.ts` (create) | `MethodId`, `MethodStep`, `buildSteps`, `METHOD_SIZE` |
| `mobile/src/features/methods/methodProgress.ts` (create) | persisted store: step index + count per Learner/method/portion |
| `mobile/src/features/methods/weekdayPlan.ts` (create) | `splitIntoPortions`, `portionDates`, `todaysPortion` |
| `mobile/src/features/methods/weekdayPlanStore.ts` (create) | persisted plan per Learner (`jariya.weekdayPlan`) + finished portions |
| `mobile/src/features/methods/listenPrefs.ts` (create) | `MethodStep` → `PlaybackPrefs` + `PlayBounds` |
| `mobile/src/features/methods/RepeatCounter.tsx` (create) | big tap target, count of target, undo |
| `mobile/src/features/methods/ListenStep.tsx` (create) | plays a step's ayat with repeats; play/pause; Next |
| `mobile/src/features/methods/MethodSession.tsx` (create) | walks steps, resumes, test stage, finish |
| `mobile/src/features/methods/MethodPicker.tsx` (create) | choose method with a one-line explanation of each |
| `mobile/src/features/methods/WeekdayPlanSetup.tsx` (create) | range, weekdays, ayat per day, preview of portions |
| `mobile/src/features/methods/TodayNewAyat.tsx` (create) | Memorize-tab card: today's portion or "Make a plan" |
| `mobile/app/memorize/method.tsx`, `mobile/app/memorize/plan.tsx` (create) | routes |
| `mobile/app/_layout.tsx` (modify) | `Stack.Screen` for both, `method` as `fullScreenModal`, `gestureEnabled: false` |
| `mobile/src/screens/practice/MemorizeTabNative.tsx`, `MemorizeTabSwift.tsx` (modify) | `TodayNewAyat` card / Swift row |
| `mobile/src/features/mvp.ts`, `shared/strings/{en,ha,ar}.json`, `mobile/src/copy.ts`, `mobile/src/test-utils/copyFixtures.ts` (modify) | flag and strings |

Tests in `mobile/src/features/methods/__tests__/` and `mobile/__tests__/app/memorize-method.test.tsx`, `memorize-plan.test.tsx`.

---

### Task 1: Method steps as data

**Files:**
- Create: `mobile/src/features/methods/methods.ts`
- Test: `mobile/src/features/methods/__tests__/methods.test.ts`

**Interfaces:**
```ts
export type MethodId = 'threeByThree' | 'kuttab' | 'counter';
export type StepKind = 'listen' | 'repeat' | 'test';
export interface MethodStep {
  kind: StepKind;
  verseKeys: string[];      // mushaf order, contiguous
  repeats: number;          // listen: plays of the range; repeat: taps to count; test: 1
  look: boolean;            // repeat steps: true = reading with the text shown, false = from memory (text hidden)
  stage: string;            // stable id for resume and tests, e.g. 'single:2:1', 'pair:1-2', 'chain:1-4', 'test'
}
export const METHOD_SIZE: Record<MethodId, number> = { threeByThree: 3, kuttab: 5, counter: 1 };
export function buildSteps(method: MethodId, verseKeys: readonly string[]): MethodStep[]
```
Rules (open questions 1–3): threeByThree — for each ayah: listen ×3, repeat ×3 looking; pairs of neighbours: repeat ×3 not looking; all: repeat ×3 not looking; then test of all. kuttab — for each ayah: listen ×3, repeat ×3 looking; chain 1–2 … 1–n repeat ×1 not looking; test. counter — for each ayah: repeat 6 looking, 4 not, 4 looking, 6 not; then test. Fewer ayat than `METHOD_SIZE` (end of surah) shrink pairs/chain naturally; one ayah → no pairs/chain; empty → `[]`.

- [ ] **Step 1: Write failing tests**: `3x3 on three ayat: singles, then pairs, then all, then test` (assert `stage` list exactly); `3x3 on two ayat has one pair and no "all"` ; `kuttab chains from the first ayah`; `counter is 6-4-4-6 per ayah with look alternating`; `every step's verseKeys are in mushaf order`; `the last step is always the test`; `no ayat gives no steps`.
- [ ] **Step 2: Run** `cd mobile && npx jest --ci src/features/methods` — fails (module missing).
- [ ] **Step 3: Implement** `methods.ts` as pure functions.
- [ ] **Step 4: Run** — passes.
- [ ] **Step 5: Commit** `git commit -m "Describe the memorization methods as lists of steps"`

### Task 2: Resume store

**Files:**
- Create: `mobile/src/features/methods/methodProgress.ts`
- Test: `mobile/src/features/methods/__tests__/methodProgress.test.ts`

**Interfaces:**
```ts
export interface MethodProgress { method: MethodId; portionKey: string; step: number; count: number; updatedOn: string }
export function portionKey(verseKeys: readonly string[]): string // `${first}-${last}`
interface MethodProgressState {
  byLearner: Record<string, MethodProgress | undefined>;
  resume: (learnerId: string, method: MethodId, portionKey: string) => { step: number; count: number }; // 0,0 if different method/portion
  setCount: (learnerId: string, method: MethodId, portionKey: string, step: number, count: number) => void;
  finish: (learnerId: string) => void;
}
export const useMethodProgress: UseBoundStore<StoreApi<MethodProgressState>> // persist name 'jariya.methods', AsyncStorage, like state/dailySession.ts
```
One in-progress method per Learner. `updatedOn` from `localDate()`.

- [ ] **Step 1: Write failing tests**: `resume returns zero for a new portion`; `resume returns the saved step and count`; `a different method or portion starts fresh`; `finish clears the learner's progress only`; `state survives rehydrate` (use the AsyncStorage jest mock as `dailySession` tests do).
- [ ] **Step 2: Run** `npx jest --ci src/features/methods/__tests__/methodProgress.test.ts` — fails.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — passes.
- [ ] **Step 5: Commit** `git commit -m "Remember where a Learner stopped in a memorization method"`

### Task 3: Weekday plan maths

**Files:**
- Create: `mobile/src/features/methods/weekdayPlan.ts`
- Test: `mobile/src/features/methods/__tests__/weekdayPlan.test.ts`

**Interfaces:**
```ts
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday
export interface WeekdayPlan { chapter: number; from: number; to: number; weekdays: Weekday[]; perDay: number; startOn: string; method: MethodId }
export interface PlanPortion { index: number; verseKeys: string[] }
export function splitIntoPortions(plan: Pick<WeekdayPlan, 'chapter' | 'from' | 'to' | 'perDay'>): PlanPortion[]
/** Next `count` plan dates from `fromDate` (inclusive) that fall on the chosen weekdays. [] when weekdays is empty. */
export function planDates(weekdays: readonly Weekday[], fromDate: string, count: number): string[]
/** First unfinished portion, if today is a plan day; otherwise null with the next plan date. Missed days roll forward (open question 6). */
export function todaysPortion(plan: WeekdayPlan, finished: ReadonlySet<number>, today: string): { portion: PlanPortion | null; nextOn: string | null; left: number }
export function addDays(date: string, n: number): string // UTC arithmetic on YYYY-MM-DD
export function weekdayOf(date: string): Weekday
```
`perDay` 1..10 (clamped to `MAX_PASSAGE_AYAT`); last portion may be shorter. A plan inside one surah only (pick surah, then ayat), matching the Hifz test setup.

- [ ] **Step 1: Write failing tests**: `splits 1–20 by 3 into 7 portions, last of 2`; `planDates picks only chosen weekdays across a month and a year end (2026-12-29 → 2027-01-05)`; `empty weekdays gives no dates and does not loop`; `todaysPortion on a plan day is the first unfinished one`; `on a non-plan day it returns the next plan date`; `a missed day rolls forward`; `all finished gives left 0`; `weekdayOf("2026-12-04") is 5`.
- [ ] **Step 2: Run** `npx jest --ci src/features/methods/__tests__/weekdayPlan.test.ts` — fails.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — passes.
- [ ] **Step 5: Commit** `git commit -m "Split a range of new ayat over chosen weekdays"`

### Task 4: Weekday plan store

**Files:**
- Create: `mobile/src/features/methods/weekdayPlanStore.ts`
- Test: `mobile/src/features/methods/__tests__/weekdayPlanStore.test.ts`

**Interfaces:**
```ts
interface PlanState {
  byLearner: Record<string, { plan: WeekdayPlan; finished: number[] } | undefined>;
  setPlan: (learnerId: string, plan: WeekdayPlan) => void; // replaces and clears finished
  finishPortion: (learnerId: string, index: number) => void; // idempotent
  clearPlan: (learnerId: string) => void;
}
export const useWeekdayPlan: UseBoundStore<StoreApi<PlanState>> // persist name 'jariya.weekdayPlan'
export function useTodaysPortion(learnerId: string | null, today?: string): ReturnType<typeof todaysPortion> | null
```

- [ ] **Step 1: Write failing tests**: `setPlan stores and clears finished`; `finishPortion twice keeps one entry`; `plans are per learner`; `useTodaysPortion reads today's portion`.
- [ ] **Step 2: Run** — fails.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — passes.
- [ ] **Step 5: Commit** `git commit -m "Keep each Learner's weekday plan on the device"`

### Task 5: Strings and flag

**Files:**
- Modify: `shared/strings/{en,ha,ar}.json`, `mobile/src/copy.ts`, `mobile/src/test-utils/copyFixtures.ts`, `mobile/src/features/mvp.ts`; regenerate `mobile/src/i18n/generated/**`
- Test: `mobile/src/__tests__/copy.golden.test.ts`, `mobile/src/i18n/__tests__/translations.test.ts`, `shared/scripts/strings.test.mjs`

**Strings (English, keys exact):** plain — `methodsTitle` "Learn new ayat", `methodThreeByThree` "Three by three", `methodThreeByThreeAbout` "Three ayat: each alone, then in pairs, then all together", `methodKuttab` "Kuttab way", `methodKuttabAbout` "Five ayat: each three times, then joined one by one", `methodCounter` "Count my repeats", `methodCounterAbout` "Read and recite each ayah many times, and pick up where you stopped", `methodListen` "Listen", `methodRepeatLooking` "Read it while looking", `methodRepeatMemory` "Say it without looking", `methodTapToCount` "Tap each time you finish", `methodUndo` "Undo", `methodNext` "Next", `methodResume` "Carry on where you stopped", `methodStartOver` "Start again", `methodTestStage` "Test yourself", `methodDone` "Today's new ayat are done", `methodAddToMemorizing` "Add to my memorizing", `planTitle` "My weekday plan", `planMake` "Make a plan", `planDays` "Which days?", `planPerDay` "New ayat each day", `planSave` "Save plan", `planRemove` "Remove plan", `planRestDay` "No new ayat today. Review is still here for you.", `planFinished` "You have reached the end of your plan.". Shaped — `methodCount(n, total)` "{n} of {total}", `methodStepOf(n, total)` "Step {n} of {total}", `planPortion(surah, from, to)` "{surah} {from}–{to}", `planNextOn(date)` "Next new ayat: {date}", `planPortionsLeft(n)` "{n, plural, one {# day left} other {# days left}}", `weekdayShort(day)` select over 0–6. Reuse `hifzTestRange`, `done`, `retry`, `errorMemorize`.

- [ ] **Step 1: Write failing test**: add the `shaped` entries to `copy.ts`; run `npx jest --ci src/__tests__/copy` — fails on missing keys.
- [ ] **Step 2: Add** JSON in en/ha/ar (Hausa drafts with protected terms), fixtures (`methodCount: [[1,3],[3,3]]`, `planPortionsLeft: [[1],[4]]`, `weekdayShort: [[0],[5]]`), `'memorizationMethods'` to `MvpFeature`.
- [ ] **Step 3: Run** `cd shared && npm run gen && npm test && npm run check` — passes.
- [ ] **Step 4: Run** `cd mobile && npx jest --ci src/__tests__/copy src/i18n -u`, then without `-u`; snapshot diff only new keys.
- [ ] **Step 5: Commit** `git commit -m "Add memorization method and weekday plan strings"`

### Task 6: Listen step

**Files:**
- Create: `mobile/src/features/methods/listenPrefs.ts`, `mobile/src/features/methods/ListenStep.tsx`
- Test: `mobile/src/features/methods/__tests__/listenPrefs.test.ts`, `__tests__/listenstep.test.tsx`

**Interfaces:**
```ts
/** One ayah: repeatAyah = repeats (rounded down to 1|2|3|5); several ayat: repeatAyah 1, repeatRange = repeats (1|2|3). autoAdvance false. */
export function listenPrefs(step: MethodStep, base: PlaybackPrefs): PlaybackPrefs
export function listenBounds(step: MethodStep): PlayBounds // custom range first..last key
export function ListenStep(p: { step: MethodStep; chapter: number; onNext: () => void }): JSX.Element
```
`ListenStep` loads audio with `useRecitation(reciterId, chapter, kind, source)` from `useReaderSettings`, calls `usePlayer.getState().playChapter(chapter, ayahs, step.verseKeys[0], { bounds: { custom: listenBounds(step) }, prefs: listenPrefs(step, base) })` on Play, shows the ayat text (whole verses from `useVerses`), and `stop()`s on unmount and on Next. Next is always enabled (a child may already know it).

- [ ] **Step 1: Write failing tests**: `one ayah ×3 sets repeatAyah 3`; `pair ×3 sets repeatRange 3`; `repeats 4 rounds down to 3`; `bounds cover first to last key`; `Play calls playChapter with the step's range`; `leaving the step stops the player` (mock `audio/player` as other tests do).
- [ ] **Step 2: Run** `npx jest --ci src/features/methods` — new tests fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — passes.
- [ ] **Step 5: Commit** `git commit -m "Play a method's listening step with the existing repeat settings"`

### Task 7: Repeat counter

**Files:**
- Create: `mobile/src/features/methods/RepeatCounter.tsx`
- Test: `mobile/src/features/methods/__tests__/repeatcounter.test.tsx`

**Interfaces:**
```ts
export function RepeatCounter(p: { step: MethodStep; count: number; onCount: (n: number) => void; onNext: () => void; verses: Verse[] }): JSX.Element
```
Shows the step's ayat when `look`, a covered card ("Say it without looking", with a hold-to-peek button) when not; a large circular tap target (min 96 pt, `accessibilityRole="button"`, label `copy.methodTapToCount`, value `methodCount(count, repeats)`); Undo; `haptics.tick()` per tap, `haptics.complete()` at target; Next appears at target (and stays available earlier as a quieter link). Counts never exceed `repeats`.

- [ ] **Step 1: Write failing tests**: `each tap calls onCount with count + 1`; `no tap past the target`; `undo goes down, not below 0`; `ayah text hidden when look is false, shown while peeking`; `Next is prominent once the target is reached`; `the counter announces "n of total"`.
- [ ] **Step 2: Run** — fails.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — passes.
- [ ] **Step 5: Commit** `git commit -m "Add a large repeat counter for memorization steps"`

### Task 8: Method session with resume and test stage

**Files:**
- Create: `mobile/src/features/methods/MethodSession.tsx`
- Test: `mobile/src/features/methods/__tests__/methodsession.test.tsx`

**Interfaces:**
```ts
export function MethodSession(p: { learnerId: string; method: MethodId; chapter: number; verseKeys: string[]; planPortion?: number; onClose: () => void }): JSX.Element
```
Builds steps with `buildSteps`; on mount reads `useMethodProgress.resume(...)` and, if step > 0 or count > 0, asks "Carry on where you stopped" / "Start again". Renders `ListenStep` / `RepeatCounter` / test stage; each count and step change goes to `setCount`. Test stage: `useTestPassage({ chapter, from, to })` → `HifzTestSession` with `unit: 'word'`, `reveal: useReciteReady() ? 'recite' : 'tap'` (the Learner can switch to tap) → `TestSummary` with `useSubmitTest`. Finish: `finish(learnerId)`, `finishPortion` when `planPortion` is set, "Add to my memorizing" (`useSetAyahStatus` → `learning`, only for ayat with no status), `methodDone` text, `haptics.complete()`. Header shows `methodStepOf(n, total)` — no score.

- [ ] **Step 1: Write failing tests**: `walks listen → repeat → test for one ayah of the counter method` (mock player, recite, api client); `saves count on each tap and resumes at the same step and count`; `Start again resets`; `test stage runs HifzTestSession on the portion and sends results via useSubmitTest`; `finishing marks the plan portion finished`; `Add to my memorizing sets only ayat with no status to Learning`; `no percentage or score text` (regex as in the Hifz test plan).
- [ ] **Step 2: Run** `npx jest --ci src/features/methods/__tests__/methodsession.test.tsx` — fails.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — passes.
- [ ] **Step 5: Commit** `git commit -m "Walk a memorization method step by step, with resume and a test at the end"`

### Task 9: Method picker and route

**Files:**
- Create: `mobile/src/features/methods/MethodPicker.tsx`, `mobile/app/memorize/method.tsx`
- Modify: `mobile/app/_layout.tsx`
- Test: `mobile/__tests__/app/memorize-method.test.tsx`

**Interfaces:**
```ts
// /memorize/method?chapter=&from=&to=&method=&portion=
export function MethodPicker(p: { chapter: number; from: number; onPick: (m: MethodId, verseKeys: string[]) => void }): JSX.Element
```
Without `method`, show the picker: three cards (name + about line); choosing a method takes `METHOD_SIZE` ayat from `from` (clamped to the surah's end via `useVerses`), or `from..to` when both are given. With all params, open `MethodSession` straight away. Register `Stack.Screen name="memorize/method"` as `fullScreenModal`, `gestureEnabled: false`. Redirect to `/memorize` when `!inMvp('memorizationMethods')`.

- [ ] **Step 1: Write failing tests**: `shows three methods with their explanations`; `choosing 3x3 at ayah 5 opens a session on 5–7`; `near the surah end the portion is shorter`; `params open the session directly`; `hidden when the flag is off`; render in `ha`: no English method strings.
- [ ] **Step 2: Run** `npx jest --ci __tests__/app/memorize-method.test.tsx` — fails.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — passes.
- [ ] **Step 5: Commit** `git commit -m "Add the Learn new ayat screen with three methods"`

### Task 10: Weekday plan setup and route

**Files:**
- Create: `mobile/src/features/methods/WeekdayPlanSetup.tsx`, `mobile/app/memorize/plan.tsx`
- Modify: `mobile/app/_layout.tsx`
- Test: `mobile/__tests__/app/memorize-plan.test.tsx`

**Interfaces:**
```ts
export function WeekdayPlanSetup(p: { initial: WeekdayPlan | null; onSave: (plan: WeekdayPlan) => void; onRemove: () => void }): JSX.Element
```
Pick surah (existing surah list from `useChapters`), From/To steppers, seven weekday toggles (`weekdayShort`, at least one required — Save disabled otherwise), ayat per day (1–10), method; a preview list of the first portions with dates (`planDates`, `planPortion`) and `planPortionsLeft`. Save → `setPlan` with `startOn: localDate()`, back to `/memorize`. Remove → confirm, `clearPlan`.

- [ ] **Step 1: Write failing tests**: `Save is disabled with no weekday`; `the preview shows portions on the chosen days`; `saving stores the plan for the active learner`; `editing an existing plan prefills it`; `Remove clears it`.
- [ ] **Step 2: Run** — fails.
- [ ] **Step 3: Implement**; register `Stack.Screen name="memorize/plan"`.
- [ ] **Step 4: Run** — passes.
- [ ] **Step 5: Commit** `git commit -m "Let a Learner plan new ayat on chosen weekdays"`

### Task 11: Today's new ayat on the Memorize tab

**Files:**
- Create: `mobile/src/features/methods/TodayNewAyat.tsx`
- Modify: `mobile/src/screens/practice/MemorizeTabNative.tsx`, `mobile/src/screens/practice/MemorizeTabSwift.tsx`
- Test: extend `mobile/__tests__/app/memorize.test.tsx`, `memorize-swift.test.tsx`; `mobile/src/features/methods/__tests__/todaynewayat.test.tsx`

**Interfaces:**
```ts
export function TodayNewAyat(p: { learnerId: string | null }): JSX.Element | null
```
States: no plan → card "Learn new ayat" with "Make a plan" link and a "Learn new ayat" button (picker without plan); plan day → `planPortion(surah, from, to)`, `planPortionsLeft`, Start → `/memorize/method?chapter&from&to&method&portion` (resume text if `useMethodProgress` has this portion); rest day → `planRestDay` + `planNextOn`; plan finished → `planFinished` + "Make a plan". Swift tab: a `TabRow` with the same title/subtitle pushing the same route. Hidden when `!inMvp('memorizationMethods')`.

- [ ] **Step 1: Write failing tests**: each of the four states; `Start opens the method route with the portion`; `shows resume text when a portion is in progress`; Swift row present and pushes; hidden behind the flag.
- [ ] **Step 2: Run** `npx jest --ci src/features/methods __tests__/app/memorize` — fails.
- [ ] **Step 3: Implement** and add to both tabs.
- [ ] **Step 4: Run** `npm test && npm run typecheck && npm run lint` and `cd shared && npm test && npm run check` — all pass.
- [ ] **Step 5: Commit** `git commit -m "Show today's new ayat on the Memorize tab"`

---

## Self-review

- Spec coverage: 3x3 (Task 1, open q 2), Kuttab (Task 1, open q 3), 6446-style counter with resume (Tasks 1, 2, 7, 8; open q 1), weekday plan split into daily portions (Tasks 3, 4, 10, 11), listening via existing repeat plan (Task 6), test stage via the Hifz test (Task 8), strings en/ha/ar (Task 5), gentle tone (Global Constraints; tests in Tasks 8, 11), MVP flag (Tasks 5, 9, 11). Ideas only — names and descriptions are our own.
- Hifz-test interfaces used exactly as declared there: `HifzTestSession({ passage, unit, reveal, onDone })`, `useTestPassage(range)`, `useSubmitTest(learnerId, tallies)`, `TestSummary`, `useReciteReady()`.
- Type consistency: `MethodStep.verseKeys` and `PlanPortion.verseKeys` are both mushaf-ordered `string[]`; `WeekdayPlan.method: MethodId`; `listenPrefs` returns the existing `PlaybackPrefs` union values only.
