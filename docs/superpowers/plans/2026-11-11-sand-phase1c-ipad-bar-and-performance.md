# Sand Phase 1c: the iPad bar and the lag fixes — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the tab bar at the bottom on iPad, and remove the four things that made the tab screens lag on the user's iPhone and iPad.

**Architecture:** `app/(tabs)/_layout.tsx` branches on `useLayout().isTablet`: tablets get expo-router's JavaScript `Tabs` with a hand-drawn chrome-glass `TabletTabBar`; phones keep `NativeTabs`. Both read one `TAB_ITEMS` table. The lag fixes are local: `LargeTitle` writes the offset into a `SharedValue` instead of hopping to JS per frame; the river flow and sky twinkle loops go (spec §4.4: no looping animation); `useA11y()` becomes a shared store; the surah list and the sky mount on the tab's first focus.

**Tech Stack:** Expo SDK 58 (Expo Go), expo-router 58 (`Tabs`, `native-tabs`), react-native-reanimated 4.7, zustand 5, `expo-glass-effect`, jest-expo + RNTL v14.

**Spec:** `docs/superpowers/specs/2026-11-11-sand-redesign-design.md` — §3 "iPad", §4.4 "Performance rules", §4.5.

## Global Constraints

- Expo Go only: no native code, no config plugins that need a dev build.
- Colours and fonts come only from `useJariya()` tokens and `src/theme/type.ts`; never a literal colour.
- Contrast ≥ 4.5:1 for text and ≥ 3:1 for UI, in light and dark, for every palette family.
- No spinners; Quran text never animates; every screen keeps its retry card; Reduce Motion is respected; glass (either path) is off when `useGlassOn()` is false.
- Copy lives in `mobile/src/copy.ts` and never says "daily portion".
- In `mobile/`, never run `prettier --write` on existing files. New files use single quotes like their neighbours.
- Tests: RNTL v14 — `await render(...)`, `await fireEvent...`; `src/test-utils/waitFor.ts` (`until`) for async.
- Test command for a task: `cd mobile && npx jest <paths>`; the whole-suite gate is `npx jest`, `npx tsc --noEmit`, `npx eslint src app __tests__` (0 errors; two known `import/no-duplicates` warnings in `__tests__/app/today.test.tsx`).
- Commit per task with the trailer `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`; author identity via `git -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)"`.
- Never stage `supabase/config.toml`; never print `.env` contents.
- A component named after a JavaScript global (`Symbol`, `Map`, `Set`…) is forbidden: the React Compiler emits `Symbol.for` in every compiled module (commit fdd3f9b).

## Review Focus

1. iPad, a surah playing, on the Read tab: the floating now-playing pill sits above the tablet bar, neither covers the last surah row, and tapping the pill opens the reader. — Task 1 tests (`useTabContentInset` on tablet with a chapter loaded; `NowPlaying` bottom on tablet).
2. iPad in Split View at phone width (`width < 768`) while the app is open: the layout switches to `NativeTabs` without losing the current tab. — Task 1: both branches render the same five routes; the test switches `mockWidth` and rerenders.
3. Read: switch Surah → Juz → Surah after scrolling 30 pt: the surah list comes back at 30 pt with no JS-thread hop per scroll frame. — Task 2 test asserts `scheduleOnRN` is not called by scrolling when only `scrollY` is given.
4. Today with Reduce Motion off: nothing loops; the river still shows the active stream's fill and the one-time join fade. — Task 3 tests (`withRepeat` never called; join fade test unchanged).
5. Launch straight to `/read` (deep link): the surah list is there on first paint, not waiting for a focus event that already happened. — Task 4 test: `useFirstFocus()` is true when the screen is focused on mount.

---

### Task 1: The tablet bar

**Files:**
- Create: `mobile/src/ui/tabs/tabItems.ts`, `mobile/src/ui/tabs/TabletTabBar.tsx`, `mobile/src/ui/tabs/__tests__/tablettabbar.test.tsx`
- Modify: `mobile/app/(tabs)/_layout.tsx`, `mobile/src/ui/NowPlaying.tsx`, `mobile/app/(tabs)/{today,read,memorize,settings}.tsx` (rename the inset hook), `mobile/src/ui/native/Symbol.tsx` (SF map: add `sunFill: 'sun.max.fill'`? — no: `SfSymbol` takes an `IconName`; the bar passes the SF name directly, see Interfaces)
- Test: `mobile/__tests__/app/tabs-layout.test.tsx`, `mobile/src/ui/__tests__/nowplaying.test.tsx`

