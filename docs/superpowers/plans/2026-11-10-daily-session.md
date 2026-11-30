# Guided Daily Session Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Today gets one "Start today's session" button. It runs the reading portion, any due reviews, a root from a word just read, and the day's reflection, then finishes on the celebration or a summary. Each step can be skipped, and a session can be resumed until midnight.

**Architecture:**
- A persisted per-learner, per-day session store plus pure helpers decide the steps and the next route.
- A shared `SessionBar` overlays the existing reader and review screens.
- Three small new routes cover the root, reflect and summary steps.
- There are no server changes.

**Tech Stack:** Expo SDK 58, expo-router, zustand (persisted with AsyncStorage), TanStack Query, jest-expo + RNTL v14.

**Spec:** `docs/superpowers/specs/2026-11-10-daily-session-design.md`

## Global Constraints

**Platform and display**
- Expo Go only.
- Design tokens from `useJariya()` only; no hard-coded colours.
- Contrast is at least 4.5:1 for text and 3:1 for UI.
- No spinners. Loading uses `Shimmer`. Every screen has an `ErrorCard` with retry, except the root step, which moves on silently (spec §6).
- Quran text never animates, blurs or glows. The tinted word is a static background.
- Reduce Motion is respected. The Next button fade is instant under it.

**Copy**
- All copy lives in `mobile/src/copy.ts`.
- No copy says "daily portion".

**Formatting**
- Never run `prettier --write` on existing files in `mobile/`.
- New files may use `npx prettier --single-quote --print-width 110 --trailing-comma all`.

**Tests and commits**
- Tests use `src/test-utils/waitFor.ts`, and jest runs with `--forceExit`.
- Commit with `git -c user.name=terrospark -c user.email=123837678+terrospark@users.noreply.github.com commit`. The message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Never stage `supabase/config.toml`.

## Review Focus

1. **Midnight.** A session started yesterday must not resume today. Today shows "Start" again and the bar disappears. Task 1 tests this with a session dated yesterday.
2. **Learner switch mid-session.** Each learner has their own session, so the bar and Today button follow the active learner. Tasks 1 and 6 test this.
3. **A portion already complete at start.** The read step is done at once, so Next shows and Start doesn't strand the user in the reader. Task 3 tests this.
4. **Leaving a step with the system Back gesture.** The next step is not marked done, and Today shows "Continue · step N of M". Task 6 tests this.
5. **A review quit before finishing.** The review step stays to-do, and only finishing the summary completes it. Task 4 tests this.

---

### Task 1: Session store and pure helpers

**Files:**
- Create: `mobile/src/state/session.ts`, `mobile/src/features/session/steps.ts`
- Modify: `mobile/src/state/reset.ts`, so that `resetSignedOutState` also calls `useSession.getState().clear()`
- Test: `mobile/src/features/session/__tests__/session.test.ts`

**Interfaces:**
- Produces, in `session.ts`:
  - `type StepKind = 'read' | 'review' | 'root' | 'reflect'`
  - `type StepState = 'todo' | 'done' | 'skipped'`
  - `type Session = { date: string; steps: { kind: StepKind; state: StepState }[] }`
  - `useSession`, a zustand store persisted under the AsyncStorage key `jariya.session`, with state `{ byLearner: Record<string, Session> }` and these actions:
    - `sessionFor(learnerId: string | null, date: string): Session | null`. It returns null when the learner id is null or when the stored date differs.
    - `start(learnerId: string, date: string, kinds: StepKind[]): void`
    - `complete(learnerId: string, kind: StepKind): void`
    - `skip(learnerId: string, kind: StepKind): void`
    - `clear(): void`
  - `currentStep(s: Session): { kind: StepKind; index: number } | null`, which returns the first `todo` step or null.
  - `isFinished(s: Session): boolean`
- Produces, in `steps.ts`:
  - `buildSteps(ctx: { dueCount: number; rootsAvailable: boolean }): StepKind[]`. Its order is read, review, root, reflect; `review` is left out when `dueCount === 0`, and `root` is left out when `!rootsAvailable`.
  - `readStart(portion: DailyPortionSlice | null, lastReaderPath: string | null): string`. It returns a reader route:
    - with a portion, `/reader/C?verse=V` for the first key not in `done`, or for `keys[0]` when everything is done;
    - otherwise `lastReaderPath`;
    - otherwise `/reader/1`.
  - `routeFor(kind: StepKind, readRoute: string): string`. The routes are: read → readRoute, review → `/review`, root → `/session/root`, reflect → `/session/reflect`.

- [ ] **Step 1: Write the failing tests.**
  - `it('builds read, review, root, reflect and drops empty ones')`:
    - `buildSteps({dueCount: 3, rootsAvailable: true})` gives all four;
    - `{0, true}` drops review;
    - `{2, false}` drops root.
  - `it('start, complete, skip move the current step; finished when none todo')`.
  - `it('a session from another date counts as none')` covers Review Focus 1.
  - `it('keeps each learner separate')` covers Review Focus 2.
  - `it('readStart picks the first open portion ayah, else all-done first key, else Continue, else Al-Fatiha')`. With keys `['67:1','67:2','67:3']` and done `['67:1']`, it gives `/reader/67?verse=2`.
  - `it('routeFor maps each step')`.
  - `it('sign-out clears sessions')` calls `resetSignedOutState()` and then expects `useSession.getState().byLearner` to equal `{}`.
