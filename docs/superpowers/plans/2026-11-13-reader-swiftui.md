# Reader SwiftUI Chrome Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On iOS, draw the Reader's header, audio pill, bottom toolbar and all four sheets in SwiftUI, leaving the Quran text and its list in React Native and every existing RN component as the fallback.

**Architecture:** `ReaderScreen.tsx` stays the root with its `FlashList`. Each overlay (header, pill, toolbar) switches on `swiftUIScreens()` between the existing RN component and a new SwiftUI one that lives in its own `Host` with `matchContents`, as the `Slider` adapter does. Each sheet route switches between its RN sheet and a SwiftUI one built on a new `SwiftSheet`. All hooks and state are shared; nothing in `src/audio`, `src/state` or `src/api` changes.

**Tech Stack:** Expo SDK 58, `@expo/ui/swift-ui` 58.0.27 (Host, HStack/VStack/ZStack, Button, Image, Text, ProgressView, Circle, ScrollView, LazyVStack, Picker), jest + RNTL v14 with the `@expo/ui` mock in `jest.setup.ts`.

**Spec:** `docs/superpowers/specs/2026-11-12-reader-swiftui-design.md` (and `2026-11-11-sand-redesign-design.md` §4.5, §4.6 for the native-layer rules).

## Global Constraints

- The Quran text, `VerseTile`, the `FlashList` and `SurahHeader` are not touched.
- Fallback: every RN component built in Phase 4 stays and is what Android, web and jest-with-`swiftUIScreens() === false` render. Existing reader tests pin `swiftUIScreens` to false and must stay green unchanged.
- Overlay sizes are fixed so list offsets do not move: header 44 pt, pill 56 pt, toolbar 64 pt.
- Same labels as the RN chrome: "Back", "{surah}, playback", "Surah and juz map", "More", "Close", "Play"/"Pause"/"Loading", "Show translation"/"Hide translation", "Search", "Playback options", "Bookmark", "Reader settings".
- Colours from `useJariya()`; fonts through `swiftFont`; glass only when `useGlassOn() && liquidGlassAvailable()`, with `cornerRadius` given.
- Native facts already learned (keep): a label-less `Button` ignores `systemImage` (put `Image` as the child, use `SwiftIconButton`); `ProgressView` value is 0–1; container labels need `accessibilityElement('ignore')`.
- `mobile/` is never run through `prettier --write`; never stage `supabase/config.toml`; commit trailer from the latest reminder.
- Gate per task: the named tests with `--runInBand`; last task: full `npx jest --runInBand`, `tsc`, `eslint`, `expo export --platform ios`.

## Review Focus

1. A small `Host` over the list must not swallow touches outside its own bounds (the RN wrapper keeps `pointerEvents="box-none"` and the host hugs its content).
2. The same play state in two places: the SwiftUI pill and the RN fallback read `usePlayAction`; pressing Play in the pill must leave the playback sheet's button in step.
3. Reduce glass / Reduce Transparency on: no `glassEffect`, a solid card colour instead.
4. A long surah name in the chip at 320 pt: it truncates to one line and the four icon buttons stay 44 pt.
5. A sheet opened with no reader open (deep link): no crash; the same calm states the RN sheets show.

## Rulings recorded up front

- **Lists in sheets are `ScrollView` + `LazyVStack`, not SwiftUI `List`.** The spec names `List`; Read home already scrolls 114 native rows with `LazyVStack` and that was checked on a device, while `List` is unused in this app. Cost if wrong: swap the container.
- **The audio error card stays RN** above the toolbar (spec §3).
- **`SurahInfoSheet` and `ReaderSettingsSheet`:** info becomes SwiftUI (spec); reader settings (text size, translation) is not in the spec's list and stays RN in this plan. Cost if wrong: one more small sheet.

---

### Task 1: `SwiftSheet` and `SwiftChips`

**Files:**
- Create: `mobile/src/ui/swift/SwiftSheet.tsx`, `mobile/src/ui/swift/SwiftChips.tsx`
- Modify: `mobile/src/ui/swift/index.ts` (export both)
- Test: `mobile/src/ui/swift/__tests__/sheet.test.tsx`

**Interfaces:**
- Produces:
  - `SwiftSheet({ testID?, children })`: `View flex:1` → `Host` (fills, `colorScheme`, `seedColor={accent}`) → `ScrollView` (`testID="swift-sheet-scroll"`, `scrollContentBackground('hidden')`, `background(j.bg, { ignoresSafeAreaEdges: 'all' })`) → `VStack` (`alignment="leading"`, `spacing={16}`, `padding({ all: 24 })`).
  - `SwiftChips<T extends string | number>({ label, options, value, onChange })`: a caption `Text` (`label`), then a horizontal `ScrollView` of pill `Button`s. Each button: `accessibilityLabel(option.label)`, the `isSelected` trait when chosen, `tint(chipOn)` + `buttonStyle('borderedProminent')` when chosen else `buttonStyle('bordered')`, `buttonBorderShape('capsule')`. Pressing the chosen chip does nothing; another calls `haptics.select()` then `onChange`. The group `HStack` carries `testID={`chips-${label}`}`.

