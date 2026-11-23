# Sand Redesign, Phase 1: Design System and Shell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the `sand` theme (light and dark, contrast-tested), the new fonts, a layout hook, the base components, and a four-tab shell with a floating tab pill and search pill, so every later phase can build screens from them.

**Architecture:**
- The existing theme works through named tokens in `Jariya` (`palettes.ts`). A new `sand` family fills the existing tokens with the reference design's values and adds the new tokens, so the whole app re-skins at once.
- New components live in `src/ui/sand/`.
- Navigation keeps the same URLs (`/settings`, `/family`, `/memorize` stay) while the tabs change to Today, Read, Practice, Settings.

**Tech Stack:** Expo SDK 58, expo-router 58 (`expo-router/js-tabs`), Reanimated 4, react-native-svg, zustand (persisted), jest-expo + RNTL v14.

**Spec:** `docs/superpowers/specs/2026-11-11-sand-redesign-design.md`

## Global Constraints

**Display and type**
- Expo Go only.
- Contrast is at least 4.5:1 for text and 3:1 for UI, in light and dark, checked by tests.
- No spinners (Shimmer).
- Quran text is never restyled and never animates.
- Reduce Motion is respected.
- All type scales with Dynamic Type; fixed-height controls cap text at 1.3×.

**Copy and formatting**
- Copy lives in `mobile/src/copy.ts` and never says "daily portion".
- In `mobile/` never run `prettier --write` on existing files (no config; it rewrites quotes). New files may use `npx prettier --single-quote --print-width 110 --trailing-comma all --write <new files only>`.

**Tests and commits**
- Tests use `src/test-utils/waitFor.ts`, and jest runs with `--forceExit`.
- Commit with `git -c user.name=terrospark -c user.email=123837678+terrospark@users.noreply.github.com commit`. The message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Never stage `supabase/config.toml`.

**Colour values**
- Use the token values in spec §4.1 exactly.
- Values marked ★ there are deliberate contrast adjustments.

## Review Focus

1. **Persisted theme.** A device that stored `family: 'noor'` moves to `sand` once; a later choice is kept. Task 1 tests the migration.
2. **Dark sand.** Every text and UI pair passes in dark as well as light. Task 1 tests both.
3. **Narrow phones.** Four tabs plus the search pill fit at 320, 375 and 390 pt without clipping or overlap. Task 6 tests the widths.
4. **Deep links.** `/settings`, `/family` and `/memorize` keep working, and stay behind `Stack.Protected`, after the move. Task 7 tests them.
5. **Tab bar behaviour.** Tucking on scroll and Reduce Motion (the capsule jumps instead of sliding) still work. Task 6 tests both.

---

### Task 1: The `sand` palette

**Files:**
- Modify: `mobile/src/theme/palettes.ts`, `mobile/src/theme/settings.ts`, `mobile/app/settings.tsx` (the Theme choice gains Sand)
- Test: `mobile/src/theme/__tests__/contrast.test.ts` (extend), `mobile/src/theme/__tests__/theme.test.tsx` (extend)

**Interfaces:**
- `Family` becomes `'noor' | 'nightGold' | 'sand'`.
- `Jariya` gains these required fields (every family fills them):
  - surfaces: `card`, `cardBorder`, `sheet`;
  - gold: `gold`, `goldText`, `goldBadge`, `goldFaint`;
  - controls: `sand`, `tabActive`, `chipOn`;
  - teal: `teal`, `tealGraphic`, `tealInk`, `tealDeep`, `tealOutline`;
  - warm accents: `flame`, `flameText`;
  - washes: `washes: { practice: string[]; banner: string[]; progress: string[]; reflect: string[] }`. Each is an ordered list of colour stops.
- For `noor` and `nightGold`, fill the new fields from their existing tokens (for example `card = surface`, `cardBorder = outline` at low alpha, `teal = accent`). Nothing else about those families changes.
- `useThemeSettings` default `family` is `'sand'`. Persist `version: 2` with `migrate: (state, version) => version < 2 ? { ...state, family: 'sand' } : state`.

**Sand values.** Light: spec §4.1. The existing tokens map as follows:
- `bg #FCFBF9`, `ink #48380F`, `soft #695218`, `muted #6F5F3A`, `accent #8A6510`;
- `buttonFill #4D2801`, `buttonInk #FFFCF6`, `ringTrack #EBE2D5`;
- `glassTop rgba(255,255,255,0.95)`, `glassBottom rgba(255,255,255,0.7)`, `glassEdge #E8E3DA`;
- `stream2 #0A7F84`, `stream3 #7A4E9A`, `error #B3261E`;
- `sky` four warm cream tints close to `bg`.