- [ ] **Step 2: Run** `cd mobile && npx jest src/features/session --forceExit`. Expected: FAIL, because the modules are missing.
- [ ] **Step 3: Implement** the two modules and the reset line.
- [ ] **Step 4: Run** the tests, then `npx tsc --noEmit`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): daily session store and step helpers`.

### Task 2: Root pick for the root step

**Files:**
- Create: `mobile/src/features/session/rootPick.ts`
- Test: `mobile/src/features/session/__tests__/rootpick.test.ts`

**Interfaces:**
- Consumes: `WordRoot` and `useAyahRoots` from `src/api/roots.ts`.
- Produces:
  - `pickRootWord(words: WordRoot[], min = 3): WordRoot | null`. It returns the word whose `root.occurrences` is highest, among those with `occurrences >= min`. On a tie it takes the first in the given order. With no candidate it returns null.
  - `useSessionRoot(portion: DailyPortionSlice | null): { word: WordRoot | null; verseKey: string | null; isPending: boolean; unavailable: boolean }`.
    - It runs `useAyahRoots` on the first up to 10 keys of `portion.keys`, using `useQueries` with the same keys and query function as `useAyahRoots`. It flattens the results in key order and picks a word.
    - `unavailable` is true when every query errored, or when there is no candidate.
    - Without a portion, it uses `useRootOfTheDay(chapterOfPath(lastReaderPath), localDate())`. That gives the first word's location, with `verseKey` taken from the location.

- [ ] **Step 1: Write the failing tests.**
  - `it('picks the most frequent root at or above 3 occurrences')`.
  - `it('breaks ties by order')`.
  - `it('returns null when no root has 3 occurrences')`.
  - `it('ignores words without a root')`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the module.
- [ ] **Step 4: Run** them. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): pick the session's root from the words just read`.

### Task 3: Session bar and the read step

**Files:**
- Create: `mobile/src/features/session/SessionBar.tsx`, `mobile/src/features/session/navigate.ts`
- Modify: `mobile/src/features/reader/ReaderScreen.tsx`. Render `<SessionBar step="read" chapter={chapter} />` directly under the fixed header, and pad the list's top by the bar's height when it is shown.
- Modify: `mobile/src/copy.ts`
- Test: `mobile/src/features/session/__tests__/sessionbar.test.tsx`

**Interfaces:**
- Consumes: Task 1, plus `useActiveLearnerId`, `useDailyPortion`, `useHifzDue`, `localDate` and `useCelebration`.
- Produces:
  - `goNext(learnerId: string, date: string, ctx: { readRoute: string; goalMet: boolean }): void`.
    - It replaces the current screen with `routeFor(currentStep.kind)`.
    - When the session is finished, it goes to `/done` if `goalMet && useCelebration.getState().shouldShow(learnerId, date)`, and otherwise to `/session/summary`.
    - It always uses `router.replace`.
  - `SessionBar` props are `{ step: StepKind; chapter?: number }`. It renders nothing unless the active learner's session for today has `currentStep.kind === step`.
- Copy:
  - `copy.sessionStep(i, n, label)` gives `Step ${i} of ${n} · ${label}`;
  - `copy.stepLabel` is `{ read: 'Read', review: 'Review', root: 'Root of the day', reflect: 'Reflect' }`;
  - `copy.readCount(done, total)` gives `Read ${done} of ${total}`;
  - `copy.skip` is `'Skip'`;
  - `copy.nextStep(label)` gives `Next: ${label}`;
  - `copy.finish` is `'Finish'`.
- **Read-step rule.** When the bar sees `portion.remaining === 0`, it calls `complete(learnerId, 'read')` once, and the Next button then shows. With no portion (no daily goal), it shows Next from the start, and tapping Next completes read.

- [ ] **Step 1: Write the failing tests.**
  - `it('shows nothing without a session or on another step')`.
  - `it('shows "Step 1 of 4 · Read" and "Read 6 of 10"')`.
  - `it('completes read and shows Next when the portion is done')`.
  - `it('a portion already done at start shows Next at once')` covers Review Focus 3.
  - `it('Skip marks the step skipped and goes to the next route with replace')`.
  - `it('no daily goal: Next is there from the start')`.
  - `it('finishing goes to /done when the celebration is due, else to /session/summary')`, tested on `goNext`.
  - `it('the reader shows the bar under its header during a session')`, added to `src/features/reader/__tests__/reader.test.tsx`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the bar and `goNext`.
  - The bar is at least 52 pt high, uses `Glass kind="chrome"`, and fades Next in over 200 ms with Reanimated (0 ms under Reduce Motion).
  - Skip is a text button and Next is a primary button.
