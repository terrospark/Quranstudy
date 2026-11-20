# Jariya Redesign Execution Log

## Phase 1: Tokens (Mushaf Design Tokens, Madinah Night, Reem Kufi)
**Date:** 2026-11-21
**Commit:** `feat(theme): Mushaf design tokens, Madinah Night, Reem Kufi`

### What Changed
1. **Four Core Palettes:**
   - **Madinah Night** (Green Dark ⭐ signature): `#0B1A15` bg, `#10241D` page, `#EFE7D2` lamplight ink, `#A9B8AE` quiet, `#5FC79F` dome green accent, `#E2BC62` illumination gold, `#1C3A30` hairline.
   - **Limestone** (Light): `#ECEEEA` cool stone bg, `#FAF6EC` warm paper page, `#1A1D1B` ink, `#484F4B` quiet (passes >7:1 WCAG AAA), `#1F5A4A` madinah green, `#8A6A26` gold, `#D3D7D1` hairline.
   - **Night** (Neutral Dark): `#101312` bg, `#171A19` page, `#EDE9E1` ink, `#A7ADA9` quiet, `#7FBFA8` accent, `#D4B26A` gold, `#262B29` hairline.
   - **High Contrast:** Black & white modes passing 17:1 to 21:1 contrast ratios.
2. **Typography Revamp:**
   - Bundled **Reem Kufi** (`ReemKufi.ttf` with weights 400-700 from Khaled Hosny / Google Fonts + `OFL-ReemKufi.txt`). Assigned to `display` for surah headings and banners.
   - Bundled **Figtree** (`Figtree-Regular.ttf`, `Figtree-Medium.ttf`, `Figtree-SemiBold.ttf` + `OFL-Figtree.txt`). Assigned to `ui`, `uiMedium`, `uiSemiBold` for crisp, calm interface text.
   - Kept **Crimson Pro** for translations and sacred reading text.
   - Deleted unused heavy fonts: **Inter** (3 weights), **Fraunces**, and **Sora** along with their OFL files, trimming ~1.3 MB from bundled assets.
   - Updated typographic scale to: 40 (display/title), 28 (headline), 22 (heading), 17 (body), 15 (small), 13 (caption).
3. **Contrast Tests & Verification:**
   - Added automated 7:1 contrast test in `src/theme/__tests__/contrast.test.ts` verifying all `ink` and `quiet` pairs against both `bg` and `page` across all four themes.
   - All 168 mobile Jest test suites passed (1,464 tests).
   - All 50 server test files passed (235 tests).
   - 604/604 pages and 8,820/8,820 lines passed zero-defect cross-check audit.

## Phase 2: Navigation & Feature Flags
**Date:** 2026-11-21
**Commit:** `feat(nav): Today / Mushaf / Hifz tabs and feature flags`

### What Changed
1. **Feature Flags Engine (`mobile/src/config/flags.ts`):**
   - Implemented clean feature flags for: `family`, `roots`, `wordPath`, `quizVariants`, `prayer`, `reflections`, `algorithmLab`, `iosWidget`, `liveActivity`, `appIntents`, `androidWidget`, `twoPageSpread: true`, `onboarding: true`.
   - Added hidden "Experimental Flags" section at the bottom of Settings (revealed by long-pressing the App Version row) in both SwiftUI (`SettingsSwift.tsx`) and React Native (`SettingsNative`).
   - Added redirects to `/(tabs)/today` for all flagged-off routes (`app/family/index.tsx`, `app/root/[letters].tsx`, `app/practice/word-path.tsx`, `app/prayer/qibla.tsx`, `app/session/reflect.tsx`, `app/algorithm-lab.tsx`).
2. **3 Core Tabs + Search Role:**
   - Streamlined bottom navigation to 3 core tabs: **Today** (`today`, with time-of-day contextual SF/Material icons via `getTodayIcons`), **Mushaf** (`read`, open book with `book.pages`), and **Hifz** (`memorize`, closed book with review count badge), plus global **Search** role.
   - Removed `journey` from the tab bar; deep links to `/journey` now redirect to `/(tabs)/today`.
   - Moved `settings` out of the tab bar into an accessible modal formSheet presented from the learner profile initial button (`ProfileButton.tsx`).
   - Preserved deep-link compatibility for `/settings` via `app/settings.tsx` and `app/(tabs)/settings.tsx`.
3. **Permissions and Configuration (`app.json`):**
   - Removed `NSLocationWhenInUseUsageDescription` and `expo-location` plugin since location is only needed for prayer times which is flagged off in MVP.
   - Enabled `predictiveBackGestureEnabled: true` for Android.
   - Updated Android adaptive icon background and splash screen dark mode to Madinah Night (`#0B1A15`) and light mode to Limestone (`#ECEEEA`).
4. **Theme Picker Options (`options.ts`):**
   - Updated `FAMILIES` options to: Madinah Night (`madinahNight`), Limestone (`limestone`), Night (`night`).
5. **Verification:**
   - All 169 mobile Jest test suites passed (1,465 tests).
   - All 50 server test files passed (235 tests).
   - 604/604 pages and 8,820/8,820 lines passed zero-defect cross-check audit.