**Interfaces:**
- Produces `tabItems.ts`:
  ```ts
  export interface TabItem { name: 'today'|'read'|'memorize'|'settings'; label: string; sf: SFSymbol; sfSelected: SFSymbol; md: string }
  export const TAB_ITEMS: readonly TabItem[]  // today/Today/sun.max/sun.max.fill/light_mode, read/Read/book/book.fill/menu_book, memorize/Practice/dumbbell/dumbbell.fill/fitness_center, settings/Settings/gearshape/gearshape.fill/settings
  export const SEARCH_TAB = { name: 'search', label: copy.search, sf: 'magnifyingglass', md: 'search' } as const
  export const TABLET_BAR_HEIGHT = 64; export const TABLET_BAR_GAP = 12;
  ```
- Produces `TabletTabBar.tsx`: `export function TabletTabBar(props: BottomTabBarProps)` (type from `expo-router`'s re-export `import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types'` — if that path is not importable, declare the three fields used: `state.index`, `state.routes[].name`, `navigation.navigate`, `navigation.emit`). Renders `testID="tablet-tab-bar"`, absolutely positioned `bottom: insets.bottom + TABLET_BAR_GAP`, centred row: a `Glass kind="chrome" strength="bar" radius={TABLET_BAR_HEIGHT/2}` pill with one `Pressable accessibilityRole="tab" accessibilityState={{selected}} accessibilityLabel={label}` per `TAB_ITEMS` entry (icon `SymbolView` on iOS via a new `SfSymbolRaw`-free path: use `expo-symbols` `SymbolView name={selected ? sfSelected : sf} tintColor` directly, `Icon` fallback elsewhere by `name` mapping `today→sun, read→book, memorize→dumbbell, settings→gear`), label `font.uiMedium` 11 pt, colours `selected ? j.ink : j.muted`; then a 56×56 round `Glass` Search button `accessibilityRole="tab" accessibilityLabel={copy.search}`. A press emits `tabPress` and, if not prevented, `navigation.navigate(route.name)`.
- Produces in `NowPlaying.tsx`: `export function useTabContentInset(): number` = on tablet `TABLET_BAR_HEIGHT + TABLET_BAR_GAP + (loaded ? HEIGHT + GAP : 0)`, else the previous `useNowPlayingInset` value. `useNowPlayingInset` is removed (call sites renamed). The fallback pill's `bottom` on tablet = `insets.bottom + TABLET_BAR_GAP + TABLET_BAR_HEIGHT + GAP`.
- Produces in `_layout.tsx`: `TabsLayout` returns `<TabletTabs/>` when `useLayout().isTablet`, else the existing native layout (unchanged). `TabletTabs` = `<Tabs tabBar={(p) => <TabletTabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: j.bg } }}>` with `Tabs.Screen` for `today, read, memorize, settings, search` (same order), plus `<NowPlaying reciterId/>` after it.

- [ ] **Step 1: Write the failing tests**

`src/ui/tabs/__tests__/tablettabbar.test.tsx`:
```tsx
it('draws four tabs and a search tab, marks the current one selected, and navigates on press', ...)
  // state.index 1 ("read"): getAllByRole('tab') has 5; the "Read" tab has accessibilityState.selected true; press "Practice" → navigation.emit called with type 'tabPress' and navigate('memorize')
it('is positioned above the bottom inset and keeps 3:1 for the unselected label in both modes', ...)
  // style.bottom === insets.bottom + 12; contrast(j.muted, j.card) >= 3 for sand light/dark (the pill's solid fallback surface)
```
`__tests__/app/tabs-layout.test.tsx` adds (mocking `react-native/Libraries/Utilities/useWindowDimensions` like `layout.test.tsx`, default 390):
```tsx
it('on a tablet renders the JS tabs with the tablet bar instead of NativeTabs', ...)
  // mockWidth = 1194; renderRouter(routes, {initialUrl: '/today'}); expect(getByTestId('tablet-tab-bar')); expect(seen).toHaveLength(0)
it('keeps the current tab when the width crosses the tablet breakpoint', ...)
  // start 1194 on '/read' → press nothing; set mockWidth = 390, rerender via act(() => rerenderTrigger()) → screen.getByText('Read screen'); seen.length > 0
```
`src/ui/__tests__/nowplaying.test.tsx` adds:
```tsx
it('useTabContentInset on a tablet clears the bar, and the pill too once a surah is loaded', ...)
  // mockWidth=1194, glass available: no chapter → 76; chapter 2 → 76 + 64
it('on a tablet the floating pill sits above the tablet bar', ...)
  // bottom === insets.bottom + 12 + 64 + 8