- [ ] **Step 1: Write the failing tests.** `SwiftSheet` renders children inside `swift-sheet-scroll`, whose modifiers include the page background with `ignoresSafeAreaEdges: 'all'`. `SwiftChips`: four options render four buttons by label; the chosen one has the prominent style and the others bordered; pressing another calls `onChange` once with its value and `haptics.select`; pressing the chosen one calls nothing.
- [ ] **Step 2: Run to see them fail.** Run: `npx jest src/ui/swift/__tests__/sheet.test.tsx`. Expected: FAIL, modules missing.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run to see them pass,** then `npx jest src/ui/swift`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): SwiftSheet and SwiftChips"`

### Task 2: Native header, audio pill and toolbar

**Files:**
- Create: `mobile/src/features/reader/swift/ReaderHeaderSwift.tsx`, `AudioPillSwift.tsx`, `ReaderToolbarSwift.tsx`, `mobile/src/features/reader/swift/chrome.tsx` (the shared `ChromeHost` wrapper)
- Modify: `mobile/src/features/reader/ReaderScreen.tsx` (each overlay: `swiftUIScreens() ? <XSwift …/> : <X …/>`, same props), `mobile/src/features/reader/ReaderHeader.tsx` and `ReaderToolbar.tsx` only to export what the Swift twins reuse (the bookmark handler becomes `useBookmark(chapter, visibleVerse)` in `usePlayAction.ts`'s folder; the chip name becomes `useChipName(chapter, meta)`)
- Test: `mobile/src/features/reader/__tests__/chromeswift.test.tsx`; existing reader suites get `jest.mock('../../../ui/swift/available', () => ({ swiftUIScreens: () => false }))` where they render `ReaderScreen`

**Interfaces:**
- Consumes: `usePlayAction`, `useAudioClock`, `formatClock`, `useReadingStats`, `readerMenuItems`/`showReaderMenu`, `SwiftIconButton`, `swiftFont`.
- Produces:
  - `ChromeHost({ height, glass, radius, children })`: `Host matchContents={{ vertical: true }} style={{ width: '100%', height }}` → an `HStack` with `frame({ maxWidth: Infinity, height })`, and `glassEffect({ glass: { variant: 'regular' }, shape: 'roundedRectangle', cornerRadius: radius })` when glass is on, else `background(j.card)` + `cornerRadius(radius)`.
  - `useBookmark(chapter, visibleVerse): () => void`; `useChipName(chapter, meta): string`.
  - `ReaderHeaderSwift`, `AudioPillSwift`, `ReaderToolbarSwift` with the same props as their RN twins.

- [ ] **Step 1: Write the failing tests** (mock `swiftUIScreens` true for the screen test; render the three components directly for the rest). Header: exactly the five labelled buttons in order; the chip pushes `/reader/playback`, map pushes `/reader/map`, More opens the action sheet with the three titles, Back and Close call `onClose`; the chip names the playing surah when it differs; the portion text shows. Pill: `0:12 / 0:31` from the clock store while this chapter plays; Play starts the chapter and the label becomes Pause; `ProgressView` value is `(index + 1) / total` and 0 when another surah plays; points `1.2k`, absent when null; no `glassEffect` modifier when `useGlassOn` is false. Toolbar: five labelled buttons in order; each action as the RN toolbar's tests assert (translation toggle, `router.navigate('/search')`, push playback, bookmark saves playing-else-visible ayah, push settings). Screen: with `swiftUIScreens` true `ReaderScreen` renders the three Swift overlays and still the RN `reader-list` and `SurahHeader`; the list's `initialScrollIndexParams.viewOffset` is still −116.
- [ ] **Step 2: Run to see them fail.** Run: `npx jest src/features/reader/__tests__/chromeswift.test.tsx`. Expected: FAIL, modules missing.
- [ ] **Step 3: Implement.** RN wrappers in `ReaderScreen` keep their absolute positions and `pointerEvents="box-none"`.
- [ ] **Step 4: Run to see them pass,** then `npx jest src/features/reader __tests__/app/reader.test.tsx __tests__/app/nowplaying.test.tsx --runInBand`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): Reader header, audio pill and toolbar in SwiftUI"`
- [ ] **Step 6: Device gate.** Warm the Metro bundle and hand over for the iPhone/iPad check (spec §8) before Tasks 3–5 are called done; continue building them meanwhile.

### Task 3: Playback and reciter sheets