Dark: spec §4.1 values (`bg #14110B`, `card #1E1A12`, `sheet #1A160E`, `cardBorder #302A1D`, `ink #F3E9D2`, `soft #D8C9A3`, `muted #B6A57C`, `goldText #E3BE5E`, `teal #3CC4C9`, `tealInk #7EDAD6`, and so on). Choose the remaining dark tokens so that every pair below passes.

**Contrast pairs to test, in both modes:**
- `ink`, `soft`, `muted`, `goldText`, `tealInk`, `accent` and `flameText` on `bg`, `card` and `sheet` (≥ 4.5);
- `buttonInk` on `buttonFill` (≥ 4.5);
- white (light) or `bg` (dark) on `teal` (≥ 4.5);
- `soft` and `ink` on `sand` (≥ 4.5);
- `gold`, `tealGraphic` and `outline` against `bg` (≥ 3).

- [ ] **Step 1: Write failing tests.**
  - `it('sand passes the text and UI contrast pairs in light and dark')`, as above.
  - `it('every family fills every new token')`: for each family and mode, every key in a `NEW_TOKENS` list is a non-empty string (washes non-empty arrays).
  - `it('migrates a stored noor theme to sand once, then keeps later choices')`: call the persist `migrate` with `{family:'noor'}` at version 1, expecting `sand`. Call it at version 2 with `{family:'noor'}` and expect `noor`.
  - `it('the default theme is sand')`.