```

- [ ] **Step 2: Run them**

Run: `cd mobile && npx jest src/ui/tabs __tests__/app/tabs-layout.test.tsx src/ui/__tests__/nowplaying.test.tsx`
Expected: FAIL — `Cannot find module '../TabletTabBar'`, `useTabContentInset is not a function`.

- [ ] **Step 3: Implement** `tabItems.ts`, `TabletTabBar.tsx`, the `_layout.tsx` branch, `useTabContentInset`, the four call-site renames.

One `Platform.OS === 'ios'` check picks `SymbolView` vs `Icon` in the bar (do not add a bar-only name to `IconName`).

- [ ] **Step 4: Run the task's tests**

Run: the Step 2 command. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add mobile/src/ui/tabs mobile/app/\(tabs\) mobile/src/ui/NowPlaying.tsx mobile/__tests__/app/tabs-layout.test.tsx mobile/src/ui/__tests__/nowplaying.test.tsx
git -c user.name=… -c user.email=… commit -m "feat(mobile): a bottom tab bar on iPad; iPadOS puts the system one at the top"
```

---

### Task 2: The scroll offset stays on the UI thread

**Files:**
- Modify: `mobile/src/ui/LargeTitle.tsx`, `mobile/app/(tabs)/read.tsx`
- Test: `mobile/src/ui/__tests__/largetitle.test.tsx`, `mobile/__tests__/app/read.test.tsx`

**Interfaces:**
- `LargeTitle` prop `onScroll?: (y: number) => void` is **replaced** by `scrollY?: SharedValue<number>`; the scroll worklet does `if (scrollY) scrollY.value = y` (adjusted space, 0 = title at rest). `restoreOffset` unchanged.
- `read.tsx`: `const scrollY = useSharedValue(0)`; `show()` reads `scrollY.value` instead of `y.current`; the `requestAnimationFrame` restore stays.

- [ ] **Step 1: Rewrite the two `onScroll` tests**

`largetitle.test.tsx`: "on iOS reports scroll distance from the inset to onScroll" becomes "on iOS writes the distance from the inset into scrollY": render with `scrollY = makeMutable(0)` (from reanimated), scroll to -47 then 3 → `scrollY.value === 50`; and the Profiler commit-count test passes `scrollY` instead of `onScroll` and additionally asserts `scheduleOnRN` (from `react-native-worklets`, `jest.mock`ed to a spy that calls through) was called only for the collapse flip, i.e. `toHaveBeenCalledTimes(1)` after one crossing scroll.
`read.test.tsx`: drop the `jest.runOnlyPendingTimers()` after the scroll (nothing is scheduled any more); the rest of the assertions stand (`{ y: 0 }` then `{ y: 30 }`).

- [ ] **Step 2: Run them** — Expected: FAIL (`scrollY` ignored; `onScroll` type error).
- [ ] **Step 3: Implement** the prop swap in `LargeTitle.tsx` and `read.tsx`.
- [ ] **Step 4: Run** `npx jest src/ui/__tests__/largetitle.test.tsx __tests__/app/read.test.tsx` — Expected: PASS. Then `npx tsc --noEmit` — no other `onScroll=` caller remains.
- [ ] **Step 5: Commit** `perf(mobile): the Read offset lives in a shared value; no JS hop per scroll frame`

---

### Task 3: No looping animation on Today and Practice

**Files:**
- Modify: `mobile/src/features/river/RiverView.tsx` (remove `flow`, `flowProps`, the `AnimatedPath` flow overlay and the `FLOW_*` constants; keep the join fade), `mobile/src/features/memorize/QuranSky.tsx` (remove the clock, `TwinkleGroup`, `TWINKLE_MS`, `PHASES`, `TWINKLE_DEPTH`; stars render in one `G`)
- Test: `mobile/src/features/river/__tests__/river.test.tsx`, `mobile/src/features/memorize/__tests__/memorize.test.tsx`

- [ ] **Step 1: Rewrite the loop tests**

river: "never starts the flow loop…" → `it('has no flow loop: nothing repeats, active or not')` asserting `withRepeat` is never called across the three renders; `screen.queryByTestId('river-flow')` is null.
memorize: "twinkles on one shared clock…" → `it('does not loop: the stars are static')` asserting `withRepeat` never called; the trough contrast test drops `TWINKLE_DEPTH` and checks `starOpacity(state, 0.15)` directly (the import list loses `TWINKLE_DEPTH`).

