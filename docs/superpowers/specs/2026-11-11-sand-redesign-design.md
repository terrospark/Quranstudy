# Jariya "Sand": a full re-skin to the reference tablet design

Status: written for review · 2026-11-11 · branch `feat/sand-redesign` (built on `feat/daily-session`) · amended 2026-11-11 with §3 and §4.5 (the native shell), after Phase 1 shipped

The user supplied 15 iPad screenshots of another Quran app and asked for "an exact but modernized version of this exact UI/UX". The reference screenshots are called "the reference" in this document. This spec rebuilds Jariya in that layout, flow and feel.

Every rule from the earlier specs still applies, except where this spec changes it:
- Expo Go only;
- no spinners (Shimmer is used);
- Quran text never animates, blurs or glows;
- every screen has a retry card;
- Reduce Motion is respected;
- no "daily portion" in user-facing copy, and copy lives in `mobile/src/copy.ts`;
- contrast is at least 4.5:1 for text and 3:1 for UI.

## 1. Decisions (agreed with the user)

| Topic | Decision |
|---|---|
| Target | Re-skin Jariya. Everything already built stays (family flow, roots, daily session, reviews, family). |
| Devices | iPad and iPhone together, in one responsive layout. |
| Missing features | Build the screens and wire what is real. Features that cannot run in Expo Go or need data we lack are left out (see §9). |
| "Modernized" | Same layout and flow as the reference, with a refined look: higher contrast, crisper type, smoother motion, dark mode, and Dynamic Type that holds up. |

## 2. What is copied and what is not

**Copied:** layout, navigation structure, information hierarchy, spacing rhythm, colour mood, component shapes and the flows between screens.

**Not copied, and replaced with Jariya's own:**
- the name "yawm", its logo and any wordmark;
- its illustrations, ornaments and icon artwork (the flame, the star, the stacked cards, the surah header frame);
- its text and tafsir content (the tafsir shown in the reference belongs to its publishers);
- its fonts, if they are commercial (see §4).

## 3. Navigation

The reference has three tabs and a search pill. Jariya has more to show, so this is my ruling (please check it):

| Tab | Content |
|---|---|
| **Today** | the family flow, "Start today's session", the week, the root of the day. As built, restyled. |
| **Read** | the Qur'an home from the reference: the stats strip, "Continue reading", the Surah / Juz / Hizb / Page switch and the list. |
| **Practice** | Memorize (the sky, reviews) plus the new vocabulary practice, as in the reference's teal Practice tab. |
| **Settings** | the reference's Settings, plus **Profile** and **Family** rows (Family moves here from its own tab). |

**The tab bar is the system's** (decided with the user on 2026-11-11, replacing Phase 1's hand-built pill). The reference's floating pill with the separate round search button is the iOS 26 tab bar with a search tab, so Jariya uses exactly that:

- `expo-router/native-tabs` with five triggers: `today`, `read`, `memorize` (labelled **Practice**), `settings`, and `search` with `role="search"`. On iOS 26 this draws the Liquid Glass bar and the separate search pill; it minimises on scroll down (`minimizeBehavior="onScrollDown"`). Older iOS gets the standard bar; Android gets Material tabs with `md` icons. Web (used only for visual checks) gets the basic fallback.
- Icons are SF Symbols with a filled selected state: `sun.max`, `book`, `dumbbell`, `gearshape`; Android `light_mode`, `menu_book`, `fitness_center`, `settings`, `search`.
- Colours from the tokens: `tintColor` = `ink`; `labelStyle` = `{ fontFamily: uiMedium, color: ink }`; Android `indicatorColor` = `tabActive`, `backgroundColor` = `card`, `iconColor` = `{ default: muted, selected: ink }`.
- **Search** is a tab, not a pushed screen: `app/(tabs)/search/` holds a `Stack` whose index sets `Stack.SearchBar` (placeholder from `copy`), so selecting the tab focuses the field. The `/search` URL is unchanged. Until search exists, the body is the "coming in the next update" card.
- **Now playing** rides in `NativeTabs.BottomAccessory`, like Apple Music's mini player: full (surah, ayah, progress, play/pause, stop) at the `regular` placement and compact (surah, play/pause) at `inline` when the bar minimises. Where there is no Liquid Glass (Android, iOS ≤ 18) the pill floats above the system bar as it did before.
- Content insets are the system's: tab screens no longer reserve 110 pt for the bar. The hand-built `TabBar`, `SearchPill`, `tabBarLayout` and the tuck store are deleted.

