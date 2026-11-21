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

## Phase 3: Today Screen (Portion-First Design)
**Date:** 2026-11-21
**Commit:** `feat(today): portion-first Today screen`

### What Changed
1. **Portion-First Layout (§3 Wireframe Implementation):**
   - Top date line formatted with Gregorian date + offline Hijri date (`Sat 21 Nov · 6 Jumada II`) and profile avatar button.
   - Portion hero: Reem Kufi 40 display title (`Al-Mulk 1–10` / `Al-Kahf 1–20`), quiet subtitle (`Page 562 · about 5 minutes`), and a single filled primary button (`[ Continue reading ]`) in `madinah` (`#5FC79F` in Madinah Night) with white/ink text.
   - Hairline divider (`j.hairline`).
   - Weekly hizb-quarters progress row: `۞ ۞ ۞ ◇   This week: 3 of 4 quarters` using `illumination` gold markers (`#E2BC62`) and a single orchestrated completion haptic on daily portion complete.
   - Hairline divider (`j.hairline`).
   - Due review row: `${dueCount} ayahs due for review ›` linking directly to `/review`.
   - Daily reflection row: `"Indeed, with hardship comes ease." 94:6 ›` linking directly to that verse in the reader.
2. **Shared Data Engine (`mobile/src/features/today/useTodayData.ts` & `quarters.ts`):**
   - Unified data fetching, portion derivation, reading time estimation, and weekly quarters calculation between SwiftUI and React Native.
   - Added unit test suite `src/features/today/__tests__/quarters.test.ts`.
3. **Clean-up of Clutter:**
   - Removed `YourStreamSwift`, `TodayBarSwift`, `cards.tsx` stack, and gradient washes from the Today screen.
4. **Dual Platform Implementation:**
   - SwiftUI: `TodaySwift.tsx` with native `SwiftScreen`, `VStack`, `HStack`, `Divider`, `Image(systemName: "chevron.right")`, `swiftFont`.
   - React Native: `TodayNative` in `app/(tabs)/today.tsx` with identical visual tokens, responsive layout, and pull-to-refresh.
5. **Verification:**
   - All 170 mobile Jest test suites passed (1,439 tests).
   - All 50 server test files passed (235 tests).
   - 604/604 pages and 8,820/8,820 lines passed zero-defect cross-check audit.

## Phase 4: Mushaf / Read Screen (Default Mushaf, iPad Spread, Quiet Chrome)
**Date:** 2026-11-21
**Commit:** `feat(reader): Mushaf default, iPad spread, quiet chrome`

### What Changed
1. **Default Mushaf Mode:**
   - Changed `defaultReaderSettings.layout` to `'mushaf'` in `mobile/src/features/reader/readerSettings.ts`.
   - Removed "coming soon" gating so all 604 pages are immediately accessible. Verse-by-verse mode remains accessible via reader settings toggle.
2. **Quiet Chrome & Auto-Hide:**
   - Reader chrome automatically fades after 2 seconds of inactivity and toggles with a single tap in `ReaderScreen.tsx`.
   - Running head updated to crisp calm format: `Juz' ${juz} · ${name} · ${page}`.
3. **Facing Two-Page Spread on iPad Landscape:**
   - Implemented authentic Arabic book orientation: Even page on the right, Odd page on the left in two-up landscape mode on iPad.
   - Added `mobile/plugins/withIpadOrientation.js` to enable iPad landscape orientations while keeping iPhone locked to portrait.
4. **Keyboard Navigation:**
   - Added physical/hardware keyboard shortcuts in `MushafPager.tsx`: Spacebar toggles recitation play/pause, Arrow Left/Right navigates pages, Cmd/Ctrl+F navigates to `/search`.
5. **Surah List Revamp:**
   - Cleaned `ReadSwift.tsx` and `app/(tabs)/read.tsx`: Arabic titles in Reem Kufi display font, quiet subtitles, progress lines, and eliminated glass card clutter.
6. **Recitation Accessory & Speed Control:**
   - Updated `NowPlaying.tsx` with reciter name, ayah indicator, speed cycling (`0.75x`, `1x`, `1.25x`, `1.5x`, `2x`), and progress line.
7. **Verification:**
   - All 170 mobile Jest test suites passed (1,439 tests).
   - All 50 server test files passed (235 tests).
   - 604/604 pages and 8,820/8,820 lines passed zero-defect cross-check audit.

## Phase 5: Hifz Screen & Review System
**Date:** 2026-11-21
**Commit:** `feat(hifz): review queue and khatm grid`

### What Changed
1. **Persistent Khatm Store (`mobile/src/features/memorize/khatmStore.ts`):**
   - Built offline-first, AsyncStorage-persisted store tracking all 604 pages with statuses (`unread`, `reading`, `read`, `memorized`).
   - Computes overall progress, memorized page count, read page count, and provides toggle helpers.
