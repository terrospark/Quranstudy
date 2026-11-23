# UX rebuild, part 1: foundation — design spec

Status: approved in conversation, written for review · 2026-11-08
Decided with the foundation in a visual brainstorming session (mockups in `.superpowers/brainstorm/`, not committed).

## 1. Why

Testing the app on an iPhone showed the UX is not good enough: stacked bars over text, awkward wrapping,
cramped layouts. The foundation asked to rebuild the UX entirely so Jariya feels like a premium native
iPhone app and can compete with the best Quran and habit apps.

## 2. Decisions so far (whole rebuild)

| Topic | Decision |
|---|---|
| Direction | Keep Noor's identity; rebuild every screen with a premium native iOS feel |
| Delivery | Native iOS app (needs a Mac or cloud Mac + Apple Developer account) and the Safari web build for testing until then |
| Android | One design, adapted: platform gestures, scrolling, sheets and haptics |
| iPad | Sidebar navigation, wide layouts, two-page Mushaf in landscape, side panels instead of bottom sheets |
| Phone navigation | Glass tab bar that tucks into a pill (current tab) while scrolling, with a "continue" button beside it |
| App icon | Nasta'liq ج with the Ripple dot (logo pack `arabic-nastaliq/app-icons/`) |
| Greeting | Header shows time of day and name; السَّلَامُ عَلَيْكُمْ opens the daily portion card |
| Themes | Two themes, user's choice: **Noor** and **Night & Gold**, each with dark and light mode |
| Daily Portion streak | **Ripple streak**: one ring per streak day; finishing the daily portion sends a new ring outward with a haptic |
| Signature moments | All ten: drawn-in opening, living sky, card-to-reader morph, gliding word highlight, Ripple streak celebration, haptics language, long-press previews, Live Activity and widgets, Quran sky in depth, never a spinner |
| Logo rule | The logo stays one flat colour (white on dark, charcoal on light): no gradients, shadows or outlines (logo pack README). Glass and motion come from surfaces and from animating the mark's rings |

### Parts

| Part | Scope |
|---|---|
| **1. Foundation (this spec)** | Themes and tokens, glass, adaptive navigation, transitions, sheets and previews, motion and haptics, brand assets and Ripple components |
| 2. Core screens | Today, Read list, Reader, word sheet, Memorize sky, Family, Settings and account, rebuilt on the foundation |
| 3. Words | Vocabulary practice and Quranic Arabic Corpus word data, built in the new design |
| 4. The rest | Onboarding, child mode, lessons, iPad extras (two-page Mushaf, side panels everywhere), Live Activity and home-screen widgets (native iOS) |

Behaviour and data rules from `docs/PLAN.md` stay in force. Quran text never animates, blurs or glows.

## 3. Approach

Our own design system on Flutter's Material base, adapted per platform. Noor glass components are ours;
platform behaviour (page transitions, scroll physics, back gestures, haptics) follows the device. No new UI
kit dependency. Rejected: Cupertino widgets everywhere (iPhone controls on Android), a third-party glass
package (core look on a young dependency, weaker control on low-end Android).

## 4. Themes and tokens

### 4.1 Palettes

Each variant defines these roles. Values are final; contrast was measured (text roles ≥ 4.5:1 on `bg`).

| Role | Noor dark | Noor light | Night & Gold dark | Night & Gold light |
|---|---|---|---|---|
| bg | #0A0C10 | #F4F6F9 | #0B1020 | #F7F1E6 |
| ink (primary text) | #F3F5F8 | #0D1117 | #F4EFE6 | #1B1A17 |
| soft (secondary text) | #C9D0D9 | #3A4350 | #D6CFC2 | #3F3A31 |
| muted (captions) | #9AA3AF | #5B6573 | #A49C8D | #6D6455 |
| accent | #9CC3FF | #2F6BD8 | #E3BE74 | #845A0A |
| primary button fill / text | #F3F5F8 / #0A0C10 | #0D1117 / #F4F6F9 | #E3BE74 / #1A1405 | #1B1A17 / #F7F1E6 |
| ring track | white 12% | #0D1117 8% | white 10% | #1B1A17 8% |

Sky tints by time-of-day band (device clock, as today: after Fajr 04:00–10:59, midday 11:00–15:59,
Maghrib 16:00–19:59, night 20:00–03:59), used as the top radial gradient on Today:

| Band | Noor dark | Noor light | Gold dark | Gold light |
|---|---|---|---|---|
| After Fajr | #1C3550 | #D3E4FA | #22305A | #F3DDB3 |
| Midday | #2A2C33 | #ECEDEF | #2B2A33 | #EFE9DD |
| Maghrib | #3A2A1E | #F6DCC4 | #4A321A | #F2D2B0 |
| Night | #191C3A | #D9DCF2 | #171C3F | #DED9EC |

Glass (per mode): dark = white 12% → 3% gradient, 1 px white 14% edge, inner top highlight white 14%;
light = white 95% → 66%, 1 px ink 7% edge, shadow `0 8 26` at ink-tinted 10%. Night & Gold dark edge uses
the accent at 20%.

### 4.2 Theme API

- `JariyaTheme` (`ThemeExtension`) holds the roles above plus glass, sky tints and motion settings.
  Widgets read it via `context.jariya`. Static colour constants (`NoorColors.*`, 187 uses today) are
  removed; every use moves to the theme.