**Files:**
- Create: `mobile/src/features/reader/swift/PlaybackSheetSwift.tsx`, `ReciterSheetSwift.tsx`, `mobile/src/features/reader/usePlaybackSheet.ts`
- Modify: `mobile/src/features/reader/PlaybackSheet.tsx` (its state and handlers move into `usePlaybackSheet()`; the RN sheet renders from the hook, behaviour unchanged), `mobile/app/reader/playback.tsx`, `mobile/app/reader/reciter.tsx` (switch on `swiftUIScreens()`)
- Test: `mobile/src/features/reader/__tests__/sheetsswift.test.tsx`; `playbacksheet.test.tsx` and `polish.test.tsx` stay green unchanged

**Interfaces:**
- Produces: `usePlaybackSheet(): { positionLine: string | null; reciterName: string; range: PlayRange; ranges: {value,label}[]; chooseRange(next); count: number; bounds: PlayBounds; setFrom(n); setTo(n); canSetRate: boolean; prefs: PlaybackPrefs; choosePrefs(partial); primaryLabel: string; primaryDisabled: boolean; press(): void }` — exactly what `PlaybackSheet.tsx` computes today.
- `PlaybackSheetSwift`: `SwiftSheet` with, in order, the position `Text`, a reciter `SwiftCard` row (`label` "Reciter, {name}", pushes `/reader/reciter`), `SwiftChips` "Play", the two steppers when the range is custom (each an `HStack` of `SwiftIconButton` minus/plus around the number, labels "Decrease from ayah" etc.), the `Slider` adapter + `SwiftChips` "Speed" when `canSetRate`, `SwiftChips` "Repeat each ayah" and "Repeat the range", then `SwiftButton` with `primaryLabel`.
- `ReciterSheetSwift`: `SwiftSheet` with one tappable row per reciter (name, style, a checkmark `Image` on the chosen one, `isSelected` trait); choosing another stops playback and saves, as the RN sheet does.

- [ ] **Step 1: Write the failing tests.** The hook: the cases `playbacksheet.test.tsx` already covers pass through the RN sheet unchanged (run it). Swift sheet: the position line for a playing `7:4`; "This page" while paused re-scopes to the page; Custom range steppers clamp and Play starts `{first,last}`; the speed chip and slider stay in step; speed controls absent when `canSetRate` is false; the primary button reads Pause while playing and pauses. Reciter sheet: the saved reciter is marked; choosing another calls `stop` and saves it; loading and error states show `SwiftLoading`/`SwiftError`.
- [ ] **Step 2: Run to see them fail.** Run: `npx jest src/features/reader/__tests__/sheetsswift.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** (hook extraction first, with the existing RN tests as its safety net).
- [ ] **Step 4: Run to see them pass,** then `npx jest src/features/reader --runInBand`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): playback and reciter sheets in SwiftUI"`

### Task 4: Surah info and map sheets

**Files:**
- Create: `mobile/src/features/reader/swift/SurahInfoSheetSwift.tsx`, `MapSheetSwift.tsx`
- Modify: `mobile/app/reader/info.tsx`, `mobile/app/reader/map.tsx` (switch), `mobile/src/features/reader/JuzList.tsx` (export `juzStart(juz)`)
- Test: add to `sheetsswift.test.tsx`

**Interfaces:**
- `SurahInfoSheetSwift({ chapterId })`: Latin name (display 20), translated name, Arabic name (Kufi 28, centred), "{n} verses", "Makkah"/"Madinah"; an empty sheet when the chapter is unknown.
- `MapSheetSwift`: `SwiftSheet` with a segmented `Picker` (Surah/Juz) and a `LazyVStack.ForEach` of rows; a surah row's label is `"{id}. {nameSimple}, {translatedName}, {versesCount} ayahs"` with `isSelected` for the open surah; a juz row "Juz {n}" with "Starts at c:v". A row calls `haptics.select()`, `router.back()`, then `router.replace(path)`.

- [ ] **Step 1: Write the failing tests.** Info: the five texts for chapter 7; nothing for an unknown id. Map: 114 surah rows, the open one selected; switching to Juz shows 30; a surah row replaces with `/reader/2`; a juz row with `/reader/{c}?verse={v}`.
- [ ] **Step 2: Run to see them fail.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run to see them pass,** then `npx jest src/features/reader --runInBand`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): surah info and map sheets in SwiftUI"`

### Task 5: Docs, device checklist and the full gate

- [ ] **Step 1:** README "Reader in SwiftUI" section; the Reader spec gains the rulings above; the Sand spec §4.6 scope line notes the Reader chrome and sheets.
- [ ] **Step 2: Full gate.** `npx jest --runInBand && npx tsc --noEmit && npx eslint src __tests__ app && npx expo export --platform ios`. Expected: all green.
- [ ] **Step 3: Commit.** `git commit -m "docs: Reader SwiftUI notes"`
- [ ] **Step 4: Device checklist for the handover:** taps on words still work right beside the header, pill and toolbar; the list scrolls under the glass; Play/Pause in the pill; the chip opens playback; map switches surah; More menu; each sheet scrolls and dismisses by drag; dark mode; Reduce glass; iPad widths.