2. **604-Cell Khatm Grid (`mobile/src/features/memorize/KhatmGrid.tsx`):**
   - Rendered interactive 604-cell progress matrix arranged in 30 Juz columns (ordered RTL for authentic Quran navigation).
   - Styled cells with `madinah` (`#5FC79F`) for memorized pages and `quiet` (`#A9B8AE`) for read pages.
   - Tapping any cell navigates straight to that page in the Mushaf reader (`/reader/${chapter}?page=${pageNumber}`).
   - Includes calm legend and clean statistics indicator (`${memorizedCount}/604 memorized`).
3. **Weekly Review Chart (`mobile/src/features/memorize/WeeklyReviewChart.tsx`):**
   - Clean, calm day-of-week bar chart rendered strictly in `j.madinah` with current day indicator and review count summary.
4. **Memorized Surah List (`mobile/src/features/memorize/MemorizedSurahList.tsx`):**
   - Displays mastered and in-progress surahs with authentic Arabic calligraphy in Reem Kufi display font, quiet ayah counts, and thin progress lines.
5. **3-Choice Review Grading (Again / Good / Easy):**
   - Updated `mobile/src/features/review/session.ts` and `ReviewSession.tsx` to 3 deliberate choices: **Again** (`hard`), **Good** (`good`), and **Easy** (`good`).
   - Cleanly mapped to the backend FSRS/Leitner box schema without breaking server contracts or tests.
   - Redesigned `ReviewCard.tsx` and `ReviewSummary.tsx` with clean `j.page` backgrounds, eliminating glassmorphism and gradient clutter in favor of calm typography.
6. **Dual Platform Hifz Screen:**
   - SwiftUI: `HifzSwift.tsx` with native `SwiftScreen`, `VStack`, `HStack`, and `SwiftRNHostView` embeddings.
   - React Native: `HifzNative.tsx` for Android with responsive layouts and full gesture support.
   - Tab 3 routing updated in `mobile/app/(tabs)/memorize.tsx`.
7. **Verification:**
   - All 171 mobile Jest test suites passed (1,436 tests).
   - All 50 server test files passed (235 tests).
   - 604/604 pages and 8,820/8,820 lines passed zero-defect cross-check audit.

## Phase 6: Unified Sheets & Onboarding
**Date:** 2026-11-21
**Commit:** `feat(ui): unified sheets and onboarding`

### What Changed
1. **Unified Sheet Design System (`mobile/src/features/reader/sheetStyles.ts`):**
   - Unified all sheet presentations on the authentic `page` background color (`contentStyle: { backgroundColor: j.page }` in `_layout.tsx`).
   - Replaced all legacy font references (Inter, Fraunces) with Reem Kufi display headers and Figtree UI typography.
   - Standardized sheet headers: Reem Kufi or Crimson title, clean hairlines, and removed gradient/glass card clutter.
   - Standardized single primary action at the bottom with plain, deliberate wording.
2. **Refactored Core Sheets:**
   - **WordSheet** (`mobile/src/features/reader/WordSheet.tsx`): Title `Word ${p} · Ayah ${verseKey}`, transliteration in Crimson, word actions card on `page`, primary action at bottom ("Add to Practice" / "In Practice").
   - **ReciterSheet** (`mobile/src/features/reader/ReciterSheet.tsx` & `mobile/src/features/reader/swift/ReciterSheetSwift.tsx`): Reem Kufi title "Reciters", Figtree typography, primary action "Keep listening".
   - **OfflineMushafSheet** (`mobile/src/features/reader/OfflineMushafSheet.tsx`): Reem Kufi title, storage stats, single primary action ("Download Full Mushaf (604 Pages)" / "Remove saved pages").
   - **ReaderSettingsSheet** (`mobile/src/features/reader/ReaderSettingsSheet.tsx`): Reem Kufi title, content on `page`, primary action "Done".
3. **3-Screen Sacred Onboarding:**
   - Built persistent store `mobile/src/features/onboarding/onboardingStore.ts` tracking daily goal, reciter, theme atmosphere, and completion state.
   - Built `mobile/src/features/onboarding/MiniMushafPage.tsx`: renders an authentic miniature Quran page (Al-Fatihah 1–7) with illuminated header banner and calligraphic script, live-adapting to the selected theme.
   - **Step 1 (Daily Goal):** Pages vs. minutes switcher, large stepper display, quick preset chips (`[1, 2, 4, 10, 20]`), and "Continue to Reciter" primary button.
   - **Step 2 (Reciter with 5s Preview):** Reciter radio selector (Alafasy, Abdul Basit, Husary, Minshawi) paired with a 5-second audio preview button that plays an authentic clip and automatically stops after 5s. Primary action: "Continue to Atmosphere".
   - **Step 3 (Atmosphere Preview & Launch):** 3-choice theme selector (Madinah Night ⭐, Limestone, Night) featuring live real miniature Mushaf page preview, concluding with primary button **"Begin Reading (Page 1)"** navigating straight to `/reader/1?page=1`.