**iPad (added 2026-11-11, after the first device test).** iPadOS 18 and later place `UITabBarController`'s tabs at the **top** of the window in the regular width class, and neither `expo-router/native-tabs` nor react-native-screens exposes the size-class override that moves them down; the user asked for the bar at the bottom, where the reference has it. So:

- On tablets (`useLayout().isTablet`) the tab layout renders expo-router's JavaScript `Tabs` with a custom bar, `TabletTabBar`: a floating chrome-glass pill (the `Glass kind="chrome"` path, so Liquid Glass on iPadOS 26) holding the four tabs, and a separate round glass Search button to its right, 12 pt above the bottom safe area. It is drawn like the phone's iOS 26 bar (user request, 2026-11-12): 56 pt tall, spanning the window inside the page margin as the phone bar spans the phone, the four tabs sharing the width, the selected tab on a `tabActive` capsule in `tabActiveInk`, the Search circle the bar's height. Icons are the same SF Symbols through `SfSymbol`, filled when selected; labels `uiMedium` 11 pt; unselected `muted`; each tab has `accessibilityRole="tab"` and `accessibilityState.selected`.
- Phones keep `NativeTabs`. Both bars are built from one `TAB_ITEMS` table (route name, label, SF default/selected, Material icon), so they cannot drift.
- On tablets the content inset is Jariya's again: `useTabContentInset()` (which replaces `useNowPlayingInset()`) returns the bar's clearance plus the floating now-playing pill's when a surah is loaded; on phones it returns what `useNowPlayingInset()` did. The floating `NowPlaying` pill sits above the tablet bar.
- The tablet bar does not minimise on scroll (that is the system bar's behaviour); it is static.

## 4. Design system

### 4.1 Colour tokens (measured from the reference, then adjusted for contrast)

A new palette family `sand` is added next to the existing families, and is the default. Values marked ★ differ from the reference to meet 4.5:1 or 3:1.

**Light**

| Token | Value | Use |
|---|---|---|
| `bg` | `#FCFBF9` | page |
| `sheet` | `#F9F5EF` | sheets and the reader page (`#F8F5EF` in the reader) |
| `card` | `#FFFFFF` | cards and rows |
| `cardBorder` | `#E8E3DA` | hairline on cards and list dividers |
| `ink` | `#48380F` | titles and primary text (11.0:1) |
| `body` | `#695218` | secondary text, tafsir body (6.9:1) |
| `muted` | `#6F5F3A` ★ | tertiary text. The reference's `#88744B` was 4.4:1 |
| `gold` | `#A97E19` | icons and large graphics only (3.6:1) |
| `goldText` | `#8A6510` ★ | gold text, e.g. "Continue from Verse 7" (5.1:1). The reference's `#A97E19` was 3.6:1 |
| `goldBadge` | `#D9BE7E` | the surah-number star badge fill |
| `goldFaint` | `#ECDEBE` | the large faint numbers on "Continue reading" cards |
| `sand` | `#EBE2D5` | segmented-control tracks, ring tracks |
| `tabActive` | `#EBDDBD` | the active tab capsule |
| `chipOn` | `#694F12` | selected chips (7.7:1 with white) |
| `donate`/`cta` | `#4D2801` | dark primary buttons on the Settings banner |
| `teal` | `#0A7F84` ★ | Practice primary button and links. The reference's `#099BA0` was 3.4:1 with white |
| `tealGraphic` | `#099BA0` | gauge fill, icons and other graphics (3:1 or better as UI) |
| `tealInk` | `#12695E` | teal text and the gauge percentage (6.3:1) |
| `tealDeep` | `#093A2F` | the Practice page title |
| `tealOutline` | `#BAE4DF` | outlined teal buttons |
| `flame` | `#F8A903` | the streak flame (graphic only) |
| `flameText` | `#8F5A00` ★ | streak and time text in amber (checked at ≥ 4.5:1 in the plan) |

**Gradients**
- Practice page: left `#FBFAF8` to a teal wash (`#D8EEED`) to the top right `#85CFD1`, fading back to `bg` at the bottom (about 70% of the screen).
- Settings banner: lavender `#D3CFEA`, through peach, through cream `#FEF9E8`, to lavender `#DAD3E7`.
- Session progress bar: `#0DABB1` to `#2CB295` to `#48B87D`.
- Reflect: `#CFEEE2` (left) to `#FEFDF3` (right), with two soft blurred gold and green blobs.

**Dark mode.** The reference has none, so it is derived and then contrast-checked by tests:
- `bg #14110B`, `card #1E1A12`, `sheet #1A160E`, `cardBorder #302A1D`;
- `ink #F3E9D2`, `body #D8C9A3`, `muted #B6A57C`, `goldText #E3BE5E`;
- `teal #3CC4C9` and `tealInk #7EDAD6`, with a teal wash that is darker (`#0C2C2E` to `#0F4A4D`).

The plan computes every pair in both modes with `contrast.ts`, as in earlier stages, and fails the build below 4.5:1 (text) or 3:1 (UI).

### 4.2 Type

| Role | Family | Notes |
|---|---|---|
| Display | a soft serif, bold: candidates are Fraunces, Young Serif and Gloock. The plan renders all three against the screenshot headings and picks one. | page titles "Settings", "The Holy Qur'an", "Vocabulary practice"; 30–34 pt |
| UI | a rounded geometric sans: Figtree (candidate) | rows, buttons, chips; 15–17 pt |
| Reading serif | Crimson Pro (candidate) | tafsir text; 17–18 pt, line height 1.6 |
| Quran | Amiri Quran (as now) | unchanged; Quran text is never restyled |

Fonts must be free to ship, and are loaded by `@expo-google-fonts/*` like the current ones. All type scales with Dynamic Type (capped at 1.3× in fixed-height controls).

### 4.3 Shape, spacing, depth

- Cards: radius 24, 1 pt `cardBorder`, no shadow (a 0.04 opacity drop at most).
- Pills (buttons, chips, segmented control, tab bar): fully rounded.
- Row: minimum height 56, 16 pt side padding, a 24 pt leading icon in `goldText`/`gold`, a chevron in `gold`.
- Section gap 16; card inner padding 16–20; page side margin 16 (iPhone) and 24 (iPad).
- Floating bars (audio pill, collapsed title, reader pill bar): the `chrome` glass. On iOS 26 that is the system's Liquid Glass (`expo-glass-effect`); elsewhere, and whenever glass is reduced (§4.5), it stays the current blur with a 1 pt border and a soft 12 pt shadow. The tab bar's glass is drawn by the system.

### 4.4 Motion

On the UI thread through Reanimated, and instant under Reduce Motion:
- the tab bar, its minimising and the bottom accessory move as the system moves them;
- sheets use the system sheet spring;
- progress bars and gauges fill in 600 ms;
- the streak flame has a single 400 ms scale on arrival;
- no looping animation. Loading indicators (`RippleLoader`, `Shimmer`) are the exception; they stop when the content arrives. The pre-Sand river flow and sky twinkle loops are removed under this rule (2026-11-11: they redrew a full-width SVG every frame on the main thread, which the user felt as lag).

**Performance rules (added 2026-11-11 after the user reported lag):**
- Scroll handlers never cross to the JS thread per frame: a screen that needs the offset reads a `SharedValue` the scroll worklet writes.
- A tab's heavy body (the 114-row surah list, the 114-star sky) mounts on the tab's first focus, not at launch; until then the screen shows its title and an empty body of the same minimum height.
- `useA11y()` reads one module-level store fed by `AccessibilityInfo` once, so a component using it neither subscribes nor re-renders after mount.
- Animated SVG props change only when their rounded value changes (Reanimated skips a frame whose props are shallow-equal).

### 4.5 The native layer (decided with the user on 2026-11-11)

The user asked for SwiftUI and Apple's UI framework design to polish the app. The agreed scope is **hybrid**: the system draws the controls and the chrome; Jariya draws its own surfaces, type and all Quran text. Everything used here is included in Expo Go.

| Use the system for | How | Fallback (Android, iOS ≤ 18, web, tests) |
|---|---|---|
| Tab bar, search tab, now-playing accessory | `expo-router/native-tabs` (§3) | the platform's own bar; the floating pill |
| Sheets | native stack `formSheet` with detents (as now) | as now |
| Segmented controls | `@expo/ui/swift-ui` `Picker` with `pickerStyle('segmented')`, through a `SegmentedControl` adapter | `SegmentedPill` (≤ 3 options) or the `Segmented` grid (4+) |
| Icons | SF Symbols through `expo-symbols`, through a `Symbol` adapter keyed by the existing `IconName` | the existing SVG `Icon` |
| Chrome glass | `expo-glass-effect` `GlassView` when `isLiquidGlassAvailable()` and glass is not reduced | `expo-blur` as now |
| Alerts, switches, haptics | as now (already the system's) | — |
| Sliders, menus, context menus, the Gauge | adopted in the phase that first needs them (Reader and Practice), through the same adapter pattern | the existing components |

Rules:
- An adapter lives in `src/ui/native/`, has the same props on every platform, keeps the accessibility role and label the fallback had, and is tested on both paths.
- Text inside a SwiftUI host uses `font({ family, textStyle })` with the UI family, so it scales with Dynamic Type; colours come from the tokens through `tint` and `seedColor`.
- Glass is never used when Reduce Transparency, Reduce Motion or the Reduce glass setting is on (`useGlassOn()`), on either path.
- The Sand brand surfaces (cards, rows, pills, buttons, the display type, the gauges and badges) stay in React Native; the reference's look is not Apple's default look.
- `@expo/ui` is alpha. An adapter that misbehaves on the device is switched to its fallback with a ledger note, not worked around in place.
- Under jest, `@expo/ui/swift-ui`, its modifiers, `expo-symbols` and `expo-glass-effect` are mocked in one setup file with plain views that keep roles, labels and selection, so route tests still find the controls.

### 4.6 SwiftUI screens (decided with the user on 2026-11-12)

The user asked to remodel the app with SwiftUI and Apple's UI framework. This supersedes the "Sand surfaces stay in React Native" rule of §4.5 for the four tab screens. Decisions: **scope** = the four tabs (Today, Read home, Practice, Settings); **depth** = full SwiftUI screens, each one `Host` from `@expo/ui/swift-ui` (included in Expo Go); **fallback** = the current React Native screens stay for Android, web and jest, chosen at runtime by `swiftUIScreens()` (`Platform.OS === 'ios'`).

Shape of a screen:
- `SwiftScreen` (`src/ui/swift/SwiftScreen.tsx`): a full-size `Host` (`useViewportSizeMeasurement`, `colorScheme` from the theme, `seedColor` = `accent`) → `NavigationStack` → `ScrollView` (`refreshable` when the screen refreshes) → `VStack` of the content, with `navigationTitle(title)` for the native large title and a `Toolbar` for the trailing buttons (the profile button). The bottom clearance for the tab bar and the now-playing pill is a trailing `Spacer` of `useTabContentInset()` + the safe-area bottom.
- Type through `swiftFont(token, size)` → `font({ family, size })` with the Sand families (`type.ts`); the display title uses the navigation title's own font. If a family does not resolve on the device, the fallback is `design: 'serif'` for display and the system font for UI, ledgered, never a crash.
- Colours only from `useJariya()` tokens, through `foregroundStyle`, `background`, `tint`. A Sand card is `VStack` + `padding(20)` + `background(card)` + `cornerRadius(24)` + `strokeBorder(cardBorder)`; on iOS 26 with glass on it is `glassEffect('regular')` instead. Primary buttons are `Button` + `buttonStyle('borderedProminent')` + `buttonBorderShape('capsule')` + `controlSize('large')` + `tint(buttonFill)`; outlined ones `buttonStyle('bordered')`.
- Rings and gauges are the system's `Gauge` (`gaugeStyle('accessoryCircularCapacity')`) and `ProgressView`; icons are `Image systemName`; the star badge is a `ZStack` of `Image systemName="seal.fill"` in `goldBadge` and the number.
- What stays React Native, hosted inside the screen through `RNHostView`: the river (`RiverView`), the sky background (`Sky`), the week drops, the star sky (`QuranSky`), and every Quran text in the Amiri font. Pressables inside them keep working.
- Loading is `ProgressView`; a failure is `ContentUnavailableView` with a retry `Button`. No shimmer, no loops (§4.4 stands).
- Scope note (2026-11-13): the same approach now covers the screens pushed from Practice (quiz, Words by surah, length sheet, All words), built on `SwiftPage`; see `2026-11-13-practice-swiftui-design.md`.
- Accessibility: every control keeps a label (`accessibilityLabel` modifier); the jest mock in `jest.setup.ts` renders each SwiftUI component as a plain view keeping role, label, selection and press, so route tests drive the SwiftUI screens the same way.
- **Extended 2026-11-12 to the Reader's chrome and sheets** (see `2026-11-12-reader-swiftui-design.md`): small native hosts over the React Native list for the header, audio pill and toolbar, and fully native playback, reciter, info and map sheets. The Quran text and its list stay React Native.
- Order of work and the gate: **Today first**, checked on the iPhone and iPad before the other three, because a full-screen `Host` with custom fonts and native large titles inside expo-router's tabs is unproven in this app; then Read home (on Phase 3's data), Settings, Practice. The Phase 3 React Native Read home (StatsStrip, ContinueCard, restyled rows) is not built; the fallback keeps the current Read screen.

## 5. Responsive layout

The reference is 1194 × 834 pt (iPad, landscape).

| Screen | Width rule |
|---|---|
| Settings, Read home, Reader, sheets | full width with the page margin |
| Practice, vocabulary and Reflect flows | a centred column about 608 pt wide (51% of the iPad width) |
| iPhone | every screen is full width with a 16 pt margin |

- A `useLayout()` hook returns `{ isTablet, columnWidth, margin }`, based on `useWindowDimensions`.
- A `Column` component centres its children at `columnWidth`.
- The reference's list screens use two columns of cards only where it does (none; all lists are single column).

## 6. Screens

Each screen below names the existing Jariya code it changes and what is new.

### 6.1 Read home (the reference's "The Holy Qur'an")
- **Changes:** `app/(tabs)/read.tsx`.
- **Top stats strip** (new): streak (flame and count); the week as seven circles (done are teal with a check, today is outlined, others are sand with the weekday letter); points (a four-point star icon and a count such as 894.7k); time read (a clock icon and "16h 30m"); percentage of the Qur'an completed (an open-book icon).
  - On iPhone the strip scrolls horizontally.
  - Data: streak from `useDailyPortion`, the week from the daily portion history, time and completion from the new reading stats (§8).
- **Title row:** "The Holy Qur'an" in the display font, with mic, bookmark and search icon buttons on the right (44 pt targets). The mic opens recitation search (§9); bookmark opens the bookmarks list.
- **Continue reading:** a small label left and "See progress ›" right. A horizontal carousel of cards: the surah-number star badge, the surah name, "Verse 6 · Today", and a large faint number in `goldFaint` cropped at the card's bottom right. Cards are 280 × 96 on iPad and 240 × 88 on iPhone.
- **Segmented pill:** Surah / Juz / Hizb / Page, with a white selected pill over a `sand` track.
- **List rows:** the star badge; the surah name; a `goldText` subtitle ("Continue from Verse 7", or "200 verses · Madinah"); and a progress ring on the right (a partial arc in `ink`, a track in `sand`).

### 6.2 Reader
- **Changes:** `ReaderScreen`, `PillBar`, `NowPlaying`, `ReaderSettingsSheet`.
- **Audio pill** (top, floating): pause/play; a gradient progress bar with a marker; the time; the points counter (a star and a count); a back chevron. To its right, a chip showing the playing surah and a three-dot menu, then a map button (surah and juz navigator) and a close button. This replaces today's bottom pill.
- **Surah header:** a decorative frame with the Arabic surah name and an info button, then the basmala. The frame is Jariya's own ornament, not the reference's.
- **Word-by-word:** each word's Arabic with its English meaning underneath (wrapping), laid out right to left in wrapping rows, then the full translation below each ayah, then a hairline divider. This is today's tile with the meaning always on.
- **Bottom toolbar** (floating, blurred): read, search, a centre action, bookmark, settings.
- **Playback sheet:** the current position ("Currently on: Surah Al-'Ankabut verse 69 | Page 404"); the reciter as a button; range quick-select chips (Ayah N → Surah end, Ayah N → Quran end, Page N → Quran end, Page N, Surah → Quran end, Surah); a custom range with two pickers; a speed slider with 0.5× to 2× chips; and a full-width primary button. The selected chip is `chipOn`.
  - Repeat settings (built in stage 2.5) stay, as a "Repeat" section under Playback speed.
  - **Rulings made while building (2026-11-12):** ranges beyond the open surah ("… → Quran end") are not built until a cross-surah queue exists; the pill's time is the playing ayah's elapsed and total time; the custom range's two pickers are steppers, not wheels; the three-dot menu is the system action sheet (`ActionSheetIOS`, `Alert` elsewhere); the bottom toolbar's centre button opens the playback sheet rather than duplicating the pill's Play; word cells have explicit heights from `wordGeometry(fontScale)` after text overlapped on the iPhone.

### 6.3 Tafsir sheet
Built only when Quran Foundation grants access (see §9): a large sheet with a drag handle, the title "Tafsir", an info button and previous/next ayah; a three-way segmented control, **Simple / Moderate / Detailed**, each backed by one tafsir; the source title, the ayah reference in `goldText`, and the text in the reading serif. Quran quotations inside the tafsir use the Quran font, right to left.

### 6.4 Reflect
Built with Tafsir (§9): a gradient page with the title "Reflect", a three-step list that fades in ("Reading the tafsir", "Analysing the tafsir", "Finding a takeaway"), and a headline "Connecting the Qur'an to **you**" with "you" in `teal`. It shows while a takeaway is prepared, then the takeaway. Until Tafsir exists, Today's existing reflection stays.

### 6.4a Session complete
- **Changes:** `app/done.tsx` and the session summary.
- Layout from the reference: the streak flame and count, "That's 31 days of turning to the Qur'an!" (Jariya's own wording: "N days flowing"), the week circles, a full-width gradient progress bar with "3 / 5 min", a clock icon with the total time and "+3 min", the points star and total, then two buttons: **Finish** (outlined) and **Keep reading** (filled teal).
- The existing "your stream joined the family flow" wording and the family line stay.

### 6.5 Practice (Vocabulary)
- **Changes:** `app/(tabs)/memorize.tsx` becomes Practice. Memorize (the sky, due reviews) moves into a **Memorize** card in the list.
- **Header:** a gauge with a title "Vocabulary practice". The gauge is a three-quarter arc: a `sand` track, a `tealGraphic` fill and a rounded cap, around a glowing orb that shows "4.74%" and "Qur'an covered".
- **Stats row:** "3 mastered · 5 learning · 488 remaining", evenly spaced.
- **Buttons:** **Custom practice** (outlined) and **Quick practice** (filled `teal`), sharing one row.
- **List:** a **Words** card (our own stacked-cards illustration); a "Practice" label; then **Audio questions**, **Review and strengthen** and **Words by surah** with teal circular icons.
- **Sub-screens** (centred 608 pt column, with back and close):
  - *Words by surah:* "Practice vocabulary from a specific surah", "Choose from recent readings" (cards with the badge, name, verse range and "Today"), "or choose a custom range" (a row opening a start/end picker), and a **Start practice** primary button pinned at the bottom (disabled until a choice is made; the disabled style is outlined with muted text).
  - *Choose a practice length:* two pills (for example 10 and 20 words).
  - *All words:* back, a title, Custom/Quick buttons, a search icon, a filter dropdown ("All words") and a filter button, and a word count.
- **Quiz mechanics** are defined in §8.
- **Rulings made while building (2026-11-12):** Memorize was not pulled into its own card or a separate full-screen star-sky route — it stays inline under a plain "Memorize" label, below the new vocabulary section, to avoid re-testing a large already-correct surface for a cosmetic reorg (see the Phase 5 ledger). The sub-screens use the app's existing Back-only header, not a separate Close button. "Choose a custom range" is three steppers (surah, from, to), not a surah-picker sheet. A lemma whose part of speech has fewer than four distinct glosses is skipped in a quiz rather than failing it outright; the quiz fails only when nothing at all can be built.

### 6.6 Settings
- **Changes:** `app/settings.tsx` and `AccountSection`.
- A display title; a banner card (replace the reference's Donate with **Share Jariya** and a dark button, because we have no payments); then grouped cards of rows with `goldText` icons:
  1. Reader, Daily reading goal, Reading counter, Qur'an completion, Notifications, Downloads, Language (subtitle "System: English"), Appearance (a three-way **System / Light / Dark** segmented control inline under the row);
  2. Feedback ("Join our community") and Contact us ("Private support");
  3. Rate app, Share app, What's new, Privacy policy, Terms of service, Acknowledgements (About & credits);
  4. Profile, Family.
- "App blocking" and "Widgets" are left out (§9).
- Account tools (download my data, withdraw consent, delete account, sign out) stay under Profile.

Rulings for Phase 2 (2026-11-11), so that only what is real is wired:
- **Real rows:** Reader → the reader settings sheet (`/reader/settings`); Daily reading goal → the active learner's daily-goal sheet; Theme, Appearance and Reduce glass → the `SegmentedControl`s and switch that exist; Share app and the banner's **Share** → the system share sheet (`Share.share`) with one sentence and no URL (there is no store listing yet); What's new → `/account/whats-new`, the release notes from `copy`; Privacy policy → `/account/privacy`; Acknowledgements → `/account/about`; Profile → `/account/profile`, a pushed screen holding `AccountSection` and Sign out; Family → `/family`.
- **Not yet real:** Reading counter, Qur'an completion (Phase 3 data), Notifications, Downloads, Language, Feedback, Contact us, Rate app, Terms of service. They are listed where the reference lists them, with the subtitle **"Coming soon"**, in `muted` text, not pressable and with no chevron; never a fabricated address, store link or legal text.
- Rows are the Sand `Row` inside a `Card` (§7), icons `goldText`, in one `Column wide` so iPad keeps the 24 pt margin. `SettingsGroup`/`SettingsRow` (still used by `AccountSection`) take the same metrics and type so the Profile screen matches.

## 7. Components (new or restyled)

`Card`, `Row` (icon, label, subtitle, trailing), `SegmentedPill`, `Chip`, `PrimaryButton`, `OutlineButton`, `StarBadge`, `ProgressRing`, `ArcGauge`, `StatsStrip`, `WeekCircles`, `AudioPill`, `Sheet`, `Column`, and a `useLayout` hook; plus the native adapters `SegmentedControl`, `Symbol` and `NowPlayingAccessory` (§4.5). Each has a render test and a contrast test in both modes. (`FloatingTabBar` and `SearchPill` were built in Phase 1 and removed by the native shell.)

## 8. New data

| Feature | Source | Notes |
|---|---|---|
| Reading points ("hasanat") | computed on the device | 10 per Arabic letter of each ayah read, as the reference's counter does; stored per learner and shown on the stats strip, the audio pill and session complete. Needs a ruling (§10). |
| Time read and % completed | the existing reading history | % of ayat read at least once; time is summed from reading sessions that the reader starts recording. |
| Vocabulary mastery | `quran_words` (loaded roots and glosses) | each word has a state per learner: new, learning, mastered; a quiz answers moves it with a simple spaced-repetition ladder. Stored on the server in a new table `word_progress (learner_id, location, state, due_on, streak)` behind RLS, like `ayah_progress`. |
| Quiz questions | `quran_words` | meaning-to-word and word-to-meaning, four options with distractors from the same part of speech; **Audio questions** play the word's recitation (QF word audio) and ask for its meaning. |

A "word" for coverage is a distinct lemma, not a token, so the gauge counts 1,642 roots' lemmas, not 77k tokens. The reference's "488 remaining" implies a vocabulary of about 496 words; ours will be the number of distinct lemmas loaded (to be counted in the plan).

## 9. Out of scope, and why

- **App blocking** and **Widgets**: need native iOS code (Screen Time, WidgetKit) that Expo Go cannot run.
- **Tafsir sheet and Reflect**: designed above, but they wait on Quran Foundation granting tafsir access. They are built when it exists.
- **Recitation search** (the mic): needs a speech-recognition service; the button is hidden until then.
- **Downloads**: a screen listing downloadable reciters/surahs, with offline playback, is a separate project. The row opens a "coming soon" state.
- **Donate**: no payment provider is set up.

## 10. Needs the user's decision

1. The four-tab layout in §3 (Today, Read, Practice, Settings), with Family moved into Settings.
2. The points rule in §8 (10 points per Arabic letter) and whether to show points at all.
3. Whether the "Share Jariya" banner is wanted in place of Donate.

## 11. Execution

The work is split into phases, each with its own plan, built in this order. Each phase ends green and usable.

1. **Design system and shell:** the `sand` palette (light and dark, contrast-tested), fonts, the layout hook, the base components, the floating tab bar and search pill, and the four-tab navigation. *Shipped.*
1b. **Native shell (§3, §4.5):** the system tab bar with the search tab and the now-playing accessory, the `SegmentedControl`, `Symbol` and glass adapters, and their adoption in the screens that already have those controls. *Shipped.*
1c. **iPad bar and performance (§3 iPad, §4.4 performance rules):** the tablet bottom bar, and the four lag fixes. *Shipped.*
2. **Settings.** *Shipped.*
3. **Read home** and the stats strip. *Data layer shipped (server stats and time, client queries, reader timer); the screen is built under §4.6.*
3s. **SwiftUI screens (§4.6):** Today (with its new top bar), Read home, Settings, Memorize — each a SwiftUI `Host` on iOS with the React Native screen as the fallback. *Built; Today awaiting the device check.*
4. **Reader** and the playback sheet. *Shipped, awaiting the device check.*
5. **Practice:** the vocabulary server tables, routes and quiz, and the Practice screens. *Shipped, awaiting the device check.*
6. **Session complete.**
7. **Tafsir and Reflect** (when access exists).

**Models:** a stronger model for design judgment (the font choice, the overlay comparisons, the whole-branch review) and a lighter one for the repetitive component and screen work.

**Fidelity check:** after each screen, render it next to its reference screenshot at the same size, check the spacing, colour and type against the measurements here, and note any gap. A screen is done only when it matches.

## 12. Testing

- Component and route tests for every screen (the states: loading, error, empty, populated).
- Contrast tests for every token pair in both modes.
- Layout tests for iPad and iPhone widths, and for Dynamic Type at 1.3×.
- Server tests for the vocabulary routes against the test database.
- The usual full suite, tsc, lint and the iOS export.
- **On device:** each phase, in both modes, on iPad and iPhone.
