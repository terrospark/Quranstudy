# Stage 2.5: River, polish and speed Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn Today into the family river, add the session-complete moment, rebuild the child profile and Settings, polish the reader and player, drop the word "daily portion", and make the app measurably smoother.

**Architecture:** The work happens in the Expo app in `mobile/`; the server does not change.
- **Performance base:** glass kinds, UI-thread scroll, FlashList and query staleness land first, so the new screens are built on them.
- **River geometry:** pure functions (`riverLayout`, `streamFill`) drive an SVG river.
- **Player:** gains a pure repeat and range state machine.

**Tech Stack:**
- Expo SDK 58 (Expo Go only) and expo-router 58;
- React Native 0.88;
- Reanimated 4.7, react-native-svg, `@shopify/flash-list` 2.3.2 (bundled with Expo Go);
- TanStack Query, zustand (persisted to AsyncStorage);
- jest-expo with RNTL v14.

**Spec:** `docs/superpowers/specs/2026-11-09-river-polish-design.md`. The approved concept is https://claude.ai/artifact/TJ4WMx3hUsULyRYFV9xKrK.

## Global Constraints

**Platform and dependencies**
- Expo Go only: no native modules outside Expo Go's bundled set. A dependency is added only with `npx expo install`, and only if it is in `node_modules/expo/bundledNativeModules.json`. `babel-plugin-react-compiler` is the one dev-only exception.
- The server is unchanged: route paths and field names keep "daily portion". Only user-facing copy changes.

**Accessibility and visuals**
- Contrast is 4.5:1 for text and 3:1 for UI and non-text, checked with `src/theme/contrast.ts` in all four palettes.
- Touch targets are at least 44 pt.
- Dynamic Type wraps text and never truncates it. Body text has no `numberOfLines`; pill labels use `maxFontSizeMultiplier` 1.3.
- No spinners. Loading uses `Shimmer`, `ShimmerList` or `RippleLoader`.
- Every colour comes from `useJariya()`: no hex or named colours outside `src/theme/palettes.ts`.
- Quran text never animates, blurs or glows.
- Reduce Motion: any motion becomes a fade or an instant change. Read it with `useA11y()`.

**States and copy**
- Every screen that loads data shows `ErrorCard` with a retry when there is no data and the request failed. Cached data takes precedence over the error.
- User-facing copy never contains "daily portion" (any case). Copy the spec fixes lives in `src/copy.ts`.

**Engineering rules**
- Animations run on the UI thread through Reanimated shared values. No `setInterval`, and no JS-driven per-frame state.
- Route tests live in `mobile/__tests__/app/`, never under `mobile/app/`. Use `src/test-utils/waitFor.ts`, not RNTL's `waitFor`.
- Mutations guard against double taps with a `useRef` in-flight flag that is reset in `finally`.

## Review Focus

1. **One-learner account:** the river shows one stream with no merge and no "+N", and `/done` shows no family line. *Test in Task 5 and Task 6.*
2. **Learner with no daily goal set** (`settings === null`):
   - the stream reads 0 and its label says "No daily goal yet";
   - the card offers "Set a daily goal", which goes to `/family/[id]`;
   - `/done` never opens.

   *Test in Task 5.*
3. **A mark-done that fails or rolls back** must not open `/done`. A goal crossed on one day must not reopen `/done` after an app restart the same day, but does reopen it the next day. *Test in Task 6.*
4. **Reduce Motion:** the river flow loop never starts, and the `/done` ripples render their final frame immediately. *Test in Task 5 and Task 6.*
5. **Stopping mid-repeat:**
   - `stop()` during repeat 2 of 3 clears the repeat state;
   - the next `playChapter` starts at repeat 1;
   - the range end stops cleanly with `playing` false and `chapter` kept.

   *Test in Task 9.*

---

### Task 1: Copy: drop "daily portion", add `src/copy.ts`

**Files:**
- Create: `mobile/src/copy.ts`
- Modify: every user-facing string containing "daily portion". From the survey:
  - `app/(tabs)/today.tsx`, `app/family/[id].tsx`;
  - `src/features/today/{DailyPortionCard,StreakCard,MemorizeCard}.tsx`;
  - `src/features/family/{MemberCard,HistoryDots,DailyPortionControl}.tsx`;
  - `src/features/reader/{AyahActions,VerseTile,ReaderScreen}.tsx`.
- Test: `mobile/src/__tests__/copy.test.ts`