- [ ] **Step 2: Run** `cd mobile && npx jest src/theme --forceExit`. Expected: FAIL.
- [ ] **Step 3: Implement** the palette, the settings default and migration, and add "Sand" to the Theme choice in `app/settings.tsx`. If a pair fails, adjust the dark token, never the test.
- [ ] **Step 4: Run** the full jest suite, tsc and lint. Fix tests that relied on the old default (set the family explicitly in those tests). Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): the sand theme, light and dark`.

### Task 2: Fonts and type tokens

**Files:**
- Create: `mobile/src/theme/type.ts`, `mobile/assets/fonts/*` (the new TTFs and their OFL licence files)
- Modify: `mobile/app/_layout.tsx` (the font map), `mobile/package.json` (only if a package is needed to obtain the files)
- Test: `mobile/src/theme/__tests__/type.test.ts`

**Interfaces:**
- Produces `type` (a frozen object):
  - `display: 'Fraunces-SemiBold'` (page titles)
  - `ui: 'Figtree-Regular'`, `uiMedium: 'Figtree-Medium'`, `uiSemiBold: 'Figtree-SemiBold'`
  - `reading: 'CrimsonPro-Regular'`, `readingBold: 'CrimsonPro-SemiBold'` (tafsir text)
- Produces `scale` with `title: 32`, `heading: 22`, `body: 17`, `small: 14` and `caption: 12`, as point sizes.
- Existing families (`Sora`, `Inter`, `AmiriQuran`, `NotoKufi`) stay registered; later phases migrate screens to `type`.

**Ruling for this plan (ledger it):** the display font is Fraunces, the UI font is Figtree and the reading serif is Crimson Pro. Their glyphs are close to the reference. The choice is revisited at the fidelity check (Task 8) and can be swapped by changing `type.ts` and the font map only.

- [ ] **Step 1: Write the failing test.**
  - `it('every family in type.ts is registered in the font map')`: import the font map from `_layout.tsx` (export it as `fonts`) and expect each `type.*` value to be a key.
  - `it('ships an OFL licence file for each new family')`: read `assets/fonts` and expect files `OFL-Fraunces.txt`, `OFL-Figtree.txt`, `OFL-CrimsonPro.txt`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** Obtain the TTFs with `npm view`/`npm pack` from `@expo-google-fonts/fraunces`, `@expo-google-fonts/figtree` and `@expo-google-fonts/crimson-pro` into a scratch directory (not into the project's dependencies). Copy only the weights listed above, plus the OFL text, into `assets/fonts`. Register them in the font map.
- [ ] **Step 4: Run** the tests, the full suite, tsc and lint. Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): display, UI and reading fonts`.

### Task 3: Layout hook and Column

**Files:**
- Create: `mobile/src/ui/sand/useLayout.ts`, `mobile/src/ui/sand/Column.tsx`
- Test: `mobile/src/ui/sand/__tests__/layout.test.tsx`

**Interfaces:**
- `useLayout(): { isTablet: boolean; columnWidth: number; margin: number; width: number }`.
  - `isTablet` is true when the window width is at least 768.
  - `margin` is 24 on tablets and 16 otherwise.
  - `columnWidth` is `min(608, width - 2 * margin)` on tablets and `width - 2 * margin` otherwise.
- `Column` props: `{ children; style?; wide?: boolean }`. It centres its children at `columnWidth`. With `wide` it uses the full width minus the margin.

- [ ] **Step 1: Write failing tests.**
  - `it('tablet: 1194 wide gives a 608 column and 24 margins')`.
  - `it('phone: 390 wide gives a 358 column and 16 margins')`.
  - `it('a narrow tablet never exceeds width minus margins')` (width 800).
  - `it('Column centres its content and wide uses the full width')`.
  Mock `useWindowDimensions`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** both.
- [ ] **Step 4: Run** the tests, tsc and lint. Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): layout hook and centred column`.

### Task 4: Base components

**Files:**
- Create in `mobile/src/ui/sand/`: `Card.tsx`, `Row.tsx`, `SegmentedPill.tsx`, `SandButton.tsx`, `StarBadge.tsx`
- Modify: `mobile/src/ui/icons.tsx` (the icons the rows and tabs need: `target`, `sparkle`, `book`, `bell`, `shield`, `widgets` is not needed, `download`, `language`, `sun`, `people`, `mail`, `star`, `share`, `info`, `file`, `heart`, `person`, `search`, `mic`, `dumbbell`, `gear`; reuse existing ones where present; draw new ones as stroke SVGs in the same style, original artwork)
- Test: `mobile/src/ui/sand/__tests__/components.test.tsx`

**Interfaces:**
- `Card` props `{ children; style?; testID? }`: a white `card` surface, radius 24, 1 pt `cardBorder`.
- `Row` props `{ icon: IconName; label: string; subtitle?: string; onPress?: () => void; trailing?: ReactNode; last?: boolean }`:
  - at least 56 high;
  - a 24 pt `goldText` icon;
  - the label in `type.ui` 17 pt `ink`, the subtitle in 14 pt `muted`;
  - a chevron in `gold` when it has `onPress` and no `trailing`;
  - a hairline divider unless `last`.
- `SegmentedPill` props `{ options: { value: T; label: string }[]; value: T; onChange(v: T): void; label: string }`:
  - a `sand` track, radius 999;
  - a white selected pill;
  - `accessibilityRole="radiogroup"`, with radio children and a selected state;
  - 44 pt high; the selected pill slides in 200 ms (instant under Reduce Motion).
- `SandButton` props `{ label; onPress; variant: 'filled' | 'outline'; tone?: 'brown' | 'teal'; icon?: IconName; disabled?: boolean }`:
  - 52 high, fully rounded;
  - filled brown uses `buttonFill`/`buttonInk`;
  - filled teal uses `teal` with white text;
  - outline uses a `tealOutline` or `outline` border with `tealInk` or `ink` text;
  - disabled is outlined with `muted` text (not faded).
- `StarBadge` props `{ n: number; size?: number }`: an eight-pointed star in `goldBadge` with the number in white.

- [ ] **Step 1: Write failing tests.**
  - `it('Row shows icon, label, subtitle and a chevron, and is at least 56 high')`.
  - `it('Row without onPress has no chevron or button role')`.
  - `it('SegmentedPill selects, announces a radiogroup and calls onChange')`.
  - `it('SandButton variants use the right colours, and disabled is outlined with muted text')`.
  - `it('StarBadge shows its number')`.
  - `it('components use no hard-coded colours')`: read the source files and expect no `#` colour literals.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the full suite, tsc and lint. Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): sand base components`.

### Task 5: Progress ring and arc gauge

**Files:**
- Create: `mobile/src/ui/sand/ProgressRing.tsx`, `mobile/src/ui/sand/ArcGauge.tsx`
- Test: `mobile/src/ui/sand/__tests__/gauges.test.tsx`

**Interfaces:**
- `ProgressRing` props `{ value: number /* 0..1 */; size?: number; label?: string }`: a `sand` track circle with a partial arc in `ink`, round caps, starting at 12 o'clock. `accessibilityRole="progressbar"` and a label such as "Al-Fatihah, 43 percent".
- `ArcGauge` props `{ value: number; size?: number; centerTitle: string; centerCaption: string }`:
  - a three-quarter arc (270°, opening at the bottom): a `sand` track and a `tealGraphic` fill with round caps;
  - a soft glowing orb in the centre (a radial gradient from white to `washes.practice` stops);
  - the title in `tealInk` display type and the caption in `tealInk` 13 pt.
- The fill animates from 0 in 600 ms on the UI thread, and is set directly under Reduce Motion.

- [ ] **Step 1: Write failing tests.**
  - `it('ProgressRing clamps value to 0..1 and labels itself')`.
  - `it('ArcGauge shows the title and caption and exposes progress')`.
  - `it('ArcGauge value 0 and 1 render without NaN geometry')`.
  - `it('the fill is set directly under Reduce Motion')`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** with `react-native-svg` arcs (path from angle maths) and a Reanimated shared value for the fill.
- [ ] **Step 4: Run** the full suite, tsc and lint. Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): progress ring and arc gauge`.

### Task 6: Floating tab pill and search pill

