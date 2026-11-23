# UX Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give Jariya the foundation for a premium native-iOS feel: four theme variants, glass, adaptive navigation with a tucking tab bar and iPad sidebar, platform transitions, sheets and previews, motion and haptics, the ج brand and Ripple components.

**Architecture:** A `JariyaTheme` `ThemeExtension` (built from four fixed palettes) replaces every static colour. A small component kit (`lib/core/jariya/`) provides glass surfaces, navigation, scaffolds, sheets, motion helpers, haptics and Ripple painters. Existing screens are migrated to the tokens and the new shell but keep their layouts (rebuilt in part 2).

**Tech Stack:** Flutter (Material base), Riverpod, go_router, shared_preferences, flutter_test goldens. No new packages.

**Spec:** `docs/superpowers/specs/2026-11-08-ux-foundation-design.md`

## Global Constraints

- Palette, sky-tint and glass values are exactly those in spec §4.1; text roles must be ≥ 4.5:1 against `bg` and against the glass top colour in all four variants.
- Two themes (`noor`, `nightGold`) × light/dark. Settings: Theme (default Noor) and Appearance (System / Light / Dark, default System), persisted in SharedPreferences.
- No hard-coded colours outside `lib/core/jariya/palettes.dart` when Task 3 is done (`NoorColors` deleted).
- Fonts unchanged: Sora 600, Inter 400/500/600, Amiri Quran, Noto Kufi Arabic 400/600. Layouts must not clip at text scale 1.6.
- Glass falls back to solid (glass top colour at full opacity) when reduced motion, high contrast, the Settings toggle "Reduce glass effects", or the low-end frame-time check applies. Reduced motion turns springs/morphs into 200 ms fades and stops the sheen.
- Quran text never animates, blurs or glows. The logo is one flat colour (`ink`); no gradients, shadows or outlines on it.
- Breakpoint: width ≥ 600 dp = sidebar; < 600 dp = tab bar. Tabs: Today, Read, Memorize, Words (hidden until part 3), Family.
- Full-screen routes (reader, lessons and lesson, daily portion setup, onboarding, kids, consent, profiles) use the root navigator: no tab bar or sidebar.
- Haptics no-op on web. No spinners: `CircularProgressIndicator` is replaced by `ShimmerPlaceholder` or `RippleLoader`.
- Commits authored with `-c user.name=terrospark -c user.email=123837678+terrospark@users.noreply.github.com` and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Flutter: `~/development/flutter/bin/flutter`, run from `app/`. `flutter analyze` must report "No issues found!".
- Logo files come from `/home/erowmajor/Downloads/jariya-logo-pack/` and are copied unchanged.

## Review Focus

- System appearance changes while the app is open (phone switches to dark at sunset): the app follows live when Appearance is System. Test in Task 2 (change `platformBrightness` → theme updates).
- Rotating an iPad / resizing across 600 dp keeps the selected tab and scroll position. Test in Task 6 (resize from 390 to 820 wide keeps branch index).
- Tucked tab bar must never hide content permanently: list bottom padding accounts for the expanded bar, and tapping the pill expands it. Test in Task 6.
- Android back from a full-screen route returns to the tab it came from. Test in Task 6 (`tester.pageBack()` from reader returns to Read branch).
- Large text (scale 1.6) on the tab bar and large title: no overflow errors. Test in Tasks 6 and 7.

---

### Task 1: Palettes, `JariyaTheme` and contrast test

**Files:**
- Create: `app/lib/core/jariya/palettes.dart`, `app/lib/core/jariya/jariya_theme.dart`
- Test: `app/test/jariya/palettes_test.dart`

**Interfaces:**
- Produces: `enum JariyaFamily { noor, nightGold }`; `class JariyaTheme extends ThemeExtension<JariyaTheme>` with fields `Color bg, ink, soft, muted, accent, buttonFill, buttonInk, ringTrack, glassTop, glassBottom, glassEdge, glassHighlight; List<BoxShadow> glassShadow; Map<DayBand, Color> skyTints; Brightness brightness; JariyaFamily family; bool effects` (+ `copyWith`, `lerp`); `JariyaTheme jariyaPalette(JariyaFamily family, Brightness brightness)`; `extension JariyaContext on BuildContext { JariyaTheme get jariya; }`; `ThemeData buildJariyaTheme(JariyaTheme t)` (Material scheme, text theme, scaffold bg, page transitions per Task 7 left as default for now).
- `DayBand` stays in `lib/core/noor/time_of_day.dart`; `dayBandTint` becomes `dayBandTint(JariyaTheme t, DayBand band)`.