**Interfaces:**
- Produces `copy`, a frozen object with at least:
  - `dailyGoal: 'Daily goal'`;
  - `streakDays: (n: number) => string`: `n === 1 ? '1 day flowing' : `${n} days flowing``;
  - `longest: (n: number) => string`: `Longest: ${n}`;
  - `streamToGo: (n: number) => string`: `n === 1 ? '1 ayah until your stream joins' : `${n} ayat until your stream joins``;
  - `streamJoined: 'Your stream joined the river'`;
  - `restDay: 'A rest day keeps your streak'`;
  - `noGoal: 'No daily goal yet'`;
  - `setGoal: 'Set a daily goal'`.
- Later tasks import `copy`. Code identifiers (`useDailyPortion`, `DailyPortionState`, file names) stay unchanged.

- [ ] **Step 1: Write the failing test** `copy.test.ts`:
  - `it('formats streak and goal copy')` asserts:
    - `copy.streakDays(1) === '1 day flowing'`;
    - `copy.streakDays(12) === '12 days flowing'`;
    - `copy.streamToGo(6) === '6 ayat until your stream joins'`.
  - `it('no user-facing file says daily portion')`:
    - reads every `.tsx` under `app/` and `src/` (not `__tests__`) through `jest.requireActual('fs')`;
    - extracts JSX text and string literals that are rendered: text between `>` and `<`, plus `accessibilityLabel=` and `title=` values;
    - asserts none matches `/\bdaily[ -]portion\b/i`.
- [ ] **Step 2: Run** `npx jest src/__tests__/copy.test.ts`. Expected: FAIL (`copy` is missing and "daily portion" strings are found).
- [ ] **Step 3: Implement** `src/copy.ts` and replace each user-facing string:
  - "Daily portion" becomes "Daily goal";
  - "N-day streak" becomes `copy.streakDays(n)`;
  - "Daily Portion done" becomes `copy.streamJoined`;
  - grace copy becomes `copy.restDay`.
  - Update existing tests that asserted the old copy.
- [ ] **Step 4: Run** `npx jest`, `npx tsc --noEmit` and `npx expo lint`. Expected: all green.
- [ ] **Step 5: Commit** `feat(mobile): say daily goal and days flowing instead of daily portion`.

### Task 2: Performance base: glass kinds, UI-thread scroll, query staleness, intro

**Files:**
- Modify:
  - `mobile/src/ui/Glass.tsx`, `mobile/src/ui/LargeTitle.tsx`, `mobile/src/state/tabBar.ts`, `mobile/src/ui/TabBar.tsx`;
  - `mobile/src/api/queries.ts`, `mobile/src/api/hifz.ts`, `mobile/src/api/family.ts`;
  - `mobile/app/_layout.tsx` (intro), `mobile/README.md`;
  - every `<Glass` call site (23).
- Test: `mobile/src/ui/__tests__/glass.test.tsx`, `mobile/src/ui/__tests__/largetitle.test.tsx`, `mobile/__tests__/app/intro.test.tsx` (create if absent)

**Interfaces:**
- `Glass` gains `kind?: 'card' | 'chrome'`, default `'card'`.
  - `card` renders a solid `j.surface` fill, with the same edge, radius and `boxShadow`, and no `BlurView`.
  - `chrome` renders today's blur, keeping the `key={tint}` remount.
  - Chrome call sites: TabBar, NowPlaying, the LargeTitle collapsed bar, the reader PillBar, and formSheet backgrounds if any use Glass. Every other call site is `card`.
- `useTabBar` keeps `tucked: boolean` for React readers. It adds `tuckProgress: SharedValue<number>` (0 open, 1 tucked), exported as `tabBarTuck` from `src/state/tabBar.ts`.
  - `onScrollWorklet(y)` runs on the UI thread and calls `runOnJS(setTucked)` only when `tucked` flips.
- `LargeTitle` uses `Animated.ScrollView` and `useAnimatedScrollHandler`:
  - the collapsed bar's opacity comes from a shared value;
  - `setCollapsed` runs (through `runOnJS`) only when crossing `COLLAPSE_Y`.
  - Its props are unchanged.
- Query staleness:
  - `useChapters`, `useJuzs`, `useVerses`, `useVerseByKey`, `useReciters`, `useRecitation`: `staleTime: Infinity`;
  - `useMe`, `useDailyPortion`, `useHifzSummary`, `useHifzDue`, `useTarget`, `useConsent`, `useDailyPortionHistory`: `staleTime: 60_000`.