4. **Dual Platform Implementation:**
   - SwiftUI: `mobile/src/screens/onboarding/OnboardingSwift.tsx` with native `SwiftScreen`, `VStack`, `HStack`, `SwiftButton`, and `SwiftRNHostView`.
   - React Native: `mobile/src/features/onboarding/OnboardingNative.tsx` for Android with edge-to-edge support, touch targets, and full accessibility roles.
   - Route: `mobile/app/onboarding.tsx` and entry routing in `mobile/app/index.tsx`.
5. **Unit Tests:**
   - Added `mobile/src/features/onboarding/__tests__/onboarding.test.tsx` (5 tests passing).
   - Added `mobile/src/features/reader/__tests__/unifiedSheets.test.tsx` (3 tests passing).
6. **Verification:**
   - All 173 mobile Jest test suites passed (1,444 tests).
   - All 50 server test files passed (235 tests).
   - 604/604 pages and 8,820/8,820 lines passed zero-defect cross-check audit.

## Phase 7: Android Compatibility & Performance Pass
**Date:** 2026-11-21
**Commit:** `fix(android): compatibility and performance pass`

### What Changed
1. **Screen Size Budgets (320 dp & 360 dp):**
   - Verified responsive grid fitting across narrow 320 dp viewports (`containerWidth = Math.max(0, width - 36)`) and standard 360 dp Android viewports with zero column overflows.
   - Tested responsive wrapping on Today, Hifz, and Onboarding screens.
2. **Font Scale & Accessibility:**
   - Configured dynamic type support scaling Latin UI elements up to `MAX_FONT_SCALE = 2.0` (200%) while preserving calligraphic geometric stability on sacred Mushaf lines.
   - Maintained automatic fallback to High Contrast monochrome palettes (`#000000` / `#FFFFFF`) when system accessibility contrast is enabled.
3. **Low-RAM (2 GB) Device Optimizations:**
   - Paging window clamped to `windowSize={3}`, `maxToRenderPerBatch={1}`, and `initialNumToRender={1}`.
   - Unmounted off-screen pages via `removeClippedSubviews={Platform.OS === 'android'}`.
   - Isolated word-level audio highlight re-renders strictly to the single line containing the active verse; the other 14 lines skip re-renders.
   - Replaced `Animated.View` on word tokens with lightweight native `View` on Android to eliminate thread bridge overhead.
4. **Android Manifest & System Bars:**
   - Enabled `predictiveBackGestureEnabled: true` in `app.json`.
   - Verified Madinah Night adaptive icon and dark splash screen background.
5. **Release Documentation:**
   - Created `docs/RELEASE.md` covering EAS build profiles, OTA channels, 9 Supabase database migrations, Android compatibility guidelines, and app store submission checklist.
6. **Unit Tests & Verification:**
   - Added `mobile/src/__tests__/androidCompatibility.test.ts` (7 tests passing).
   - All 174 mobile Jest test suites passed (1,451 tests).
   - All 50 server test files passed (235 tests).
   - 604/604 pages and 8,820/8,820 lines passed zero-defect cross-check audit.

## Phase 8: MVP Launch Readiness
**Date:** 2026-11-21
**Commit:** `chore(release): MVP launch readiness`

### What Changed
1. **Account Deletion & Data Privacy (App Store Guideline 5.1.1(v)):**
   - Verified end-to-end account deletion: `DELETE /me` endpoint on server (`server/src/account/routes.ts`), client hook `useDeleteAccount` (`mobile/src/api/account.ts`), and 2-step destructive confirmation sheet requiring the user to type "DELETE" (`mobile/src/features/account/AccountSection.tsx`).
2. **Performance Monitoring & Swipe Smoothness:**
   - Implemented dev-only frame drop / FPS overlay (`mobile/src/ui/perf/FpsOverlay.tsx`), mounted to root `_layout.tsx`.
   - Measures instantaneous frame delta over rolling 60-frame window, detects dropped frames exceeding 24ms budget, and displays real-time status pill.
   - Added unit test suite `mobile/src/ui/perf/__tests__/FpsOverlay.test.tsx`.
3. **Jest Open-Handle Resolution:**
   - Isolated open handle warning under Jest to React Query's default garbage collection timers (`gcTime: 5min`).
   - Configured `gcTime: Infinity` under test in `mobile/src/api/queryClient.ts` and `mobile/jest.setup.ts`, eliminating worker teardown warnings and enabling clean graceful test exits.
4. **App Icons & Splash Screen:**
   - Verified `mobile/app.json` configuration for Limestone (`#ECEEEA`) and Madinah Night (`#0B1A15`) splash screens, predictive back gestures, and monochrome adaptive icons.
5. **Empty, Offline & Error States:**
   - Verified state handling across Today, Mushaf, Hifz, and Search tabs with plain descriptive copy and actionable recovery steps.
6. **Full Verification:**
   - Mobile TypeScript (`tsc --noEmit`): 0 errors.
   - Mobile Test Suites: 175 passed (1,452 tests passed).
   - Server Test Files: 50 passed (235 tests passed).
   - Complete Quran Cross-Check Audit: 604/604 pages, 8,820/8,820 lines, 114 surahs, 6,236 verses passed zero-defect validation.