- [ ] **Step 4: Run** the full jest suite, then tsc and lint. Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): session bar and the guided read step`.

### Task 4: Review step

**Files:**
- Modify: `mobile/src/features/review/ReviewSession.tsx`. Add an optional prop `onFinish?: () => void`. The summary's Done calls `onFinish ?? onLeave`. Closing early still calls `onExit`.
- Modify: `mobile/app/review.tsx`. When a session's current step is `review`, pass `onFinish` and show `<SessionBar step="review" />` above the session. `onFinish` calls `complete(id, 'review')`, then `goNext(...)`.
- Test: `mobile/__tests__/app/review-session.test.tsx`

- [ ] **Step 1: Write the failing tests.**
  - `it('finishing the review summary completes the step and moves on')`.
  - `it('closing a review early leaves the step to do')` covers Review Focus 5.
  - `it('outside a session the review behaves as before')`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the changes.
- [ ] **Step 4: Run** the full jest suite. Expected: green, including the existing review tests.
- [ ] **Step 5: Commit** `feat(mobile): the review step of the daily session`.

### Task 5: Root, reflect and summary screens

**Files:**
- Create: `mobile/app/session/root.tsx`, `mobile/app/session/reflect.tsx`, `mobile/app/session/summary.tsx`, `mobile/src/features/session/RootStep.tsx`, `mobile/src/features/session/ReflectStep.tsx`
- Modify:
  - `mobile/app/_layout.tsx`: register `session/root`, `session/reflect` and `session/summary` inside `Stack.Protected`, as plain card screens;
  - `mobile/src/copy.ts`.
- Test: `mobile/__tests__/app/session-steps.test.tsx`

**Interfaces:**
- Consumes:
  - `useSessionRoot` (Task 2);
  - `useWordRoot` and the existing word display;
  - `useReflection`, `useVerses` and `useChapters`, as `ReflectionCard` uses them;
  - `SessionBar` and `goNext` (Task 3).
- Copy:
  - `copy.sessionDone` is `'Session complete'`;
  - `copy.summaryRead(n)` gives `Read ${n} ayat`, or `Read 1 ayah` when n is 1;
  - `copy.summaryReviewed(n)` gives `Reviewed ${n}`;
  - `copy.summarySkipped(label)` gives `${label}: skipped`;
  - `copy.sessionDoneButton` is `'Done'`.

- [ ] **Step 1: Write the failing tests.**
  - `it('root step shows the ayah with the word tinted, its root, meaning and form; See all opens the root page')`.
  - `it('root step moves on by itself when roots are unavailable')`. It expects `complete(…, 'root')` and `router.replace('/session/reflect')`, and no ErrorCard.
  - `it('reflect step shows the reflection; an error has a retry and Skip still works')`.
  - `it('summary lists each step and Done returns to Today')`.
  - `it('session screens without a session go back to Today')`. Opening `/session/root` with no session calls `router.replace('/(tabs)/today')`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the screens.
  - The root step reuses `verseHighlight(j).word` for the tint.
  - Reflect reuses the layout of `ReflectionCard`'s content, larger.
- [ ] **Step 4: Run** the full jest suite, then tsc and lint. Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): root, reflect and summary steps`.

### Task 6: Today button

**Files:**
- Create: `mobile/src/features/session/SessionButton.tsx`
- Modify: `mobile/app/(tabs)/today.tsx`. Place it above `YourStreamCard`.
- Modify: `mobile/src/copy.ts`
- Test: `mobile/__tests__/app/today.test.tsx`, extended. Add mocks for any new hooks to the existing mock blocks.

**Interfaces:**
- Consumes: Tasks 1 to 3, `useHifzDue`, `useDailyPortions` (or `useDailyPortion` for the active learner), `useRootOfTheDay`, `isRootsUnavailable` and `useReaderPosition`.
- Copy:
  - `copy.startSession` is `"Start today's session"`;
  - `copy.continueSession(i, n)` gives `Continue session · step ${i} of ${n}`;
  - `copy.sessionDoneToday` is `'Session done ✓'`.
- **Roots availability.** `rootsAvailable` is false only when the root-of-the-day query has failed with `isRootsUnavailable`. While it is loading, it counts as true; the step then moves on by itself if it turns out to be unavailable.

- [ ] **Step 1: Write the failing tests.**
  - `it('shows Start, builds the steps and opens the reader at the first open portion ayah')`.
  - `it('shows Continue · step 2 of 4 and opens the current step')` covers Review Focus 4.
  - `it('shows Session done and opens the reader at the Continue position')`.
  - `it('follows the active learner')` covers Review Focus 2.
  - `it('leaves out review when nothing is due')`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the button. It is a primary button at least 52 pt high, inside the page padding.
- [ ] **Step 4: Run** the full jest suite, then tsc and lint. Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): start today's session from Today`.

### Task 7: Stage check

- [ ] **Step 1: Run the full checks.** Expected: all green.
  - In `mobile/`: `npx jest --forceExit`, `npx tsc --noEmit`, `npx expo lint`, and `npx expo export --platform ios` into a scratch directory, which you delete afterwards.
  - In `server/`: `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npx vitest run`, which should be unchanged.
- [ ] **Step 2: Update the README.** Add a "Daily session" entry to `mobile/README.md`, written for the user.
- [ ] **Step 3: Commit** `docs(mobile): daily session notes`.