- [ ] **Step 1: Write the failing tests:**
  - glass: `it('card kind paints a solid surface without blur')` asserts no `g-blur` and `backgroundColor === palette('noor', true).surface`. `it('chrome kind blurs')` asserts `g-blur` exists.
  - largetitle: `it('does not re-render on scroll until the collapse threshold')` wraps children in a component that counts renders with `useRef`, fires scroll at 10, 20 and 30, and asserts the count stays at its first value. Scrolling to 100 then shows `collapsed-title`.
  - intro: `it('skips the intro under Reduce Motion')` asserts the intro overlay test ID is absent after mount when `isReduceMotionEnabled` resolves true. `it('removes the intro within 900 ms')` uses fake timers: after 900 ms it is gone.
- [ ] **Step 2: Run** the three files. Expected: FAIL.
- [ ] **Step 3: Implement** the interfaces above.
  - Set the intro's max duration to 900 ms. It shows only when there is no in-memory "shown" flag, which counts as a cold start.
  - Add to `README.md`, under "Every time you want to run the app": to judge speed, start with `npx expo start --no-dev --minify`.
- [ ] **Step 4: Run** the full `npx jest`, `npx tsc --noEmit` and `npx expo lint`. Expected: green.
- [ ] **Step 5: Commit** `perf(mobile): solid cards, UI-thread scroll and tab tuck, calmer queries, shorter intro`.

### Task 3: Lists and React Compiler

**Files:**
- Modify: `mobile/src/features/reader/ReaderScreen.tsx` (FlatList to FlashList), `mobile/app/(tabs)/read.tsx` (surah list to FlashList), `mobile/app.json`, `mobile/package.json` (devDependency `babel-plugin-react-compiler`).
- Test: the existing reader and read tests, updated.

**Interfaces:**
- No public changes.
- `useAutoScroll` keeps working against the FlashList ref through `scrollToIndex({ index, viewPosition, animated })`. Adjust it if it relied on FlatList-only props such as `getItemLayout`.

- [ ] **Step 1: Write the failing test** in the reader route test: `it('renders verses through FlashList')`. At the top of the file, `jest.mock('@shopify/flash-list', () => { const a = jest.requireActual('@shopify/flash-list'); return { ...a, FlashList: jest.fn(a.FlashList) }; })`. Assert `FlashList` was called with `data` of length equal to the chapter's verse count. Do the same in the read route test with 114 surahs. The existing auto-scroll-to-playing-ayah tests stay green.
- [ ] **Step 2: Run** it. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Run `npx expo install @shopify/flash-list` to pin the bundled 2.3.2.
  - Swap both lists. Keep `keyExtractor` and the item components.
  - Then add `"experiments": { "reactCompiler": true }` to `app.json`.
  - Run `npx expo install babel-plugin-react-compiler -- --save-dev`.
  - Run the full jest suite and `npx expo export --platform ios`. If either fails because of the compiler, revert only the compiler change and note it in the report.
- [ ] **Step 4: Run** the full `npx jest`, tsc, lint, and `npx expo export --platform ios` into a scratch directory, then delete the directory. Expected: green.
- [ ] **Step 5: Commit** `perf(mobile): FlashList for the reader and surah list; React Compiler`.

### Task 4: River geometry and stream fill (pure)

**Files:**
- Create: `mobile/src/features/river/layout.ts`, `mobile/src/features/river/fill.ts`
- Modify: `mobile/src/theme/palettes.ts` (tokens `stream2` and `stream3`)
- Test: `mobile/src/features/river/__tests__/layout.test.ts`, `mobile/src/theme/__tests__/contrast.test.ts`

**Interfaces:**
- `riverLayout(count: number, width: number): RiverLayout`, where:
  - `RiverLayout = { streams: { d: string; labelX: number; labelY: number }[]; merge: { x: number; y: number }; river: string; overflow: number }`;
  - streams are capped at 5 when `count > 6`, with `overflow = count - 5`; otherwise `overflow = 0`;
  - `count === 1` gives one stream with `d` running from the top straight to `merge`;
  - height is fixed at 300; `merge = { x: width / 2, y: 250 }`.
- `streamFill(w: DailyPortionState | undefined): { fraction: number; done: number; goal: number; unit: DailyPortionUnit } | null`:
  - returns null when `!w || !w.settings`;
  - for ayat with a portion: `done = portion.done.length`, `goal = portion.total`;
  - otherwise: `done = today.amountDone`, `goal = settings.amount`;
  - `fraction = today.completed ? 1 : min(done / goal, 1)`.