- [ ] **Step 1: Write failing tests** in `palettes_test.dart`:
  - For each of the 4 variants, `ink`, `soft`, `muted`, `accent` have contrast ≥ 4.5 against `bg` and against `glassTop` composited over `bg` (write a small `contrast(Color a, Color b)` helper in the test using WCAG relative luminance).
  - `buttonInk` vs `buttonFill` ≥ 4.5.
  - Spot values: `jariyaPalette(noor, dark).bg == Color(0xFF0A0C10)`, `jariyaPalette(nightGold, light).accent == Color(0xFF845A0A)`, `jariyaPalette(noor, light).skyTints[DayBand.maghrib] == Color(0xFFF6DCC4)`.
  - `buildJariyaTheme(p).extension<JariyaTheme>() == p` and `.brightness == p.brightness`.
- [ ] **Step 2: Run** `flutter test test/jariya/palettes_test.dart` — expected FAIL (missing files).
- [ ] **Step 3: Implement** the palettes with the spec §4.1 values (all four variants, all four band tints, glass per mode; Night & Gold dark `glassEdge` = accent at 20%) and `buildJariyaTheme` (port the text styles from `noor_theme.dart`, colours from the palette).
- [ ] **Step 4: Run** the test — expected PASS; `flutter analyze` clean.
- [ ] **Step 5: Commit** `feat(app): Jariya palettes and theme extension for four variants`.

### Task 2: Theme and appearance settings

**Files:**
- Create: `app/lib/core/jariya/theme_settings.dart`
- Modify: `app/lib/app.dart`, `app/lib/features/info/info_screens.dart` (`SettingsScreen`)
- Test: `app/test/jariya/theme_settings_test.dart`

**Interfaces:**
- Consumes: `jariyaPalette`, `buildJariyaTheme` (Task 1).
- Produces: `enum Appearance { system, light, dark }`; `final themeSettingsProvider = NotifierProvider<ThemeSettings, ({JariyaFamily family, Appearance appearance, bool reduceGlass})>`, methods `setFamily`, `setAppearance`, `setReduceGlass`; prefs keys `jariya.theme`, `jariya.appearance`, `jariya.reduceGlass`.
- `JariyaApp` sets `theme` = light palette, `darkTheme` = dark palette of the chosen family, `themeMode` from Appearance.

- [ ] **Step 1: Write failing tests:**
  - defaults are `(noor, system, false)`; setters persist and a fresh container reads them back.
  - widget test: pump `JariyaApp`-equivalent with Appearance system and `platformBrightness` light → `context.jariya.bg == 0xFFF4F6F9`; change `tester.platformDispatcher.platformBrightnessTestValue = Brightness.dark`, pump → `0xFF0A0C10` (Review Focus: follows live).
  - Settings screen shows rows `Theme` (values "Noor", "Night & Gold"), `Appearance` ("System", "Light", "Dark") and a switch `Reduce glass effects`; selecting "Night & Gold" updates the provider.
- [ ] **Step 2: Run** — expected FAIL.
- [ ] **Step 3: Implement** provider, app wiring and Settings rows (a segmented choice per row; keep the existing Settings items).
- [ ] **Step 4: Run** full suite and analyze — PASS. (Existing screens still use `NoorColors` until Task 3; that is fine.)
- [ ] **Step 5: Commit** `feat(app): theme and appearance settings`.

### Task 3: Migrate every colour to the theme

**Files:**
- Modify: every file under `app/lib/` that references `NoorColors`, `NoorTheme`, `noorTheme(` (≈ 187 uses; list with `grep -rln "NoorColors\|NoorTheme\|noorTheme(" lib`)
- Delete: `NoorColors` from `app/lib/core/noor/tokens.dart`; `app/lib/core/noor/noor_theme.dart` (its text styles now live in `buildJariyaTheme`)
- Test: update affected tests; regenerate Noor goldens; `app/test/noor/dark_only_test.dart` is replaced by `app/test/jariya/variants_smoke_test.dart`

**Interfaces:**
- Consumes: `context.jariya` (Task 1). Mapping: `charcoal→bg`, `white→ink`, `silver→soft`, `grey→muted`, `sky→accent`, `surface→glassTop`, `line→glassEdge`, `glassFill→glassTop`, `glassLine→glassEdge`; primary buttons use `buttonFill/buttonInk`. `NoorRadii`, `NoorMotion`, `NoorFonts` stay.