**Files:**
- Modify: `mobile/src/ui/TabBar.tsx`
- Create: `mobile/src/ui/sand/SearchPill.tsx`
- Test: `mobile/src/ui/__tests__/tabbar.test.tsx` (existing; update), `mobile/src/ui/sand/__tests__/searchpill.test.tsx`

**Interfaces:**
- `TabBar` keeps its current props and its tuck-on-scroll behaviour (`useTabBar`). It now has four tabs, keyed `today | read | memorize | settings`, labelled **Today, Read, Practice, Settings**. The `memorize` route key stays; only the label changes.
- Each tab is an icon with a 44 pt target. The active tab has a `tabActive` capsule behind its icon that slides between tabs in 200 ms (instant under Reduce Motion), with its label visible beside the icon on tablets and icon-only on phones narrower than 400 pt.
- The old "Continue" round button is removed.
- `SearchPill` props `{ onPress: () => void }`: a separate floating pill to the right of the tab pill with a search icon and the text "Search". It is at least 44 high. It sits beside the tab pill on tablets, and on phones narrower than 480 pt it collapses to a 52 pt round icon button at the right of the tab pill.
- Pressing it calls `router.push('/search')` (the route is added in Task 7).
- Both pills use the `chrome` glass.

- [ ] **Step 1: Write failing tests.**
  - `it('shows Today, Read, Practice and Settings with the active tab marked selected')`.
  - `it('pressing a tab navigates; pressing the active tab does not re-navigate')`.
  - `it('fits at 320, 375 and 390 wide without overlap')` covers Review Focus 3. At each width the tab pill and the search control have disjoint frames and sit inside the window.
  - `it('the capsule moves directly under Reduce Motion')`.
  - `it('still tucks away on scroll and returns')` (the existing tuck tests keep passing).
  - `it('SearchPill pushes /search and is at least 44 high')`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** Remove the `continuePath` prop and its use.
- [ ] **Step 4: Run** the full suite, tsc and lint. Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): floating tab pill with a search pill`.

### Task 7: Four-tab navigation

**Files:**
- Move: `mobile/app/settings.tsx` to `mobile/app/(tabs)/settings.tsx`; `mobile/app/(tabs)/family.tsx` to `mobile/app/family/index.tsx`
- Create: `mobile/app/search.tsx` (a `ComingSoon` screen titled "Search" with Back above)
- Modify: `mobile/app/(tabs)/_layout.tsx` (tabs: today, read, memorize, settings), `mobile/app/_layout.tsx` (remove the `settings` stack screen; add `search` and the `family/index` stack screen inside `Stack.Protected`), the Settings screen (a **Family** row opening `/family`; its header no longer needs a Back), every test that imports the moved screens
- Modify: the Family screen gains a Back button in LargeTitle's `top` slot, since it is now a stack screen
- Test: `mobile/__tests__/app/navigation.test.tsx`

**Interfaces:**
- URLs are unchanged: `/settings`, `/family`, `/memorize`, `/today`, `/read`. New: `/search`.
- `ProfileButton` still opens `/settings` and now switches to the Settings tab.

- [ ] **Step 1: Write failing tests** with `renderRouter`.
  - `it('/settings opens the Settings tab and /family opens Family as a stack screen with Back')`.
  - `it('/memorize still opens the Practice tab')` covers Review Focus 4.
  - `it('all of them are unreachable when signed out')`: with no session the router shows the sign-in screen, not these.
  - `it('Settings has a Family row that opens /family')`.
  - `it('/search shows the coming-soon state with Back')`.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** the moves and updates. Fix every import of the moved files in tests and source.
- [ ] **Step 4: Run** the full jest suite, tsc and lint. Expected: green.
- [ ] **Step 5: Commit** `feat(mobile): four tabs (Today, Read, Practice, Settings)`.

### Task 8: Stage check and visual check

- [ ] **Step 1: Run the full checks.** Expected: all green.
  - In `mobile/`: `npx jest --forceExit`, `npx tsc --noEmit`, `npx expo lint`, and `npx expo export --platform ios` into a scratch directory, which you delete afterwards.
  - In `server/`: `npx vitest run` with the test database URL, unchanged.
- [ ] **Step 2: Visual check (not committed).** Build the web bundle (`npx expo export --platform web` into the scratchpad), serve it as before, open it in the headless browser at 1194 × 834 and at 390 × 844, and screenshot Today, Read, Practice and Settings in light and dark. Put each screenshot next to the matching reference screenshot (the tab bar, the Settings rows, the Practice page), and note every gap in spacing, colour and type. Fix gaps that belong to Phase 1 (the tab pill, the rows, the segmented pill, the gauge); list the rest for the phases that restyle those screens. Report the comparison to the user with the images.
- [ ] **Step 3: Update the README** with a short "New look (Sand)" note for the user.
- [ ] **Step 4: Commit** `docs(mobile): Sand shell notes`.