- Palette tokens `stream2` and `stream3` in all four palettes, each with at least 3:1 against `bg`:
  - Noor dark `#8FB4E8`, Noor light `#2C7A6B`;
  - Night & Gold dark `#8FB4E8`, Night & Gold light `#2C6E8F`;
  - `stream3`: dark `#C9A0DC`, light `#7A4E9A`.

- [ ] **Step 1: Write the failing tests:**
  - `it.each([1,2,3,4,5,6])('lays out %i streams that all end at the merge point')`: every `d` ends with `${merge.x} ${merge.y}`. Label boxes of 110×44 centred on `(labelX, labelY)` don't overlap pairwise, and they stay within `[0, width]` at width 350.
  - `it('groups learners past six')`: `riverLayout(8, 350)` gives 5 streams and overflow 3.
  - `it('fills by portion, by amount, and caps at one')` covers three cases:
    - a portion with 4 of 10 done gives 0.4;
    - minutes with 30 of 20 gives 1;
    - `settings: null` gives null.
  - contrast: `stream2` and `stream3` are at least 3 against `bg` in every palette.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** Streams fan out evenly across `width` at `y = 20` and curve to `merge` with one cubic Bézier each. The merged river is a cubic from `merge` down to `(width * 0.35, 300)`.
- [ ] **Step 4: Run** them. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): river layout and stream fill`.

### Task 5: Today as the family river

**Files:**
- Create: `mobile/src/features/river/{RiverView.tsx, YourStreamCard.tsx, WeekDrops.tsx}`
- Modify: `mobile/app/(tabs)/today.tsx`, `mobile/src/features/today/TodayHeader.tsx`. Remove `DailyPortionCard.tsx` and `StreakCard.tsx` once they are unused. Restyle `MemorizeCard` and `ReflectionCard` to use `Glass kind="card"`.
- Test: `mobile/src/features/river/__tests__/river.test.tsx`, `mobile/__tests__/app/today.test.tsx` (update)

**Interfaces:**
- Consumes:
  - from Task 4: `riverLayout` and `streamFill`;
  - from Task 1: `copy`;
  - `useMe`, `useDailyPortion` (one per learner), `useActiveLearnerId`, `useLearner.setLearner`, `usePlayer.stop`, `dayBand`, `useA11y`, `useIsActive`, `haptics`.
- `RiverView` props: `{ learners: { id: string; name: string; fill: ReturnType<typeof streamFill> }[]; activeId: string | null; onPick: (id: string) => void }`.
  - Label buttons are named `"${name}, ${done} of ${goal} ${unitLabel}"`, or `"${name}, ${copy.noGoal}"`.
  - The active learner is prefixed "You · ".
- The header title follows `dayBand`:
  - `afterFajr` gives "This morning's river";
  - `midday` gives "Today's river";
  - `maghrib` and `night` give "Tonight's river".

  When `/me` fails with no data, the name area shows a retry button labelled "Retry" instead of shimmering.

- [ ] **Step 1: Write the failing tests** (river.test and today route):
  - `it('draws one stream per learner and outlines the active one')`.
  - `it('tapping another stream switches learner, stops the player, ticks select')`.
  - `it('a one-learner account has one stream and no overflow label')`. This covers Review Focus 1.
  - `it('a learner without a daily goal reads "No daily goal yet" and the card offers "Set a daily goal" to /family/[id]')`. This covers Review Focus 2.
  - `it('shows "6 ayat until your stream joins" and Continue reading to the last reader position')`.
  - `it('shows "Your stream joined the river" when complete')`.
  - `it('never starts the flow loop under Reduce Motion or when the tab is not active')`. Spy on Reanimated `withRepeat` and assert it is not called. This covers Review Focus 4.
  - `it('header shows a retry when /me fails')`.
  - `it('week drops: full for done, outlined for rest days, dashed for today open')`, using `useDailyPortionHistory(activeId, 7)`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - **Flow animation:** one shared value animates `strokeDashoffset` on the merged river with `withRepeat(withTiming(-48, { duration: 2400, easing: Easing.linear }), -1)`. It starts only when motion is on and `useIsActive()` is true, and is cancelled otherwise.
  - **Stream fill change:** when the active learner's stream crosses to full, play a one-shot opacity transition from dotted to solid (`FADE_MS`), then `haptics.success`.
  - **Colours:** stream colours are `accent`, `stream2`, `stream3`, then repeat.
  - **The "Review N" button** appears when `useHifzDue(activeId)` has items, and pushes `/review`.
- [ ] **Step 4: Run** the full jest suite, tsc and lint. Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): Today as the family river`.