- [ ] **Step 1: Write the failing smoke test** `variants_smoke_test.dart`: for each of the 4 variants, pump the app shell on Today, Read list, Memorize and Family (existing fakes from `test/helpers/`) with no exceptions, and assert no `Text` on those screens has a colour equal to a dark-palette ink when the light palette is active (proves nothing is still hard-coded white).
- [ ] **Step 2: Run** — expected FAIL (light mode still renders white text).
- [ ] **Step 3: Migrate** file by file with the mapping above; delete `NoorColors` and `noor_theme.dart`; run `grep -rn "Color(0x" lib` and move any remaining literal (outside `palettes.dart` and the Mushaf/word highlight alpha overlays expressed via `ink.withValues`) to a theme role.
- [ ] **Step 4: Regenerate goldens** `flutter test --update-goldens test/noor` and inspect that the dark Noor goldens still look like before; run full suite and analyze — PASS.
- [ ] **Step 5: Commit** `refactor(app): read every colour from the Jariya theme`.

### Task 4: Glass surfaces and effects policy

**Files:**
- Create: `app/lib/core/jariya/glass.dart`
- Modify: `app/lib/core/noor/effects.dart`
- Test: `app/test/jariya/glass_test.dart`, goldens under `app/test/jariya/goldens/`

**Interfaces:**
- Consumes: `themeSettingsProvider.reduceGlass` (Task 2), existing `effectsEnabledProvider`.
- Produces: `bool glassOn(BuildContext, WidgetRef)` = not reduced motion, not `MediaQuery.highContrastOf`, not `reduceGlass`, and `effectsEnabledProvider`; `bool motionOn(BuildContext)` = not reduced motion. `enum GlassStrength { bar, card, sheet }` (blur 20 / 22 / 30; bar saturation 1.6). `GlassSurface({required Widget child, GlassStrength strength = GlassStrength.card, BorderRadius? radius, EdgeInsets? padding, bool sheen = false})`.

- [ ] **Step 1: Write failing tests:** with glass on, a `BackdropFilter` is in the tree and the decoration uses `glassTop→glassBottom` gradient + `glassEdge` border; with `reduceGlass` true (and separately with `MediaQuery(highContrast: true)` and `disableAnimations: true`) there is no `BackdropFilter` and the fill is `glassTop` at alpha 1.0; `sheen: true` animates only when `motionOn`. Goldens: card strength in all 4 variants on their `bg`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement**; sheen = a diagonal white 10% band translating across every 6 s (`AnimationController` repeat), clipped to the radius.
- [ ] **Step 4: Run** `flutter test --update-goldens test/jariya/glass_test.dart` once, inspect, then plain run + full suite + analyze — PASS.
- [ ] **Step 5: Commit** `feat(app): glass surfaces with accessible fallback`.

### Task 5: Motion tokens, haptics, rolling numbers and shimmer

**Files:**
- Create: `app/lib/core/jariya/motion.dart`, `app/lib/core/jariya/haptics.dart`, `app/lib/core/jariya/rolling_number.dart`, `app/lib/core/jariya/shimmer.dart`
- Modify: replace every `CircularProgressIndicator` in `app/lib/` with `ShimmerPlaceholder` shapes (lists/cards) or `RippleLoader` (Task 10 provides it; until then use `ShimmerPlaceholder`)
- Test: `app/test/jariya/motion_test.dart`

**Interfaces:**
- Produces: `abstract final class JariyaSprings { static const SpringDescription snappy, smooth, gentle; }` (snappy: mass 1, stiffness 520, damping 38; smooth: 1/320/30; gentle: 1/180/24); `const jariyaFade = Duration(milliseconds: 200)`.
- `Haptics` with static methods `select()`, `tick()`, `reveal()`, `complete()`, `refresh()`, `warn()` mapping to `HapticFeedback.selectionClick / lightImpact / lightImpact / mediumImpact then lightImpact after 120 ms / selectionClick / heavyImpact`; all no-op when `kIsWeb`.
- `RollingNumber({required String text, TextStyle? style})`: when `text` changes, the new value slides up from below over the old (spring.smooth), instant when `!motionOn`.
- `ShimmerPlaceholder({double? width, double height, BorderRadius? radius})` and `ShimmerList({int count = 4})`: glass-coloured blocks with a moving highlight (static when `!motionOn`).
- `HeroMorph({required Object tag, required Widget child})`: a `Hero` whose flight interpolates the border radius and glass surface between source and destination (spring.gentle curve); when `!motionOn` it renders `child` without a `Hero` so the route uses the 200 ms fade. Used by part 2 for the daily portion card → reader morph.