- Settings: **Theme** (Noor / Night & Gold) and **Appearance** (System / Light / Dark), saved in
  `SharedPreferences`. Default: Noor, System.
- Fonts unchanged: Sora (headings), Inter (UI), Amiri Quran (Quran text), Noto Kufi Arabic (Arabic UI).
  Text scales with the system text size (Dynamic Type) up to 1.6×; layouts must not clip at that size.
- A unit test checks every text role against `bg` and against glass surfaces in all four variants (≥ 4.5:1).

## 5. Glass and effects

- `GlassSurface` in three strengths: **bar** (blur 20, saturation 1.6), **card** (blur 22), **sheet** (blur 30).
  Optional passing sheen on hero cards (6 s cycle) when motion is allowed.
- Effects fall back to solid surfaces (the glass top colour at full opacity) when: the platform reports
  reduced motion or high contrast, the user turns on **Reduce glass effects** in Settings, or the existing
  low-end frame-time check trips. Flutter does not expose iOS "Reduce Transparency", so the Settings toggle
  covers it.
- Reduced motion also turns springs and morphs into 200 ms fades.

## 6. Navigation

- **Phones (width < 600 dp):** floating glass tab bar, 5 tabs: Today, Read, Memorize, Words, Family. Words
  stays hidden until part 3 ships. Scrolling down tucks the bar into a pill showing the current tab plus a
  round glass "continue" button (resumes the last reader position or audio); scrolling up or tapping the pill
  expands it. Spring animation.
- **iPad and wide screens (≥ 600 dp):** a collapsible glass sidebar with the same destinations, plus
  the profile at the bottom.
- **Full-screen routes** (reader, lessons, reviews, onboarding, child mode) open on the root navigator, so no
  tab bar or sidebar shows.
- **Transitions:** iOS uses Cupertino page transitions (edge swipe back); Android uses predictive back.
  Scrolling uses bounce physics on iOS, clamping on Android.
- **Large titles:** a `LargeTitleScaffold` sliver shows a large Sora title that collapses into a small centred
  title on a glass bar as you scroll. Screens put their own trailing actions (profile button) in it.

## 7. Sheets and previews

- `showJariyaSheet`: glass sheet with grabber, half and full height detents, opens on the root navigator. On
  wide screens the same content opens as a side panel (right edge, 420 dp) or a popover when anchored to a
  control.
- `LongPressPreview`: long-press lifts the item into a glass preview with a short list of actions, background
  dims and blurs, light haptic. Used from part 2 on (surahs, words, stars).

## 8. Motion and haptics

- Motion tokens: `spring.snappy` (tab bar, toggles), `spring.smooth` (cards, sheets), `spring.gentle`
  (morphs); fades 200 ms; the highlight fade stays 600 ms.
- Components: `RollingNumber` (digits roll on change), `ShimmerPlaceholder` (glass skeleton; no spinners
  anywhere), `HeroMorph` helper for card-to-screen transitions.
- Haptics vocabulary (`Haptics` service; no-ops on web): `select` (tab switch, chips), `tick` (mark ayah done),
  `reveal` (show meaning), `complete` (daily portion done: medium then light), `refresh` (pull-to-refresh trigger),
  `warn` (failed save).

## 9. Brand

- **App icon:** the Nasta'liq ج. iOS from `ios-app-store-1024.png`; Android adaptive icon from
  `android-adaptive-foreground-432.png` on #121212; web favicon and apple-touch-icon from the same artwork.
  Files are copied into the repo unchanged (credit: Alameen Foundation's own logo).
- **Opening:** native splash is plain `bg` with the static ج; the Flutter intro then draws the ج stroke in
  (≈ 900 ms), the Ripple dot pulses once, and the mark fades as Today appears. Skipped when motion is reduced.
  Uses the logo's SVG path data; colour = `ink`.
- **Ripple components** (drawn with `CustomPainter` from the mark's geometry):
  - `RippleStreak`: centre dot plus one ring per streak day (up to 7 visible, older rings fade outward),
    "N-day streak" label. On daily portion completion a new ring spreads out (spring.gentle) with `Haptics.complete`.
    Streak data comes from the existing server streak (daily portion days with grace day).
  - `RippleRefresh`: pull-to-refresh where the dot sends out ripples.
  - `RippleLoader`: the same for inline loading where a placeholder doesn't fit.

## 10. Migration

Existing screens keep working throughout: they switch to `context.jariya` tokens and the new scaffold and
navigation, but their layouts are rebuilt in part 2. Part 1 ends with the app running in all four variants with
no hard-coded colours left.

## 11. Testing

- Contrast test across all four variants.
- Golden tests for each new component (glass surfaces, tab bar expanded and tucked, sidebar, large title
  expanded and collapsed, sheet, Ripple streak) in all four variants.
- Widget tests: tab bar tucks on scroll and expands on scroll up; ≥ 600 dp shows the sidebar; full-screen
  routes hide navigation; theme and appearance settings persist and apply; reduced motion turns morphs into
  fades and stops the sheen; glass falls back to solid when effects are off.
- Browser check on the web preview at iPhone and iPad sizes, both themes, both modes.

## 12. Out of scope

Screen redesigns (part 2), Words (part 3), Live Activity, widgets, onboarding, kids, lessons and iPad extras
(part 4).