### Task 6: Session complete (`/done`)

**Files:**
- Create: `mobile/app/done.tsx`, `mobile/src/features/river/Ripples.tsx`
- Modify:
  - `mobile/src/state/learner.ts`: the `useCelebration` rework;
  - `mobile/src/api/queries.ts`: the `useMarkDone` `onSuccess`;
  - `mobile/app/_layout.tsx`: register `done` as a full-screen modal inside `Stack.Protected`, with `gestureEnabled: false`;
  - `mobile/src/state/reset.ts`.
- Test: `mobile/src/features/river/__tests__/ripples.test.tsx`, `mobile/__tests__/app/done.test.tsx`

**Interfaces:**
- `useCelebration` becomes persisted (AsyncStorage key `jariya.celebrated`) with:
  - `{ shown: Record<string /* learnerId */, string /* yyyy-mm-dd */>; shouldShow(learnerId: string, date: string): boolean; markShown(learnerId: string, date: string): void }`.
  - The `pending`, `mark` and `take` members are removed.
- `useMarkDone` `onSuccess`: when the server state has `today.completed === true`, the previous cached state did not, and `shouldShow(learnerId, localDate())` is true, it calls `markShown` and then `router.push('/done')`.
  - `onError` and rollback never navigate.
- `/done` reads the active learner's `useDailyPortion` and `useMe`.
  - Ring count is `min(ayatReadToday, 10)`, where `ayatReadToday = portion?.done.length ?? today.amountDone`.
  - Title: `${n} ayat flowed into the family river`, or `1 ayah flowed…`.
  - Family line:
    - when there is more than one learner and all have `today.completed`: `All ${count} streams have flowed tonight`;
    - when there is more than one learner but not all: `Waiting for ${names joined with " and "}'s stream`;
    - one learner: none.
  - Buttons: "Done" runs `router.back()`; "Keep reading" runs `router.replace(lastReaderPath ?? '/read')`.

- [ ] **Step 1: Write the failing tests:**
  - `it('opens /done once when the goal is crossed')`: two mark-dones after crossing open it only once.
  - `it('a failed mark-done never opens /done')`. This covers Review Focus 3.
  - `it('does not reopen after a restart the same day, does the next day')`: rehydrate the store with today's date, then with yesterday's date. This also covers Review Focus 3.
  - `it('shows ripple count, streak and longest')`.
  - `it('family line: all flowed / waiting for names / none for one learner')`.
  - `it('Done goes back; Keep reading goes to the last reader path')`.
  - `it('Reduce Motion renders the final ripple frame at once')`: no `withTiming` or `withDelay` calls. This covers Review Focus 4.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Ripples: `n` ellipses whose scale goes from 0 to 1 and opacity from 0.9 to its resting value, staggered 90 ms (`withDelay`), plus one drop that falls 40 pt over 500 ms.
  - Under Reduce Motion, render the end state.
  - `haptics.success` on mount.
  - The streak card reuses `WeekDrops` from Task 5.