- [ ] **Step 1: Write failing tests:** `HeroMorph` builds a `Hero` with motion on and none with `disableAnimations`; `RollingNumber` shows the new text after settling and both old and new during the transition when motion is on, only the new immediately when `disableAnimations`; `Haptics.complete()` calls `HapticFeedback` twice in order (use `TestDefaultBinaryMessengerBinding` to capture `SystemChannels.platform` `HapticFeedback.vibrate` calls); `grep`-style test: no `CircularProgressIndicator` remains under `lib/` (read the files from disk in the test).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** and replace the spinners.
- [ ] **Step 4: Run** full suite + analyze — PASS.
- [ ] **Step 5: Commit** `feat(app): motion tokens, haptics, rolling numbers and shimmer`.

### Task 6: Adaptive navigation: tucking tab bar and iPad sidebar

**Files:**
- Create: `app/lib/core/jariya/tab_bar.dart` (`TuckingTabBar`), `app/lib/core/jariya/sidebar.dart` (`JariyaSidebar`)
- Modify: `app/lib/features/home/home_shell.dart`, `app/lib/core/router/app_router.dart` (root navigator key; full-screen routes get `parentNavigatorKey: rootKey`), delete `app/lib/core/noor/widgets/noor_nav_bar.dart` and its golden
- Test: `app/test/jariya/navigation_test.dart`, update `app/test/app_shell_test.dart`

**Interfaces:**
- Consumes: `GlassSurface(strength: bar)`, `JariyaSprings.snappy`, `Haptics.select`.
- Produces: `class ShellDestination { final IconData icon, selectedIcon; final String label; final bool visible; }`; `TuckingTabBar({required List<ShellDestination> items, required int index, required ValueChanged<int> onSelect, required bool tucked, VoidCallback? onContinue})`; `JariyaSidebar({items, index, onSelect, Widget? footer})`; `final shellTuckedProvider = NotifierProvider<ShellTucked, bool>` (methods `tuck()`, `expand()`) set by the shell from `UserScrollNotification` direction (reverse → tucked, forward → expanded) of the active branch; `const kTabBarHeight = 64.0` and `double shellBottomInset(BuildContext)` that screens add to list bottom padding.
- Continue button: shown only when tucked; resumes the last reader location (`/read/surah/:id` from the daily portion position, else Read tab) — use the existing daily portion/reader providers; hidden when nothing to continue.
- Words destination: `visible: false` until part 3.

- [ ] **Step 1: Write failing tests:**
  - At 390×844: shows `TuckingTabBar` with 4 visible labels; scrolling a Today list down 300 px tucks it (only the current tab label + continue button visible); scrolling up expands; tapping the pill expands; `Haptics.select` fires on tab change.
  - At 820×1180: shows `JariyaSidebar`, no tab bar; resizing from 390 to 820 keeps the current branch index (Review Focus).
  - Opening `/read/surah/1` shows no tab bar or sidebar; `tester.pageBack()` returns to the Read branch (Review Focus).
  - Text scale 1.6 at 390 wide: no overflow exceptions in the tab bar (Review Focus).
  - Last list item on Today is fully visible above the expanded bar when scrolled to the end (Review Focus).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** the bar (expanded: floating 64 dp glass capsule, 16 dp side margins, selected tab as filled `ink` pill with `bg` text; tucked: 136 dp pill with current tab + 50 dp round continue button on the right; width/opacity animate with `JariyaSprings.snappy`), the sidebar (260 dp, glass, collapsible to 72 dp icons), shell switching at 600 dp, root-navigator routes.
- [ ] **Step 4: Run** full suite + analyze — PASS.
- [ ] **Step 5: Commit** `feat(app): tucking glass tab bar, iPad sidebar and full-screen routes`.

### Task 7: Platform transitions, scroll physics and large titles

**Files:**
- Create: `app/lib/core/jariya/large_title.dart` (`LargeTitleScaffold`)
- Modify: `app/lib/core/jariya/jariya_theme.dart` (`pageTransitionsTheme`), `app/lib/app.dart` (`scrollBehavior`), the four tab root screens (Today, Read list, Memorize, Family) to use `LargeTitleScaffold`
- Test: `app/test/jariya/large_title_test.dart`

