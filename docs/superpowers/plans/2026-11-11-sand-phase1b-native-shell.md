# Sand Phase 1b: the native shell — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Phase 1's hand-built tab bar with the system tab bar (search tab, now-playing accessory), and introduce the SwiftUI/SF Symbols/Liquid Glass adapters that later phases build on.

**Architecture:** `expo-router/native-tabs` owns the tab bar; `NativeTabs.BottomAccessory` hosts the now-playing pill on iOS 26 and the old floating pill remains the fallback elsewhere. Three adapters in `src/ui/native/` (`SegmentedControl`, `Symbol`, the glass switch inside `Glass`) render the system control on iOS and the existing React Native component everywhere else, with identical props and accessibility. One jest setup file mocks the native packages so route tests keep finding controls by role and label.

**Tech Stack:** Expo SDK 58 (Expo Go), expo-router 58 (`native-tabs`, `Stack.SearchBar`), `@expo/ui ~58.0.27`, `expo-symbols ~58.0.4`, `expo-glass-effect ~58.0.5`, react-native-screens 4.30, jest-expo + RNTL v14 (async `render`).

**Spec:** `docs/superpowers/specs/2026-11-11-sand-redesign-design.md` — §3 (navigation) and §4.5 (the native layer) are the binding sections; §4.3–4.4 were amended with them.

## Global Constraints

- Expo Go only: no native code, no config plugins that need a dev build. `@expo/ui`, `expo-symbols`, `expo-glass-effect` and native tabs are all "Included in Expo Go".
- Colours and fonts come only from `useJariya()` tokens and `src/theme/type.ts`; never a literal colour.
- Contrast ≥ 4.5:1 for text and ≥ 3:1 for UI, in light and dark, for every palette family (`noor`, `nightGold`, `sand`).
- No spinners; Quran text never animates, blurs or glows; every screen keeps its retry card; Reduce Motion is respected.
- Glass (either path) is off when `useGlassOn()` is false.
- Copy lives in `mobile/src/copy.ts` and never says "daily portion".
- In `mobile/`, never run `prettier --write` on existing files.
- Navigation: `router.dismissTo('/(tabs)/today')` rather than `replace`; moved files keep their URLs (`/search` must still resolve).
- Tests: RNTL v14 — `await render(...)`, `await fireEvent...`; `src/test-utils/waitFor.ts` (`until`) for async; `localDate()` not a hard-coded date.
- Test command for a task: `cd mobile && npx jest <paths>`; the whole-suite gate is `npx jest`, `npx tsc --noEmit`, `npx eslint src app __tests__` (0 errors; the two pre-existing `import/no-duplicates` warnings in `__tests__/app/today.test.tsx` are known).
- Commit per task with the trailer `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`; the author identity is set by `git -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)"` as in `eb34130`.
- Never stage `supabase/config.toml`; never print `.env` contents.

## Review Focus