- [ ] **Step 4: Run** the full jest suite, tsc and lint. Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): session complete, your stream joins the river`.

### Task 7: Child profile rebuild

**Files:**
- Modify: `mobile/app/family/[id].tsx` (rebuilt)
- Create:
  - `mobile/src/features/family/{ProfileHeader.tsx, StatTiles.tsx, JourneyStones.tsx, SettingCard.tsx}`;
  - `mobile/app/family/goal.tsx`, `mobile/app/family/daily-goal.tsx`, `mobile/app/family/name.tsx`, `mobile/app/family/remove.tsx` (formSheets, params `id`, detents `[0.5, 1]`).
- Modify: `mobile/src/features/family/TargetForm.tsx` (surah picker), `HistoryDots.tsx` (water drops). Delete `PathStepper.tsx`, `GoalControl.tsx`, `DailyPortionControl.tsx` and `RemoveChild.tsx` once unused; move their logic into the sheets.
- Test: `mobile/src/features/family/__tests__/profile.test.tsx`, `mobile/__tests__/app/child.test.tsx` (update)

**Interfaces:**
- Consumes `useUpdateLearner`, `useSetDailyPortion`, `useRemoveLearner`, `useDailyPortionHistory`, `useTarget`, `useSaveTarget`, `useClearTarget`, `validateTarget`, `LEVEL_LABELS`, `GOAL_LABELS`, `copy`, and the `useHifzSummary` memorized count.
- `SettingCard` props: `{ label: string; value: string; href: Href }`. It is a link styled as a card, with a `minHeight` of 72.
- Cards and their sheets:
  - Main goal, opening `/family/goal?id=`;
  - `copy.dailyGoal`, opening `/family/daily-goal?id=`;
  - Memorization target, opening `/family/target?id=`;
  - Rest days, showing "1 a week" (static, no link).
- Sheets save on change and have no Save buttons:
  - optimistic update, then `haptics.select`;
  - on error, roll back, show the server message inline and fire `haptics.warn`;
  - ref guard.
- The age line uses `{under_13: 'Under 13', '13_17': '13 to 17', '18_plus': 'Adult'}` followed by ` · ${LEVEL_LABELS[level]}`.
- Surah picker: tapping "From" or "To" in the target sheet pushes `/family/surah-pick?id=&field=from|to`. That is a formSheet with its own FlashList of `"${n} · ${name}"` rows; it writes the choice back through a small zustand store `useTargetDraft`.

- [ ] **Step 1: Write the failing tests:**
  - `it('header, three stat tiles, target tile hidden without a target')`.
  - `it('tapping a later stone confirms "Move Yusuf to Reading fluently?" then PATCHes level; Cancel sends nothing')`.
  - `it('goal sheet saves on change with no Save button and rolls back on error with the message inline')`.
  - `it('daily-goal sheet PUTs the same body as before on each change')`: assert the daily portion body, with the timezone preserved and the device zone as fallback.
  - `it('surah picker sets from and to; inverted range shows the error and saves nothing')`.
  - `it('Remove is a quiet text button; the sheet requires the typed name (trimmed, case-sensitive)')`.
  - `it('own profile has no Remove')`.
  - `it('history shows 14 drops oldest first with rest days distinct')`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** Use the Child artboard of the concept canvas as the visual reference: avatar ring in the accent, stone path, a 2×2 card grid, "Changes save as you make them." at the bottom.
- [ ] **Step 4: Run** the full jest suite, tsc and lint. Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): child profile as a journey with save-as-you-go cards`.

### Task 8: Settings restyle

**Files:**
- Create: `mobile/src/ui/SettingsGroup.tsx` (exports `SettingsGroup` and `SettingsRow`)
- Modify: `mobile/app/settings.tsx`, `mobile/src/features/account/AccountSection.tsx`
- Test: `mobile/src/ui/__tests__/settingsrow.test.tsx`, `mobile/__tests__/app/account.test.tsx` (update)

**Interfaces:**
- `SettingsGroup` props: `{ title: string; children }`.
- `SettingsRow` props: `{ icon: ReactNode; label: string; hint?: string; onPress?: () => void; href?: Href; trailing?: ReactNode; tone?: 'default' | 'danger'; disabled?: boolean }`.
  - Minimum height 52, a hairline separator between rows, and a chevron when it has `onPress` or `href` and no `trailing`.
- Groups, in order:
  - "Appearance": Theme and Mode as rows with their segmented controls below them, and Reduce glass effects with a Switch as `trailing`;
  - "Family and account": Profiles, Download my data, Withdraw parental consent;
  - "About": Privacy policy, About & credits;
  - "Delete my account" in a group of its own, `tone="danger"`;
  - then the Sign out button.
- A disabled destructive button has `borderColor: j.outline`, text colour `j.muted` and opacity 1, with `accessibilityState.disabled`.

- [ ] **Step 1: Write the failing tests:**
  - `it('rows have an icon, label, hint and chevron and are at least 52 high')`;
  - `it('groups appear in order')`;
  - `it('disabled Delete everything is outlined with muted text at full opacity')`.

  The dark-mode contrast tests in `account.test.tsx` must stay green.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** Icons are inline stroke SVGs at 20 pt in `j.accent`.