- [ ] **Step 2: Run** — Expected: FAIL (`withRepeat` called once; `TWINKLE_DEPTH` still exported → the import compiles, the static assertion fails).
- [ ] **Step 3: Implement** the removals. `useIsActive` stays imported only where still used (RiverView no longer needs it; QuranSky no longer needs it — remove the imports and the `active` variables; the `sky-glow` circle keeps its `!reduceMotion` condition).
- [ ] **Step 4: Run** `npx jest src/features/river src/features/memorize __tests__/app/today.test.tsx __tests__/app/memorize.test.tsx` — Expected: PASS; `npx eslint src/features/river src/features/memorize` — no unused imports.
- [ ] **Step 5: Commit** `perf(mobile): the river flow and the sky twinkle loops are gone (spec §4.4: no looping animation)`

---

### Task 4: One a11y store, and heavy bodies mount on first focus

**Files:**
- Modify: `mobile/src/ui/a11y.ts`
- Create: `mobile/src/ui/useFirstFocus.ts`, `mobile/src/ui/__tests__/a11y.test.tsx`, `mobile/src/ui/__tests__/firstfocus.test.tsx`
- Modify: `mobile/app/(tabs)/read.tsx`, `mobile/app/(tabs)/memorize.tsx`
- Test: `mobile/__tests__/app/read.test.tsx`, `mobile/__tests__/app/memorize.test.tsx`

**Interfaces:**
- `a11y.ts`: a zustand store `useA11yStore` `{ reduceMotion: boolean; reduceTransparency: boolean }`, default both false. `export function refreshA11y(): void` re-reads both `AccessibilityInfo` flags (promises) into the store and installs the two listeners **once per module** (guarded by a module flag; `export function resetA11yForTests()` clears the guard, removes the listeners and resets the store). `useA11y()` = `useEffect(refreshA11y, [])` + `useA11yStore(useShallow(s => ({ reduceMotion: s.reduceMotion, reduceTransparency: s.reduceTransparency })))`. `useGlassOn`, `useIsActive` unchanged in API.
- `useFirstFocus.ts`: `export function useFirstFocus(): boolean` — true from the first render in which the enclosing screen is focused (uses the same guarded `useIsFocused` as `useScreenFocused`; no navigator → true), and stays true.
- `read.tsx`: `const ready = useFirstFocus();` the list area renders `<View style={{ minHeight: 400 }} />` until `ready`. `memorize.tsx`: the `QuranSky` block renders a `View` with `aspectRatio: 1` until `ready`.

- [ ] **Step 1: Write the failing tests**

`a11y.test.tsx`:
```tsx
it('installs the AccessibilityInfo listeners once for many mounts', ...)  // spy addEventListener; mount 20 components using useA11y → calledTimes(2)
it('does not re-render a mounted component when the flags have not changed', ...)  // Profiler commits === 1 after the promises resolve with false/false
it('updates every consumer when reduceMotionChanged fires', ...)  // capture the listener; fire true; all consumers read true
```
`firstfocus.test.tsx`:
```tsx
it('is true immediately when focused on mount', ...)            // mock expo-router useIsFocused → true
it('turns true on first focus and stays true after blur', ...)   // false → true → false: values [false, true, true]
```
`read.test.tsx` + `memorize.test.tsx`: one test each — with `useIsFocused` mocked false the surah rows / `quran-sky` are absent and the title is present; after switching the mock to true and rerendering they appear.

- [ ] **Step 2: Run** — Expected: FAIL (`useFirstFocus` missing; listeners installed per mount).
- [ ] **Step 3: Implement.** Existing tests that spy `AccessibilityInfo.isReduceMotionEnabled` per test keep working because every mount calls `refreshA11y()`; the files that `jest.mock('../a11y')` are untouched. Add `resetA11yForTests()` to `src/test-utils` only if a suite needs it.
- [ ] **Step 4: Run** `npx jest src/ui __tests__/app/read.test.tsx __tests__/app/memorize.test.tsx __tests__/app/intro.test.tsx` — Expected: PASS. Then the full `npx jest`.
- [ ] **Step 5: Commit** `perf(mobile): one a11y store; the surah list and the sky mount on first focus`

---

### Task 5: Notes

- [ ] Add to `mobile/README.md` under "The native layer (phase 1b)" a short "iPad" paragraph (bottom bar is Jariya's on iPad because iPadOS puts the system one at the top) and a "Smoother" bullet list naming the four fixes.
- [ ] Run the whole gate (`npx jest`, `npx tsc --noEmit`, `npx eslint src app __tests__`, `npx expo export --platform ios --output-dir <scratch>`).
- [ ] Commit `docs(mobile): iPad bar and the lag fixes in the README`.