1. `router.navigate('/settings')` from a pushed stack screen and the `/search` deep link each land on the right tab with a single tab shell on the stack (Phase 1's I1 regression). — Task 2 test.
2. Audio is playing, the user scrolls so the bar minimises: the accessory goes compact, still shows play/pause, and tapping it opens the playing reader; the content's last card is not covered. — Task 3 tests (placement `inline`/`regular`; `useNowPlayingInset` is 0 on the accessory path).
3. Switching theme at runtime recolours the native bar: `tintColor`, `labelStyle.color` and the Android colours track `useJariya()` and pass contrast in every family and mode. — Task 2 test.
4. Reduce Transparency, Reduce Motion or "Reduce glass" on: chrome `Glass` never mounts `GlassView`, even when `isLiquidGlassAvailable()` is true. — Task 1 test.
5. Android (no Liquid Glass): the segmented fallback keeps 44 pt targets, the now-playing pill floats above the Material bar, and `Symbol` renders the SVG icon. — Tasks 1 and 3 tests.

---

### Task 1: Packages, the jest native mocks, and the adapters

**Files:**
- Modify: `mobile/package.json` (dependencies via `npx expo install`; `jest.setupFiles` gains `<rootDir>/jest.setup.ts`)
- Create: `mobile/jest.setup.ts`
- Create: `mobile/src/ui/native/liquidGlass.ts`
- Create: `mobile/src/ui/native/Symbol.tsx`
- Create: `mobile/src/ui/native/SegmentedControl.tsx`
- Modify: `mobile/src/ui/Glass.tsx` (the `ChromeGlass` path only)
- Test: `mobile/src/ui/native/__tests__/liquidGlass.test.ts`, `symbol.test.tsx`, `segmentedcontrol.test.tsx`; extend `mobile/src/ui/__tests__/glass.test.tsx`

**Interfaces:**
- Consumes: `useGlassOn()` from `src/ui/a11y.ts`; `Icon`, `IconName` from `src/ui/icons.tsx`; `SegmentedPill` (`src/ui/sand/SegmentedPill.tsx`) and `Segmented` (`src/ui/Segmented.tsx`); `type as font` from `src/theme/type.ts`; `useJariya()`.
- Produces:
  - `liquidGlassAvailable(): boolean` — `Platform.OS === 'ios' && isLiquidGlassAvailable()`.
  - `useLiquidGlass(): boolean` — `liquidGlassAvailable() && useGlassOn()`.
  - `Symbol({ name: IconName; size?: number; color: string; weight?: 'regular' | 'medium' | 'semibold' | 'bold' })` — iOS with a mapped SF name renders `SymbolView` (`tintColor={color}`, `fallback={<Icon/>}`); otherwise `<Icon name size color />`. Export `SF: Partial<Record<IconName, string>>`.
  - `SegmentedControl<T extends string>({ options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string; hideLabel?: boolean })` — iOS: `Host` + `Picker`; otherwise `SegmentedPill` when `options.length <= 3`, else `Segmented` (its 2-column grid). Calls `haptics.select()` when the selection changes.

- [ ] **Step 1: Install the packages**

Run: `cd mobile && npx expo install @expo/ui expo-symbols expo-glass-effect`
Expected: `package.json` gains `"@expo/ui": "~58.0.27"`, `"expo-symbols": "~58.0.4"`, `"expo-glass-effect": "~58.0.5"` (the pins from `expo/bundledNativeModules.json`). Do not run `npx expo install --fix` on anything else.

- [ ] **Step 2: Write the jest setup file and register it**

`mobile/jest.setup.ts` mocks, with `jest.mock`:
- `@expo/ui/swift-ui`: `Host` → `View` passing `style`, `testID="swiftui-host"`; `Text` → RN `Text` carrying its `modifiers` prop; `Picker` → a `View` with `accessibilityRole="radiogroup"` and `accessibilityLabel={label}` whose children are re-rendered as `Pressable`s with `accessibilityRole="radio"`, `accessibilityLabel` = the child's text, `accessibilityState={{ selected: tag === selection }}`, `onPress={() => onSelectionChange(tag)}`, where `tag` is read from the child's `modifiers` entry `{ $type: 'tag', value }`; `Button`, `Slider`, `Switch`, `Gauge`, `Menu`, `ContextMenu`, `BottomSheet`, `Group`, `VStack`, `HStack` → `View` passthroughs (so later phases can mock less).
- `@expo/ui/swift-ui/modifiers`: a `Proxy` whose every property is a function `(...params) => ({ $type: name, params })`, and `tag(value)` returns `{ $type: 'tag', value }`.
- `expo-symbols`: `SymbolView` → renders `fallback` if given, else a `View` with `testID={\`symbol-${name}\`}`; records `name`, `tintColor`, `size`, `weight` as props.
- `expo-glass-effect`: `GlassView` → `View` with `testID="glass-view"`; `GlassContainer` → `View`; `isLiquidGlassAvailable: jest.fn(() => false)`.

Add `"<rootDir>/jest.setup.ts"` to `package.json` → `jest.setupFiles` after the FlashList entry. (`setupFiles` runs before the test framework; `jest.mock` calls at module scope are fine there.)

Run: `cd mobile && npx jest src/ui/__tests__/glass.test.tsx`
Expected: PASS, unchanged (the setup file loads without error).

- [ ] **Step 3: Failing tests for `liquidGlass`**

`src/ui/native/__tests__/liquidGlass.test.ts`:
- `liquidGlassAvailable is false when expo-glass-effect says no` (default mock → `false`).
- `liquidGlassAvailable is true only on iOS when expo-glass-effect says yes` (`isLiquidGlassAvailable.mockReturnValue(true)`, `Platform.OS` mocked `'ios'` → `true`; `'android'` → `false`).
- `useLiquidGlass is false while glass is reduced even when available` (mock `../a11y` `useGlassOn` → `false`, `isLiquidGlassAvailable` → `true`; `renderHook` → `false`).

Run: `npx jest src/ui/native/__tests__/liquidGlass.test.ts` — Expected: FAIL, "Cannot find module '../liquidGlass'".

- [ ] **Step 4: Implement `src/ui/native/liquidGlass.ts`**; run the test — Expected: PASS 3/3.

- [ ] **Step 5: Failing tests for `Symbol`**

`src/ui/native/__tests__/symbol.test.tsx`:
- `renders the SF Symbol on iOS with the token colour` — `<Symbol name="gear" color="#48380F" />` → `getByTestId('symbol-gearshape')` with `props.tintColor === '#48380F'`, `size === 22`.
- `renders the SVG icon on Android` — `Platform.OS = 'android'` → `queryByTestId(/^symbol-/)` is null and the `Icon` svg is present (query `UNSAFE_getByType(Icon)`).
- `renders the SVG icon for a name with no SF mapping` — `name="none"` on iOS.
- `every IconName except 'none' has an SF name` — iterate the `IconName` list used by `icons.tsx` (export `ICON_NAMES` from `icons.tsx` if it does not exist) and assert `SF[name]` is a non-empty string.

Run — Expected: FAIL, module not found.

- [ ] **Step 6: Implement `src/ui/native/Symbol.tsx`**

The `SF` map (SF Symbols 6 names): `sun: 'sun.max'`, `book: 'book'`, `dumbbell: 'dumbbell'`, `gear: 'gearshape'`, `search: 'magnifyingglass'`, `play: 'play.fill'`, `pause: 'pause.fill'`, `close: 'xmark'`, `check: 'checkmark'`, `bookmark: 'bookmark'`, `settings: 'slider.horizontal.3'`, `chevron: 'chevron.right'`, `share: 'square.and.arrow.up'`, `trash: 'trash'`, `person: 'person'`, `people: 'person.2'`, `profiles: 'person.crop.circle'`, `star: 'star.fill'`, `sparkle: 'sparkles'`, `heart: 'heart'`, `info: 'info.circle'`, `mic: 'mic'`, `palette: 'paintpalette'`, `mode: 'circle.lefthalf.filled'`, `glass: 'drop'`, `bell: 'bell'`, `download: 'arrow.down.circle'`, `file: 'doc'`, `language: 'globe'`, `list: 'list.bullet'`, `lock: 'lock'`, `mail: 'envelope'`, `shield: 'checkmark.shield'`, `target: 'scope'`, `layout: 'rectangle.grid.1x2'`, `sound: 'speaker.wave.2'`, `round: 'circle'`. (`none` has no entry.) If `icons.tsx` has names not listed here, map them to the closest SF Symbol and list them in the report.

Run — Expected: PASS 4/4.

- [ ] **Step 7: Failing tests for `SegmentedControl`**

`src/ui/native/__tests__/segmentedcontrol.test.tsx` (options Alpha/Beta/Gamma unless stated):
- `iOS renders a SwiftUI segmented Picker inside a Host and reports selection` — `getByTestId('swiftui-host')`; `getByRole('radio', { name: 'Beta' })` has `accessibilityState.selected === false`; press it → `onChange('b')`; the Picker's `modifiers` include `{ $type: 'pickerStyle', params: ['segmented'] }`; each option `Text` has a `font` modifier with `family: font.uiMedium` and `textStyle: 'body'`.
- `iOS keeps the group label for screen readers` — the radiogroup's `accessibilityLabel === 'Mode'`.
- `Android renders the SegmentedPill for three options with 44 pt targets` — `Platform.OS='android'`: `getByTestId('segmented-pill')`; the radio's flattened style has `minHeight >= 44`.
- `Android renders the grid for four options` — `getByTestId('segmented-grid')`.
- `selecting a new value fires a selection haptic; re-selecting does not` — mock `../../haptics`.

Run — Expected: FAIL, module not found.

- [ ] **Step 8: Implement `src/ui/native/SegmentedControl.tsx`**

iOS: `<Host matchContents={{ vertical: true }} style={{ width: '100%' }} seedColor={j.goldText}>` → `<Picker modifiers={[pickerStyle('segmented')]} label={hideLabel ? undefined : label} selection={value} onSelectionChange={handle}>` → one `<Text key={o.value} modifiers={[tag(o.value), font({ family: font.uiMedium, textStyle: 'body' })]}>{o.label}</Text>` per option. Wrap the Host in a `View` with `accessibilityLabel={label}` only if the mock/real Picker does not carry it (the test reads it from the radiogroup — set it on the Picker's `label` and keep `hideLabel` for the visible caption, matching `Segmented`'s meaning). `handle(v)`: if `v !== value` → `void haptics.select()`; always `onChange(v)`.

Run — Expected: PASS 5/5.

- [ ] **Step 9: Failing test for Liquid Glass in `Glass`**

Append to `src/ui/__tests__/glass.test.tsx`:
- `chrome glass uses the system GlassView when Liquid Glass is available` — `isLiquidGlassAvailable → true`, glass on → `<Glass kind="chrome" testID="g" />` renders `getByTestId('glass-view')` and no `BlurView`.
- `card glass never uses GlassView` — same mocks, `kind="card"` → `queryByTestId('glass-view')` is null.
- `chrome glass falls back to the blur when glass is reduced` — `isLiquidGlassAvailable → true`, `useGlassOn → false` → no `glass-view` (the existing solid/blur path).

Run — Expected: the first test FAILS (no `glass-view`).

- [ ] **Step 10: Implement in `Glass.tsx`**: in `ChromeGlass`, when `useLiquidGlass()` is true render `<GlassView glassEffectStyle="regular" colorScheme={j.dark ? 'dark' : 'light'} style={[frame, style]}>{children}</GlassView>` (use whatever dark flag `useJariya()` exposes; if none, omit `colorScheme`); keep the border/shadow frame; otherwise the existing path. Run the glass tests — Expected: PASS.

- [ ] **Step 11: Suite and commit**

Run: `cd mobile && npx jest && npx tsc --noEmit && npx eslint src app __tests__`
Expected: all green (0 lint errors).

```bash
git add mobile/package.json mobile/package-lock.json mobile/jest.setup.ts mobile/src/ui/native mobile/src/ui/Glass.tsx mobile/src/ui/__tests__/glass.test.tsx mobile/src/ui/icons.tsx
git commit -m "feat(mobile): native adapters: SF Symbols, SwiftUI segmented control, Liquid Glass chrome"
```

---

### Task 2: The system tab bar and the Search tab

**Files:**
- Modify: `mobile/app/(tabs)/_layout.tsx`
- Create: `mobile/app/(tabs)/search/_layout.tsx`, `mobile/app/(tabs)/search/index.tsx`
- Delete: `mobile/app/search.tsx`
- Modify: `mobile/app/_layout.tsx` (drop `<Stack.Screen name="search" />`)
- Modify: `mobile/src/ui/ComingSoon.tsx` (drop the `top`/pushed variant; it is a tab-root placeholder only), `mobile/src/ui/__tests__/profilebutton.test.tsx` (drop the pushed-screen test), `mobile/src/copy.ts` (`searchPlaceholder: 'Search the Qur’an'`)
- Modify: `mobile/jest.setup.ts` only if Step 2 shows native tabs do not render under jest (see the ruling below)
- Test: `mobile/__tests__/app/navigation.test.tsx`, `mobile/__tests__/app/settings.test.tsx` (route fixtures), new `mobile/__tests__/app/tabs-layout.test.tsx`

**Interfaces:**
- Consumes: `useJariya()`; `type as font`; `copy`; `NativeTabs` from `expo-router/native-tabs`; `Stack`, `Stack.SearchBar`, `Stack.Title` from `expo-router`.
- Produces: the `(tabs)` layout renders `NativeTabs` with triggers in this order: `today`, `read`, `memorize`, `settings`, `search` (`role="search"`). `NowPlaying` is still mounted as a sibling in this task (Task 3 moves it). The `/search` URL resolves to `(tabs)/search/index`.

- [ ] **Step 1: Failing layout test**

`__tests__/app/tabs-layout.test.tsx` renders `app/(tabs)/_layout.tsx` with `renderRouter` (stub each tab screen with a `Text`) and asserts, via `UNSAFE_getByType(NativeTabs)` props and its `Trigger` children:
- five triggers named `today`, `read`, `memorize`, `settings`, `search`, in that order; `search` has `role="search"`;
- labels Today, Read, Practice, Settings, Search;
- `Icon` `sf` is `{ default: 'sun.max', selected: 'sun.max.fill' }` for `today` (and `book`, `dumbbell`, `gearshape` likewise), with `md` `light_mode`, `menu_book`, `fitness_center`, `settings`; `search` has no Icon (the role supplies it);
- `minimizeBehavior === 'onScrollDown'`; `tintColor === j.ink` and `labelStyle` equals `{ fontFamily: font.uiMedium, color: j.ink }` for the sand light palette, and re-render with the `nightGold` dark palette changes both (Review Focus 3); `indicatorColor === j.tabActive`, `backgroundColor === j.card`, `iconColor` `{ default: j.muted, selected: j.ink }`.

Run — Expected: FAIL (the layout still uses `Tabs` from `js-tabs`).

- [ ] **Step 2: Spike: does `NativeTabs` render its screens under `renderRouter`?**

Write a throwaway test (not committed) that renders a two-trigger `NativeTabs` with `renderRouter` and looks for the first screen's text. **Ruling to apply:** if the screen text renders, continue without a mock. If it does not (react-native-screens' native tab host has no jest implementation), add to `jest.setup.ts` a mock of `expo-router/native-tabs` that maps `NativeTabs` → `Tabs` from `expo-router/js-tabs` (passing `screenOptions={{ headerShown: false }}`, rendering a minimal bar of `Pressable`s with `accessibilityRole="tab"`, the trigger's `Label` text and `accessibilityState.selected`), `NativeTabs.Trigger` → `Tabs.Screen`, `Trigger.Icon`/`Label`/`Badge` → `null`-rendering components whose props stay inspectable, and `NativeTabs.BottomAccessory` → a `View` rendering its children with `usePlacement: () => 'regular'`. Record which path was taken in the report; the controller ledgers it.

- [ ] **Step 3: Implement the layout**

`app/(tabs)/_layout.tsx`: per §3 of the spec. Keep the `NowPlaying` sibling and the outer `View` for now. Run the layout test — Expected: PASS.

- [ ] **Step 4: Failing navigation tests**

In `__tests__/app/navigation.test.tsx`:
- replace the search-pill test with `the /search deep link opens the Search tab` (`initialUrl: '/search'` → `getByText('Coming in the next update')`, and the router's state has one `(tabs)` entry);
- add `opening Settings from the avatar on Read leaves a single tab shell` (`initialUrl: '/read'`, press `Profile and settings`, assert `screen.getByText('Sign out')` and that `router.getState()`/the rendered pathname stack holds exactly one `(tabs)` route — reuse the stack-inspection approach already in this file or in `done-stack.test.tsx`).
Update route fixtures in `navigation.test.tsx` and `settings.test.tsx` that list `search: ...` to `'(tabs)/search/_layout'` and `'(tabs)/search/index'`.

Run — Expected: FAIL (no `(tabs)/search` route yet).

- [ ] **Step 5: Implement the Search tab**

`app/(tabs)/search/_layout.tsx`: `<Stack screenOptions={{ headerLargeTitle: true, headerTransparent: true, headerBlurEffect: 'regular', headerTintColor: j.ink, headerLargeTitleStyle: { fontFamily: font.display, color: j.ink }, headerTitleStyle: { fontFamily: font.uiSemiBold, color: j.ink }, contentStyle: { backgroundColor: j.bg } }} />`. (Use the display family name exported by `src/theme/type.ts`.)
`app/(tabs)/search/index.tsx`: `<Stack.Title large>{copy.search}</Stack.Title>`, `<Stack.SearchBar placeholder={copy.searchPlaceholder} placement="automatic" onChangeText={setQuery} />`, then a `ScrollView contentInsetAdjustmentBehavior="automatic"` with the "Coming in the next update" `Glass` card (lift the card into `ComingSoon`'s body export, or reuse `ComingSoon` with no `top`). Delete `app/search.tsx`; remove `name="search"` from the root stack; simplify `ComingSoon` to `{ title }` only and delete the pushed-screen test.

Run the navigation and settings tests — Expected: PASS.

- [ ] **Step 6: Suite and commit**

Run: `cd mobile && npx jest && npx tsc --noEmit && npx eslint src app __tests__` — Expected: green.

```bash
git add -A mobile/app mobile/src/ui/ComingSoon.tsx mobile/src/ui/__tests__/profilebutton.test.tsx mobile/src/copy.ts mobile/jest.setup.ts mobile/__tests__/app
git commit -m "feat(mobile): the system tab bar with a Search tab"
```

---

### Task 3: Now playing as a bottom accessory; remove the hand-built bar

**Files:**
- Modify: `mobile/app/(tabs)/_layout.tsx`, `mobile/src/ui/NowPlaying.tsx`, `mobile/src/ui/LargeTitle.tsx`, `mobile/src/ui/ComingSoon.tsx`, `mobile/src/state/reset.ts`, `mobile/app/(tabs)/today.tsx`, `read.tsx`, `memorize.tsx`, `settings.tsx`
- Delete: `mobile/src/ui/TabBar.tsx`, `mobile/src/ui/sand/SearchPill.tsx`, `mobile/src/ui/sand/tabBarLayout.ts`, `mobile/src/state/tabBar.ts`, `mobile/src/ui/__tests__/tabbar.test.tsx`, `mobile/src/ui/sand/__tests__/searchpill.test.tsx`
- Test: `mobile/src/ui/__tests__/nowplaying.test.tsx` (rewrite the lift/tuck cases), `mobile/src/ui/__tests__/largetitle.test.tsx`, `mobile/__tests__/app/tabs-layout.test.tsx`

**Interfaces:**
- Consumes: `NativeTabs.BottomAccessory` and its `usePlacement()`; `liquidGlassAvailable()` (Task 1); `usePlayer`, `useRecitation`, `useChapters` as `NowPlaying` uses today.
- Produces:
  - `NowPlayingAccessory({ reciterId })` — content for the accessory: at `'regular'` the current pill content (surah, ayah, progress line, play/pause, stop; tapping opens the reader at the playing ayah); at `'inline'` a compact row: surah name, progress line, play/pause only. No `Glass`, no absolute positioning, no lift animation — the system draws and places it. Returns `null` when `nowPlayingVisible` is false.
  - `NowPlaying({ reciterId })` — the fallback floating pill, as today but lifted by `FALLBACK_BAR = Platform.select({ ios: 49, android: 80, default: 56 }) + insets.bottom + 8` instead of the tuck-driven `barRow`.
  - `useNowPlayingInset(): number` — `0` when `liquidGlassAvailable()`, else `HEIGHT + GAP` while a chapter is loaded.
  - `LargeTitle` loses `tabBarScroll`; its scroll view gets `contentInsetAdjustmentBehavior="automatic"`; a `background` is drawn behind the scroll view (`zIndex: -1`) so the scroll view stays the screen's first scrollable child; `collapsable={false}` on the root.

- [ ] **Step 1: Failing accessory tests** (in `nowplaying.test.tsx`; mock `expo-router/native-tabs`'s `usePlacement` per case)
- `the accessory at regular placement shows surah, ayah, play/pause and stop`.
- `the accessory at inline placement shows the surah and play/pause only` (no Stop button; the progress line present).
- `tapping the accessory opens the reader at the playing ayah` (same route as today).
- `the accessory renders nothing when nothing is loaded`.
- `useNowPlayingInset is 0 when Liquid Glass is available` and `reserves the pill height otherwise`.
- Replace the three tuck/lift tests (`sits 8 pt above the tab bar…`, `springs its lift…`, `snaps its lift…`) with `the fallback pill sits above the system bar` (iOS: `bottom === 49 + insets.bottom + 8`).

Run — Expected: FAIL (no `NowPlayingAccessory`).

- [ ] **Step 2: Implement `NowPlaying.tsx`**: factor the pill body into `PillContent({ compact })`; add `NowPlayingAccessory`; rewrite the fallback's lift; remove `useTabBar`/`barRow` imports. Run — Expected: PASS.

- [ ] **Step 3: Failing layout test additions** (`tabs-layout.test.tsx`)
- `mounts the now-playing accessory inside NativeTabs.BottomAccessory when Liquid Glass is available` (`isLiquidGlassAvailable → true` → `UNSAFE_getByType(NativeTabs.BottomAccessory)` contains `NowPlayingAccessory`; no floating `NowPlaying`).
- `falls back to the floating pill without Liquid Glass`.

Run — Expected: FAIL.

- [ ] **Step 4: Implement the layout switch**; run — Expected: PASS.

- [ ] **Step 5: Failing `LargeTitle` tests**
- `the scroll view adjusts its insets automatically` (`contentInsetAdjustmentBehavior === 'automatic'`).
- `a background sits behind the scroll view` (the background wrapper is rendered after the scroll view with `zIndex: -1`, or before it with `position: 'absolute'` — assert the scroll view is the first child with `testID="large-title-scroll"` among the root's children that are scrollables).
- Remove the `tabBarScroll` test.

Run — Expected: FAIL.

- [ ] **Step 6: Implement**: `LargeTitle` changes; tab screens pass `bottomInset={nowPlayingInset}` (drop `110 +`); `ComingSoon` drops its `bottomInset`; `reset.ts` drops `resetTabBar`; delete the five files and two test files; `grep -rn "tabBarLayout\|useTabBar\|SearchPill\|TabBar\b\|barRow\|onScrollWorklet\|tabBarScroll" mobile/src mobile/app mobile/__tests__` returns nothing.

Run: `npx jest src/ui __tests__/app` — Expected: PASS.

- [ ] **Step 7: Suite and commit**

Run: `cd mobile && npx jest && npx tsc --noEmit && npx eslint src app __tests__` — Expected: green.

```bash
git add -A mobile/src mobile/app mobile/__tests__
git commit -m "feat(mobile): now playing rides the system tab bar; the hand-built bar is gone"
```

---

### Task 4: Adopt the adapters where the controls already exist

**Files:**
- Modify: `mobile/app/(tabs)/settings.tsx`, `mobile/app/family/goal.tsx`, `mobile/app/family/daily-goal.tsx`, `mobile/src/features/family/AddChildForm.tsx`, `mobile/src/features/family/TargetForm.tsx` (`Segmented`/`SegmentedPill` → `SegmentedControl`)
- Modify: `mobile/app/(tabs)/settings.tsx`, `mobile/src/features/account/AccountSection.tsx`, `mobile/src/ui/SettingsGroup.tsx` and any other `src/ui`/`app` file that renders `<Icon` for a row or button icon (not the brand marks, not the reader's Quran-adjacent controls): `Icon` → `Symbol` with the same `name`, `color`, `size`.
- Test: the existing route tests for these screens (`settings.test.tsx`, `family.test.tsx`, `child.test.tsx`, `today.test.tsx`) must still pass unchanged; add one assertion each in `settings.test.tsx` and `child.test.tsx` that the control renders inside a `swiftui-host` on iOS.

**Interfaces:**
- Consumes: `SegmentedControl`, `Symbol` (Task 1).
- Produces: no new interfaces. `Segmented`, `SegmentedPill` and `Icon` remain as the fallbacks and for files not listed.

- [ ] **Step 1: Failing assertions** — add to `settings.test.tsx` (`the theme control is a SwiftUI segmented control on iOS`) and `child.test.tsx` (`the main-goal control is a SwiftUI segmented control on iOS`): `getAllByTestId('swiftui-host').length >= 1`. Run — Expected: FAIL.
- [ ] **Step 2: Replace the controls and icons** file by file; keep every `label`/`hideLabel`/`accessibilityLabel`. Run the four route test files — Expected: PASS with no changes to the existing assertions (they find radios by role and name).
- [ ] **Step 3: Suite and commit**

Run: `cd mobile && npx jest && npx tsc --noEmit && npx eslint src app __tests__` — Expected: green.

```bash
git add -A mobile/src mobile/app mobile/__tests__
git commit -m "feat(mobile): system segmented controls and SF Symbols in Settings and the family forms"
```

---

### Task 5: Notes and the stage check

**Files:**
- Modify: `mobile/README.md` (Sand notes: a "Native layer" paragraph naming the adapters, the jest setup file, and the iOS 26 / fallback rule), `docs/CREDITS.md` only if a new asset was added (none expected).

- [ ] **Step 1: Write the README paragraph** (≤ 12 lines).
- [ ] **Step 2: Stage check**

Run, from `mobile/`: `npx jest 2>&1 | tail -5`, `npx tsc --noEmit`, `npx eslint src app __tests__`, `npx expo export --platform ios --output-dir /tmp/claude-1000/-home-erowmajor-Documents-Jariya-Quranstudy/01820aca-c941-4d51-96d2-3707af375c3d/scratchpad/export-1b 2>&1 | tail -3`.
Expected: jest all passing; tsc silent; eslint 0 errors; export ends with the bundle summary and no error.

- [ ] **Step 3: Commit**

```bash
git add mobile/README.md
git commit -m "docs(mobile): the native layer in the Sand notes"
```