- [ ] **Step 4: Run** the full jest suite, tsc and lint. Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): grouped Settings with icons; clearer disabled buttons`.

### Task 9: Player repeat, range, speed; Continue follows the recitation

**Files:**
- Create: `mobile/src/audio/plan.ts` (pure), `mobile/src/state/playback.ts`
- Modify: `mobile/src/audio/player.ts`, `mobile/src/audio/engine.ts` (`setRate`), `mobile/src/state/readerPosition.ts` wiring (inside `player.ts` or a small subscriber in `app/_layout.tsx`)
- Test: `mobile/src/audio/__tests__/plan.test.ts`, `mobile/src/audio/__tests__/player.test.ts` (extend)

**Interfaces:**
- `PlaybackPrefs = { repeatAyah: 1 | 2 | 3 | 5; repeatRange: 1 | 2 | 3; rate: 0.75 | 1 | 1.25 | 1.5 }`.
  - `usePlayback` is a persisted zustand store keyed per learner, AsyncStorage key `jariya.playback`.
  - It has `prefsFor(learnerId): PlaybackPrefs`, defaulting to `{1, 1, 1}`, and `setPrefs(learnerId, partial)`.
- `type Cursor = { index: number; ayahRep: number; rangeRep: number }`.
- `nextCursor(c: Cursor, range: { first: number; last: number }, prefs: PlaybackPrefs): Cursor | 'end'`, in `plan.ts`, follows these rules:
  - if `c.ayahRep < prefs.repeatAyah`, return the same index with `ayahRep + 1`;
  - else, if `c.index < range.last`, return the next index with `ayahRep` 1;
  - else, if `c.rangeRep < prefs.repeatRange`, return `range.first` with `ayahRep` 1 and `rangeRep + 1`;
  - else return `'end'`.
- `PlayerState` gains:
  - `range: { first: number; last: number } | null` and `cursor: Cursor | null`;
  - `playChapter(chapter, ayahs, fromKey?, opts?: { range?: 'ayah' | 'from' | 'surah'; prefs?: PlaybackPrefs })`. The default is `'from'` when `fromKey` is given, else `'surah'`.
  - `stop()` clears `range` and `cursor`.
  - At `'end'`: `playing` is false, `chapter` is kept, and `verseKey` is null, as before.
- `AudioEngine.setRate(rate: number): void`. The expo-audio engine calls `player.setPlaybackRate(rate)`. `canSetRate: boolean` is false if the call throws, and the UI hides the speed row when it is false.
- While `chapter` is set and `verseKey` changes, `useReaderPosition.set('/reader/${chapter}?verse=${ayahNo}')` runs. This applies only when no reader for that chapter is mounted; the reader already saves its own position.

- [ ] **Step 1: Write the failing tests:**
  - plan.test:
    - `it('repeats each ayah then advances')` with repeatAyah 3 over a range of 0–1, giving the sequence 0,0,0,1,1,1 then `'end'`;
    - `it('repeats the range')` with repeatRange 2 over 0–1, giving 0,1,0,1 then end;
    - `it('single ayah range')`.
  - player.test:
    - `it('stop mid-repeat clears repeat state; next play starts at repeat 1')`. This covers Review Focus 5.
    - `it('range end stops with playing false and chapter kept')`. This also covers Review Focus 5.
    - `it('applies the rate to the engine')`.
    - `it('Continue follows verseKey after the reader closes')`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** Use `nextCursor` in the ayah-ended branch of `onChapterStatus`, and keep the existing word-sync logic unchanged.
- [ ] **Step 4: Run** the full jest suite, tsc and lint. Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): repeat, range and speed; Continue follows the recitation`.

### Task 10: Reader and player UI polish

**Files:**
- Modify:
  - `mobile/src/features/reader/ReaderSettingsSheet.tsx`: quick-choice chip rows;
  - `mobile/src/features/reader/VerseTile.tsx`: the repeat ring on the ayah badge;
  - `mobile/src/features/reader/PillBar.tsx` and `mobile/src/ui/NowPlaying.tsx`: the progress line.
- Create: `mobile/src/ui/ProgressLine.tsx`, `mobile/src/ui/Chips.tsx`
- Test: `mobile/src/features/reader/__tests__/polish.test.tsx`, `mobile/src/ui/__tests__/nowplaying.test.tsx` (extend)

**Interfaces:**
- Consumes `usePlayback`, `PlaybackPrefs`, `cursor`, `range` and `canSetRate` from Task 9.
- `ProgressLine` props: `{ value: number /* 0..1 */ }`.
  - 3 pt high, track `j.ringTrack`, fill `j.accent`.
  - The width animates with `withTiming(…, { duration: 250 })`, and under Reduce Motion it is set directly.
  - `accessibilityRole="progressbar"`.
  - The value is `(index + 1) / ayahs.length` for the chapter.
- `Chips<T>` props: `{ label: string; options: { value: T; label: string }[]; value: T; onChange(v: T): void }`. It is a radiogroup with 44 pt chips that wrap.
- Sheet rows:
  - "Play": "This ayah", "From this ayah", "Whole surah";
  - "Repeat each ayah": 1×, 2×, 3×, 5×;
  - "Repeat the range": 1×, 2×, 3×;
  - "Speed": 0.75×, 1×, 1.25×, 1.5×, hidden when `!canSetRate`.

  Changing a row while playing restarts from the current ayah with the new options.