**Interfaces:**
- Produces: `LargeTitleScaffold({required String title, Widget? leadingTitle, List<Widget> actions = const [], required List<Widget> slivers, Future<void> Function()? onRefresh})`. Expanded: Sora 600 32 px title left-aligned under the status bar; collapsed (after 52 px scroll): 17 px centred title in a `GlassSurface(strength: bar)` top bar; `leadingTitle` lets Today put the time-of-day label + name in place of a plain title. Pull-to-refresh hook used by Task 10 (`RippleRefresh`).
- Theme: `pageTransitionsTheme` iOS/macOS → `CupertinoPageTransitionsBuilder`, Android → `PredictiveBackPageTransitionsBuilder`. App `scrollBehavior`: iOS/macOS `BouncingScrollPhysics`, others `ClampingScrollPhysics`.

- [ ] **Step 1: Write failing tests:** title is large at offset 0 and the glass bar with small title appears after scrolling 80 px; with `debugDefaultTargetPlatformOverride = TargetPlatform.iOS` the theme's iOS builder is `CupertinoPageTransitionsBuilder` and a `ListView` gets `BouncingScrollPhysics`; at text scale 1.6 the large title wraps without overflow (Review Focus).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** and move the four tab roots onto it (keep their current content).
- [ ] **Step 4: Run** full suite + analyze — PASS.
- [ ] **Step 5: Commit** `feat(app): iOS-style large titles, transitions and scrolling`.

### Task 8: Sheets, side panels and long-press previews

**Files:**
- Create: `app/lib/core/jariya/sheets.dart`, `app/lib/core/jariya/long_press_preview.dart`
- Modify: the 6 `showModalBottomSheet` call sites in `app/lib/` to use `showJariyaSheet`
- Test: `app/test/jariya/sheets_test.dart`

**Interfaces:**
- Produces: `Future<T?> showJariyaSheet<T>(BuildContext context, {required WidgetBuilder builder, bool fullHeight = false, String? title})` — phones: root-navigator modal glass sheet (strength sheet, 32 dp top radius, grabber, half height by default, draggable to full); width ≥ 600: right side panel 420 dp wide, full height, glass, slide in with `JariyaSprings.smooth`, dismiss by tapping the dimmed area or swipe right. `LongPressPreview({required Widget child, required Widget preview, required List<PreviewAction> actions})` with `PreviewAction({required IconData icon, required String label, required VoidCallback onTap, bool destructive = false})`: long-press scales the child to 1.03, then shows `preview` in a glass card with actions under it over a dimmed, blurred background; `Haptics.tick` on open.

- [ ] **Step 1: Write failing tests:** at 390 wide `showJariyaSheet` shows a grabber and covers the tab bar (bar not hit-testable while open); at 820 wide it shows a right panel of width 420; long-press on a `LongPressPreview` shows its actions and tapping one runs it and closes the preview; existing sheet tests (word sheet, ayah actions, reader settings, audio options, account) still find their contents.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** and migrate call sites.
- [ ] **Step 4: Run** full suite + analyze — PASS.
- [ ] **Step 5: Commit** `feat(app): glass sheets, iPad side panels and long-press previews`.

### Task 9: Brand: icons, web platform and opening animation

