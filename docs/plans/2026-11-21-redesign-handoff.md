# Jariya redesign: handoff brief

**For:** the next agent (Gemini 3.8) taking over the full redesign and MVP build.
**From:** the previous session (Claude Opus 5.5), 2026-11-21.
**Owner's instruction:** "Just do it. I will decide later." Build everything below. Put anything optional behind a feature flag so the owner can switch it on or off later. Do not stop to ask about scope.

---

## 0. Read this first

| Item | Value |
|---|---|
| Repo | `/home/erowmajor/Documents/Jariya/Quranstudy` |
| Branch | `feat/sand-redesign` (work here, commit per phase, **do not push**) |
| Last commits | `c12106c` progress engine, `8cf4f9b` reader MVP (Mushaf, QCF V2, offline packs, audio follow) |
| Stack | Expo SDK 58, React Native 0.88, expo-router 58, `@expo/ui` 58 (SwiftUI), Reanimated 4, FlashList 2, React Compiler on |
| Server | `server/` (Fastify + Vitest), Supabase migrations in `supabase/migrations/` |
| Design skill | `~/.gemini/skills/frontend-design/SKILL.md`. **Read it before any UI work** and follow its plan → critique → build → critique process. |
| Earlier plan | `~/.gemini/antigravity-cli/brain/7b7170d6-dfe9-4b66-bbcb-bb25a9830338/redesign-mvp-plan.md` (this brief replaces it where they disagree) |

### Hard rules
1. **Quran text is sacred data.** Never normalise, strip, reorder or "fix" Arabic letters, diacritics or QCF glyph codes. `textIntegrity.test.ts` and `mushafAllPages.test.ts` must keep passing.
2. Shell commands in this repo need `BypassSandbox: true`.
3. Git identity is already set locally (`terrospark`). Commit at the end of each phase with a conventional message. Never push.
4. Before each commit, run all of these and get them green:
   ```bash
   cd mobile && npx tsc --noEmit && npx jest
   cd ../server && npm test
   cd ../mobile && npx tsx scripts/cross-check-all-pages-and-lines.ts   # must report 604/604, 0 overflows
   ```
5. When a test asserts an old colour, font or label that this brief changes on purpose, update the test. Don't weaken it: assert the new token.
6. No new paid services or API keys. All fonts must be OFL or similarly free licensed, with the licence file committed next to the font.

---

## 1. Platform strategy (owner's decision)

> **iOS and iPadOS: SwiftUI everywhere, using every native feature that fits.
> Android: React Native, working on every Android phone.**

The repo already has this split: `src/ui/swift/available.ts → swiftUIScreens()` returns true on iOS, and screens come in pairs (`TodaySwift.tsx` / RN equivalent). Keep that pattern and complete it.

### 1a. Shared core (both platforms, do not fork)
- Data, API, sync outbox, audio engine, reader settings, Zustand stores.
- **The Mushaf page renderer** (`MushafLines.tsx`, `mushafLayout.ts`, `qcfFont.ts`, `MushafPager.tsx`). On iOS it is hosted inside SwiftUI through `src/ui/swift/SwiftRNHostView.tsx`. Its line engine is verified on all 604 pages, so don't rewrite it in SwiftUI.
- Theme tokens (`src/theme/palettes.ts`, `type.ts`), consumed by both `useJariya()` (RN) and `swiftFont` / SwiftUI colours.

### 1b. iOS and iPadOS: SwiftUI via `@expo/ui/swift-ui`
Build every screen's chrome in SwiftUI: navigation, lists, forms, sheets, toolbars, settings, Hifz review, Today. Use these features. Each line says where it goes:

| Feature | Where |
|---|---|
| `NavigationStack`, large titles, `Toolbar` / `ToolbarItem` | All tab roots |
| **Liquid Glass** (iOS 26, `expo-glass-effect` / glass modifiers, gated by `liquidGlassAvailable()`) | **Chrome only:** tab bar, reader toolbar, audio bottom accessory. Never behind Quran text or content lists. |
| Tab bar `minimizeBehavior='onScrollDown'` + `NativeTabs.BottomAccessory` | Already wired in `app/(tabs)/_layout.tsx`. The accessory becomes the "now reciting" bar. |
| **iPad `sidebarAdaptable` tabs** | On iPad the tabs turn into a sidebar listing the 114 surahs under "Mushaf". |
| `searchable` + search tab role | Global search (surah, ayah text, translation, root) |
| `List` with `swipeActions` and `contextMenu` | Surah list (bookmark, download, play), Hifz queue (snooze, mark known) |
| `sensoryFeedback` / haptics | Page turn, review grade, portion complete |
| Sheets with `presentationDetents` | Word, tafsir, reciter, settings, offline packs |
| `Picker`, `Toggle`, `Slider`, `Stepper` (native) | Settings, reader settings |
| `ProgressView` / `Gauge` | Offline downloads, hizb-quarter progress |
| Dynamic Type + Bold Text + Reduce Motion + Increase Contrast | Everywhere. Map Increase Contrast to the high-contrast palette. |
| **iPad two-page spread** | In landscape, show facing Mushaf pages (even on the right, odd on the left, as in print). Needs `orientation` in `app.json` to allow landscape **on iPad only** (keep phones portrait). |
| iPad keyboard shortcuts (← → page, space play/pause, ⌘F search) and pointer hover | Reader |
| Stage Manager / split view resizing | All layouts must reflow at any width (use `useLayout()`). |
| Lock Screen and Control Centre media controls | Already provided by `expo-audio` background playback. Set the title to "Surah · Ayah n". |
| **Stretch, behind flags:** Home Screen widget (today's portion + streak), Live Activity / Dynamic Island while reciting, App Intent "Continue reading" | Use a config plugin such as `expo-apple-targets`. If it can't be done without breaking the build, leave the flag off and write down why. |

### 1c. Android: React Native, every phone
- Use the RN screens with the same tokens. Follow Material 3 behaviour (ripple already exists in `src/ui/ripple`, native tabs give Material bars) but keep Jariya's palette. **No dynamic colour.**
- **Compatibility targets:** the minimum Android SDK that Expo 58 supports (check, and set it explicitly with `expo-build-properties`). Test layouts at 320 dp and 360 dp widths, font scale 2.0, foldables and tablets (unfolded width ≥ 600 dp gets the two-pane layout), Android 15/16 edge-to-edge insets, and gesture plus 3-button navigation.
- **Low-end performance:** no blur or glass on Android (use solid `surface` colours). Use FlashList for every long list, `getItemType` on surah rows, no shadows on list rows. Keep the Mushaf pager window at 3 pages max on devices with < 3 GB RAM.
- Turn on `predictiveBackGestureEnabled: true` in `app.json` and check that sheets and reader dismiss correctly.
- Adaptive + monochrome icon already exist. Update their colours to the new palette.
- **Stretch, behind flag:** Android home widget (portion + streak) via `react-native-android-widget`.

---

## 2. The design: "The Mushaf sets the rules"

Everything comes from the printed Madinah Mushaf and the Prophet's Mosque, not from app conventions. The **Mushaf page is the one bold element**. The rest of the interface stays quiet: content sits directly on the background, separated by hairlines, with no glass cards, gradient fills or drop shadows behind content.

Remove everywhere: gradient `washes`, `sky` day-band backgrounds as page fills, `glassShadow` on content, the 10 `textTransform: 'uppercase'` labels, stacked identical cards.

### 2a. Palettes: four themes

Replace the `noor` / `nightGold` / `paper` families in `src/theme/palettes.ts` with these. Keep the `Jariya` interface shape working so screens compile, but map old keys (`teal`, `flame`, `stream2`, …) onto the new tokens, then remove the dead keys once nothing uses them.

| Token | **Limestone** (light) | **Night** (neutral dark) | **Madinah Night** (green dark) ⭐ new | **High contrast** |
|---|---|---|---|---|
| `bg` app background | `#ECEEEA` | `#101312` | `#0B1A15` | `#FFFFFF` / `#000000` |
| `page` Mushaf surface | `#FAF6EC` | `#171A19` | `#10241D` | `#FFFFFF` / `#000000` |
| `ink` | `#1A1D1B` | `#EDE9E1` | `#EFE7D2` (lamplight) | `#000000` / `#FFFFFF` |
| `quiet` secondary | `#4F5652` | `#A7ADA9` | `#A9B8AE` | `#1A1A1A` / `#E6E6E6` |
| `madinah` accent | `#1F5A4A` | `#7FBFA8` | `#5FC79F` (dome green) | `#004D3A` / `#8FFFD0` |
| `illumination` gold | `#8A6A26` | `#D4B26A` | `#E2BC62` | `#5C4300` / `#FFD670` |
| `hairline` | `#D3D7D1` | `#262B29` | `#1C3A30` | `#000000` / `#FFFFFF` |

**Madinah Night** is the signature theme. Imagine the Prophet's Mosque after Isha: deep green-black stone, the green dome, warm lamplight on the text. Make it the default dark theme in the theme picker, show it first in the onboarding preview, and use it for the App Store screenshots. Its surah banners use `illumination` gold hairline frames. Its follow-along highlight is a soft `madinah` glow behind the ayah (opacity ≤ 0.18), never a box.

Every `ink` and `quiet` pair must pass **7:1** against both `bg` and `page`. Add a test in `src/theme/__tests__/` that checks this automatically for all four themes using `contrast.ts`.

Tajweed colours stay as they are (already WCAG AAA tuned last session). Check they stay readable on the Madinah Night `page`, and add a variant if not.

### 2b. Type: be distinctive

| Role | Face | Why |
|---|---|---|
| Quran | QCF V2 per-page fonts / Uthmanic Hafs (unchanged) | Sacred, verified |
| **Display:** surah names, Today's portion title, big numerals, banners | **Reem Kufi** (Google Fonts, OFL, has Arabic + Latin) | Its geometric Kufi echoes the surah-title panels of the Madinah Mushaf. It's the app's typographic signature. Use it large (≥ 24 pt) only. |
| Translation and long reading | **Crimson Pro** (already bundled) | Calm book serif, body 17–19 pt, line-height 1.55, ≤ 70 characters per line |
| Interface (buttons, lists, labels) | **iOS:** system SF via SwiftUI (gets Dynamic Type, Bold Text, optical sizes for free). **Android:** **Figtree** (already in `assets/fonts`, add it to `fonts.ts`) | Interface text should feel native and step back so the display and reading faces carry the personality |
| Arabic interface labels | Reem Kufi at small sizes in Arabic, or Noto Kufi Arabic (bundled) if Reem Kufi is weak below 15 pt (test it) | |
| Ayah numbers | Arabic-Indic digits (٣٤) inside the end-of-ayah marker, with a setting for Western digits | Matches print |

- **Remove** Inter, Fraunces and Sora from `fonts.ts` and `assets/fonts` (plus their OFL files). Update `type.ts` tokens: `display → ReemKufi`, `reading → CrimsonPro`, `ui → Figtree` (Android) / system (iOS).
- Scale: 40 / 28 / 22 / 17 / 15 / 13. Sentence case everywhere.
- Download Reem Kufi from the official Google Fonts GitHub repo (`google/fonts`, `ofl/reemkufi`), commit `ReemKufi-*.ttf` + `OFL-ReemKufi.txt`.

### 2c. Navigation: be creative but stay clear

Three tabs plus search. Each icon carries live information:

| Tab | Label | Icon behaviour |
|---|---|---|
| Today | **Today** | Follows the time of day using the existing `DayBand` logic: `sunrise` after Fajr → `sun.max` midday → `sunset` at Maghrib → `moon.stars` at night (SF Symbols on iOS, matching Material icons on Android). |
| Mushaf | **Mushaf** | Open book, `book.pages`. On iOS use the SF Symbol variable value to fill it as today's portion progresses. |
| Hifz | **Hifz** | `text.book.closed` / layered pages. Badge with the review count due (native tab badge). |
| Search | system role | Searches surahs, ayah text, translation and roots |

- **Journey** is removed as a tab. Streak and the week's hizb quarters go to Today. Review statistics and the memorised-pages map go to Hifz.
- **Settings** opens from the profile button (`ProfileButton.tsx`) as a SwiftUI sheet on iOS and a full screen on Android.
- Update `src/ui/tabs/tabItems.ts`, `app/(tabs)/_layout.tsx`, `TabletTabBar` and their tests. Keep the old routes as redirects so deep links don't break.

### 2d. Signature moments (one bold moment each, not decoration everywhere)
1. **Portion complete:** the hizb-quarter marker ۞ for the day fills with `illumination` gold, with a single haptic. One orchestrated animation, turned off under Reduce Motion.
2. **Khatm progress (Hifz tab):** a 604-cell grid, one cell per Mushaf page, arranged in 30 juz columns. Read pages are `quiet`, memorised pages are `madinah`. Tap a cell to open that page. This is the main progress visual and replaces percentage rings.
3. **Running head in the reader:** `Juz 15 · Al-Kahf · 293`, set like a printed page header, fading with the chrome.

---

## 3. Screens to build

ASCII wireframes are intent, not pixel specs. Follow `frontend-design`: write a short token/layout plan per screen, critique it against the brief, then build.

### Today
```
Sat 21 Nov · 6 Jumada II                         (◯)
                                                     
Al-Kahf 1–20                ← Reem Kufi 40
Page 293 · about 9 minutes  ← quiet
                                                     
[ Continue reading ]        ← only filled button (madinah)
─────────────────────────────────────────────────────
۞ ۞ ۞ ◇   This week: 3 of 4 quarters
─────────────────────────────────────────────────────
6 ayahs due for review                             ›
"Indeed, with hardship comes ease." 94:6           ›
```
Remove `YourStreamSwift`, gradient cards and the `cards.tsx` stack.

### Mushaf (Read)
- Root: surah list. Arabic name (Reem Kufi) + English name + a thin progress line, sections by juz, `swipeActions` (download / bookmark / play). On iPad the list sits in the sidebar with the page beside it.
- **Mushaf mode is on by default.** Find and remove the "coming soon" gating from commit `9a54215`. Verse-by-verse mode stays as a toggle in reader settings.
- Chrome hides after 2 s of no interaction and comes back with one tap. The bottom accessory shows the reciter, ayah, play/pause and speed.
- iPad landscape: two-page spread. Phones: single page.

### Hifz
- "Due today" queue → review card: the ayah is hidden, the learner recites, taps to reveal, then grades with **3** choices: Again / Good / Easy (map onto the existing FSRS grades on the server; keep server tests green).
- Khatm grid (2d.2), memorised surah list, weekly review chart (simple bars, `madinah` only).

### Sheets
Word, tafsir, reciter, reader settings, offline packs, profile/settings. All follow one pattern: Reem Kufi or Crimson title, content on the `page` colour, one primary action at the bottom, plain wording ("Download Juz 15", "Remove saved pages", "Keep listening").

### Onboarding (new, 3 screens)
1. Daily goal: pages or minutes (stepper).
2. Reciter, with a 5-second preview.
3. Theme preview: Limestone, Night and **Madinah Night**, shown as a real Mushaf page. Then go straight to page 1 (or the user's last page).

---

## 4. MVP scope (owner: "just do it")

Create `mobile/src/config/flags.ts`:
```ts
export const flags = {
  family: false, roots: false, wordPath: false, quizVariants: false,
  prayer: false, reflections: false, algorithmLab: __DEV__,
  iosWidget: false, liveActivity: false, appIntents: false, androidWidget: false,
  twoPageSpread: true, onboarding: true,
} as const;
```
- Flagged-off features: hide their entry points and redirect their routes to Today. **Don't delete the code.**
- Remove `NSLocationWhenInUseUsageDescription` and the `expo-location` plugin only if `prayer` is off **and** nothing else uses location (check first). Otherwise App Review will ask why the app requests location.
- Add a hidden "Experimental" section at the bottom of Settings (long-press the version number) that lists the flags as read-only, so the owner can see what exists.

---

## 5. Launch readiness (do these too)

- [ ] Account deletion inside the app (App Store requirement). Check whether `server/src/account/routes.ts` already supports it, add an endpoint if not, and add a confirm flow.
- [ ] Empty, offline and error states for every tab, written as "what happened, and what to do next".
- [ ] Performance: cold start < 2 s, Mushaf swipe at 60 fps on a 2 GB Android, cached page < 300 ms. Add a simple perf test or a dev-only frame-drop overlay.
- [ ] Accessibility: VoiceOver/TalkBack reads a whole ayah with its number. Every control has a label. Increase Contrast switches to the high-contrast theme.
- [ ] Fix the Jest open-handle leak ("worker process has failed to exit gracefully"). Find it with `--detectOpenHandles`.
- [ ] Splash screen and adaptive icon colours updated to Limestone / Madinah Night (`app.json`).
- [ ] Write `docs/RELEASE.md`: EAS build profiles, OTA channel, Supabase migrations to apply (9 new ones dated 2026-11-18…24), store screenshot list (Madinah Night first), privacy labels.
- [ ] Licence check: QCF fonts terms, Uthmanic Hafs notice (present), Reem Kufi OFL, corpus data excluded (`.gitignore`).

---

## 6. Phase order and commits

| # | Phase | Done when | Commit message |
|---|---|---|---|
| 1 | Tokens: 4 palettes incl. Madinah Night, Reem Kufi + Figtree, remove Inter/Fraunces/Sora, contrast test | All tests green, app renders in all 4 themes | `feat(theme): Mushaf design tokens, Madinah Night, Reem Kufi` |
| 2 | Flags + navigation: 3 tabs + search, live icons, settings to profile, redirects | Tab tests updated and green | `feat(nav): Today / Mushaf / Hifz tabs and feature flags` |
| 3 | Today (SwiftUI + RN) | Matches §3 wireframe on iPhone, iPad, small Android | `feat(today): portion-first Today screen` |
| 4 | Mushaf: default on, list, chrome autohide, iPad spread, keyboard shortcuts | 604/604 cross-check still green | `feat(reader): Mushaf default, iPad spread, quiet chrome` |
| 5 | Hifz: queue, 3-grade review, khatm grid | Server + mobile tests green | `feat(hifz): review queue and khatm grid` |
| 6 | Sheets + onboarding | | `feat(ui): unified sheets and onboarding` |
| 7 | Android compatibility pass (sizes, font scale, edge-to-edge, predictive back, low-RAM) | Notes in `docs/RELEASE.md` | `fix(android): compatibility and performance pass` |
| 8 | Launch readiness (§5) + stretch native features behind flags | Checklist ticked or each gap written down | `chore(release): MVP launch readiness` |

After each phase, add a short entry to `docs/plans/2026-11-21-redesign-log.md`: what changed, what was skipped and why, screenshots if a simulator is available. If something in this brief turns out to be impossible with `@expo/ui` 58, choose the closest native option, write it down in the log, and keep going.

---

## 7. Key files

```
mobile/app/(tabs)/_layout.tsx            tab shell (NativeTabs, BottomAccessory)
mobile/src/ui/tabs/tabItems.ts           tab definitions
mobile/src/ui/swift/*                    SwiftUI building blocks (SwiftScreen, SwiftRNHostView, type.ts)
mobile/src/theme/palettes.ts             palettes (replace)
mobile/src/theme/type.ts, fonts.ts       type tokens and font loading
mobile/src/theme/contrast.ts             contrast helpers for the 7:1 test
mobile/src/screens/{today,read,journey}  SwiftUI screens
mobile/src/features/reader/*             Mushaf engine (shared, verified; don't break)
mobile/src/features/reader/qcfFont.ts    QCF fonts and offline packs
mobile/scripts/cross-check-all-pages-and-lines.ts   604-page audit
mobile/app.json                          orientation, splash, icons, plugins
```