- Repeat ring: when `repeatAyah > 1` and the tile's ayah is playing, an SVG ring around the number badge fills to `ayahRep / repeatAyah`. Its label is `Ayah ${n}, repeat ${ayahRep} of ${repeatAyah}`, with the visible text "2 of 3" beside it.

- [ ] **Step 1: Write the failing tests:**
  - `it('sheet sets repeat each ayah to 3 and the player uses it')`;
  - `it('speed row hidden when the engine cannot set rate')`;
  - `it('playing tile shows "2 of 3" with the repeat ring; Quran text has no animated style')`;
  - `it('mini player and pill show a progress line at index/total')`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the full jest suite, tsc and lint. Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): playback quick choices, repeat ring, progress lines`.

### Task 12: Background playback and lock-screen controls

Added at the user's request on 2026-11-09. It runs after Task 10 and before Task 11.

**Files:**
- Modify:
  - `mobile/src/audio/engine.ts`: audio mode, the lock-screen calls, and syncing the play state from status;
  - `mobile/src/audio/player.ts`: drop the background pause, and keep the lock-screen metadata up to date;
  - `mobile/app.json`: the `expo-audio` plugin entry with `enableBackgroundPlayback: true`, for the real app build.
- Test: `mobile/src/audio/__tests__/player.test.ts` and `mobile/src/audio/__tests__/engine.test.ts` (create the engine test if it doesn't exist).

**Interfaces:**
- The audio mode becomes `setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' })`.
- `AudioEngine` gains two methods:
  - `showOnLockScreen(meta: { title: string; artist: string }): void`. It calls `player.setActiveForLockScreen(true, meta, { showSeekForward: false, showSeekBackward: false })` the first time, then `updateLockScreenMetadata(meta)` after that.
  - `hideFromLockScreen(): void`. It calls `clearLockScreenControls()`.
- Lock-screen metadata:
  - title is `${surahName} · Ayah ${n}`;
  - artist is the reciter's name, or 'Jariya' when the reciter is unknown.
  - The chapter player updates it on every ayah change.
  - A single-word clip (`playWord`) never changes it.
- `stop()` and the end of the range call `hideFromLockScreen()`. Pausing keeps the controls.
- The AppState listener no longer pauses the chapter when the app goes to the background. A word clip still stops.
- `playing` follows the engine status. When `status.playing` differs from the store (for example after a pause from the lock screen, or a phone call), the store follows it, so the mini player and the reader stay correct.

- [ ] **Step 1: Write the failing tests:**
  - `it('keeps the chapter playing when the app goes to the background')`.
  - `it('shows the surah and ayah on the lock screen and updates it per ayah')`.
  - `it('a word clip does not change the lock-screen title')`.
  - `it('stop and range end clear the lock screen; pause keeps it')`.
  - `it('a pause from outside the app (status playing false) updates the store')`.
  - `it('sets the audio mode for background playback')`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the full jest suite, tsc, lint, and `npx expo export --platform ios` into a scratch directory, then delete it. Expected: all green.
- [ ] **Step 5: Commit** `feat(mobile): keep reciting with the screen locked; lock-screen play and pause`.

On the iPhone, check that the recitation keeps going with the screen locked and that it moves from ayah to ayah. Check that the lock screen shows the surah and ayah, and that play and pause work there. If Expo Go doesn't allow background audio, record it in the ledger; the code stays for the real app build.

### Task 11: Stage check

- [ ] **Step 1:** Run all of these:
  - `npx jest`, `npx tsc --noEmit` and `npx expo lint` in `mobile/`;
  - `npx expo export --platform ios` into a scratch directory, then delete it;
  - `TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npx vitest run` in `server/`.

  All must be green.
- [ ] **Step 2:** Find any `setInterval` or `requestAnimationFrame` in `mobile/src` and `mobile/app`, excluding tests, with `grep -rn "setInterval\|requestAnimationFrame" mobile/src mobile/app --include=*.ts --include=*.tsx | grep -v __tests__`. Expected: no matches, or each one justified in the ledger.
- [ ] **Step 3:** Add a short "What's new in stage 2.5" list to `mobile/README.md`, written for the user.
- [ ] **Step 4:** Commit `docs(mobile): stage 2.5 notes`. Hand over the on-device check, done with `--no-dev --minify`:
  - the river;
  - `/done`;
  - the child profile;
  - Settings;
  - reader repeat and speed;
  - both themes and both modes.