**Files:**
- Copy: logo pack files into `app/assets/brand/` (`jeem-nastaliq.svg` = `arabic-nastaliq/svg/jariya-jeem-icon-nastaliq-white.svg`, plus the README as `LOGO-README.md`)
- Modify: native splash colours to Noor dark `bg` #0A0C10 with the static ج centred (`app/ios/Runner/Base.lproj/LaunchScreen.storyboard` + `LaunchImage` asset; `app/android/app/src/main/res/drawable*/launch_background.xml` and `values*/styles.xml`)
- Modify: `app/ios/Runner/Assets.xcassets/AppIcon.appiconset/*` (all sizes generated with ImageMagick from `arabic-nastaliq/app-icons/ios-app-store-1024.png`), `app/android/app/src/main/res/mipmap-*/` launcher icons + adaptive icon (`android-adaptive-foreground-432.png`, background `#121212`), `pubspec.yaml` assets, `app/lib/main.dart`/router `/` route
- Create: `app/web/` via `flutter create --platforms=web .` (index.html title "Jariya", theme colour #0A0C10, favicon and icons from the ج artwork); `app/lib/core/jariya/brand.dart` (`JeemMark`, `JeemIntro`); keep the web-only memory cache in `main.dart` behind `kIsWeb` (as the preview copy does)
- Test: `app/test/jariya/brand_test.dart`

**Interfaces:**
- Produces: `JeemMark({double size = 28, Color? color})` painting the ج from the SVG path data embedded as a constant (parse the `d` attribute at build time into a `Path`; colour defaults to `context.jariya.ink`); `JeemIntro({required VoidCallback onDone})`: draws the ج path progressively over 900 ms (`PathMetrics.extractPath`), then pulses the dot once (scale 1→1.25→1, 300 ms), fades out 250 ms, calls `onDone`; when `!motionOn` shows the static mark for 300 ms then `onDone`. The `/` route shows `JeemIntro` on `bg` while the session loads, then redirects as today.

- [ ] **Step 1: Write failing tests:** Android `launch_background.xml` references colour #0A0C10 (read the file in the test); `JeemMark` paints with the theme ink in light and dark; `JeemIntro` calls `onDone` after ~1.45 s with motion on and after 300 ms with `disableAnimations`; the iOS `Contents.json` lists every icon file and each exists; Android `mipmap-xxxhdpi/ic_launcher.png` is 192×192 (read PNG header in the test).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement**; generate icon sizes with `magick <src> -resize NxN <dest>` for each entry already in `Contents.json` and each Android density (48/72/96/144/192); adaptive icon XML in `mipmap-anydpi-v26`.
- [ ] **Step 4: Run** full suite + analyze; `flutter build web --release` succeeds — PASS.
- [ ] **Step 5: Commit** `feat(app): Jariya ج icon, web platform and drawn-in opening`.

### Task 10: Ripple streak, refresh and loader

**Files:**
- Create: `app/lib/core/jariya/ripple.dart`
- Modify: `app/lib/features/today/ui/cards/streak_card.dart` (use `RippleStreak`), daily portion completion path (`app/lib/features/daily_portion/domain/daily_portion_controller.dart` exposes a completion event the Today card listens to), `LargeTitleScaffold.onRefresh` (Task 7) uses `RippleRefresh`; delete `app/lib/core/noor/widgets/streak_pattern.dart` and its golden
- Test: `app/test/jariya/ripple_test.dart`

**Interfaces:**
- Consumes: `StreakInfo` (`current`, `graceAvailable`) from `daily_portion_models.dart`; `Haptics.complete`, `JariyaSprings.gentle`, `motionOn`.
- Produces: `RippleStreak({required int days, double size = 76, bool celebrate = false})`: centre dot (radius 9% of size) + one ring per day up to 7 (ring i radius grows linearly to 47% of size; older rings lower opacity: 0.9 → 0.3); `celebrate: true` animates a new outermost ring from the dot outward (spring.gentle) and fires `Haptics.complete()` once; static when `!motionOn`. `RippleRefresh` (a `RefreshIndicator` replacement: while pulling, rings appear in proportion to the pull; on refresh, rings ripple out until the future completes; `Haptics.refresh` at trigger). `RippleLoader({double size = 40})`: dot with rippling rings, loops.
- `DailyPortionController` gains `Stream<void> get completedToday` (emits when the last portion item is marked done) — the streak card sets `celebrate` for that build.

- [ ] **Step 1: Write failing tests:** `RippleStreak(days: 3)` paints 3 rings, `days: 12` paints 7; `celebrate` triggers exactly one `Haptics.complete`; marking the final ayah done in the daily portion flow (reuse `daily_portion_slice_test` setup) makes the Today streak card celebrate; `RippleRefresh` calls `onRefresh` after pulling past the threshold; goldens for `RippleStreak(days: 5)` in all 4 variants.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** with `CustomPainter`s using `ink` (dot and rings) — no gradients on the mark itself.
- [ ] **Step 4: Run** full suite + analyze — PASS.
- [ ] **Step 5: Commit** `feat(app): Ripple streak, refresh and loader`.

### Task 11: Browser check on iPhone and iPad sizes

**Files:** none in the repo (scratchpad Playwright script only).

- [ ] **Step 1:** Build web from the repo (`flutter build web --release` with the same `--dart-define`s used for the LAN preview) into the LAN preview folder and restart the 8081 server.
- [ ] **Step 2:** Playwright at 390×844 and 820×1180, for each of the 4 variants (set via Settings): screenshot Today, Read list, reader, Memorize, Family, Settings, an open sheet; scroll Today to confirm the bar tucks; confirm no console errors.
- [ ] **Step 3:** Compare against the approved mockups (navigation C, greeting C header label + name, palettes 1 and 2); list visible gaps for part 2 in the final report.
