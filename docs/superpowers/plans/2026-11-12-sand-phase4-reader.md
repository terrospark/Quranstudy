# Sand Phase 4: Reader and the Playback Sheet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the Reader chrome and the playback sheet to spec §6.2, and make word cells immune to the iPhone text-overlap bug.

**Architecture:** The verse text stays React Native (§4.6: Quran text stays in Amiri inside RN). The chrome around it changes: a top audio pill, a surah-header ornament, a bottom toolbar, a map sheet and a new playback sheet. The player gains custom and page ranges, and the speed range widens to 0.5 to 2. Every new native control gets an adapter with a jest-safe fallback (§4.5).

**Tech Stack:** Expo SDK 58, expo-router 58 (formSheet routes), React Native 0.88, Reanimated 4, FlashList 2.3.2, zustand, `@expo/ui/swift-ui` (Slider), jest + RNTL v14.

**Spec:** `docs/superpowers/specs/2026-11-11-sand-redesign-design.md` §6.2, §4.4, §4.5, §11 phase 4.

## Global Constraints

- Colours only from `useJariya()` tokens; type from `src/theme/type.ts` families; Sand cards 24 pt corners.
- Glass only through `useGlassOn()`; never with Reduce Transparency, Reduce Motion or the Reduce glass setting (§4.5).
- No shimmer or looping animation (§4.4); only the word and band background fade and the repeat ring move; Quran text never animates.
- An adapter lives in `src/ui/native/`, has the same props on every platform, keeps the fallback's role and label, and is tested on both paths (§4.5).
- In `mobile/` never run `prettier --write` on existing files.
- Copy lives in `src/copy.ts`; the Reader's existing labels ("Play", "Pause", "Bookmark", "Reader settings", "Close") keep their text so current tests and VoiceOver users are unaffected.
- Repeat settings (stage 2.5) stay, as a "Repeat" section under "Playback speed" (§6.2).
- Never stage `supabase/config.toml`. Commit trailer from the latest system reminder.
- Gate for every task: `npx jest <task tests>`; for the last task also full `npx jest`, `npx tsc --noEmit`, `npx eslint src __tests__`, and `npx expo export --platform ios`.

## Review Focus

1. A verse with 40 or more words at 160% text size and a two-line gloss: rows must not overlap on iOS (Task 1 pins explicit cell heights; the cause on device is unconfirmed).
2. Playing a custom range or "this page" while another surah plays: the range must belong to the open reader's chapter only, as the existing choice does (Task 2, Task 4).
3. A custom range whose start is after its end: the pickers must clamp, never produce an empty range (Task 4).
4. Speed saved as 0.75 under the old four-value type, then loaded after widening: it must still be valid (Task 2).
5. The top pill on a 320 pt-wide phone and at the largest Dynamic Type: no control may fall off-screen or drop below 44 pt (Task 6).

## Rulings recorded up front

- **Ranges beyond the open surah are not built.** The spec lists "Ayah N → Quran end", "Page N → Quran end" and "Surah → Quran end". The player plays one chapter's list at a time; a cross-surah queue is a separate subsystem. This plan builds this ayah, from this ayah, this page, the whole surah and a custom range inside the surah, and says so on screen by not listing the rest. Cost if wrong: three chips missing until a queue exists.
- **The pill's "time" is the elapsed and total time of the ayah now playing**, from the player's status. The engine reports per ayah, not per range. Cost if wrong: one hook swapped for a range total.
- **The custom range's two "pickers" are steppers** ("From ayah", "To ayah", minus and plus, clamped), not wheel pickers. A wheel in a formSheet fights the sheet's drag. Cost if wrong: one component swapped.
- **The three-dot menu is the system action sheet** (`ActionSheetIOS` on iOS, `Alert` elsewhere), not a custom popover. Cost if wrong: one component swapped.

---

### Task 1: Word cells with explicit geometry (the overlap fix)

**Files:**
- Create: `src/features/reader/geometry.ts`
- Modify: `src/features/reader/VerseTile.tsx` (`WordCell`, `styles`)
- Test: `src/features/reader/__tests__/geometry.test.ts`, `src/features/reader/__tests__/reader.test.tsx`

**Interfaces:**
- Produces: `wordGeometry(fontScale: number): { arabicFont: number; arabicLine: number; glossFont: number; glossLine: number; glossLines: 2; cellHeight: number; glossMaxWidth: number }`, a pure function. `arabicFont = 27 * fontScale`, `arabicLine = arabicFont * 2.1`, `glossFont = 12.5`, `glossLine = 16`, `glossMaxWidth = 110 * fontScale`, `cellHeight = arabicLine + glossLine * 2 + 8`.

- [ ] **Step 1: Write the failing tests.** In `geometry.test.ts`: `wordGeometry(1).cellHeight` equals `56.7 + 32 + 8`; `wordGeometry(1.6).arabicLine` equals `27 * 1.6 * 2.1`; the height grows monotonically over every step from `FONT_SCALE_MIN` to `FONT_SCALE_MAX`. In `reader.test.tsx`: the `word-<location>` view has `height` equal to `wordGeometry(fontScale).cellHeight` in its flattened style for scales 0.85, 1 and 1.6; the Arabic `Text` has `height` equal to `arabicLine`, `allowFontScaling` false and `numberOfLines` 1; the gloss `Text` has `numberOfLines` 2 and `maxFontSizeMultiplier` 1.
- [ ] **Step 2: Run them to see them fail.** Run: `npx jest src/features/reader/__tests__/geometry.test.ts src/features/reader/__tests__/reader.test.tsx`. Expected: FAIL, "Cannot find module './geometry'" and missing height assertions.
- [ ] **Step 3: Implement `geometry.ts` and use it in `WordCell`.** The cell, the Arabic text and the gloss get explicit `height`; the cell keeps `minWidth: 44`. Remove the `WORD_MAX_WIDTH` constant in favour of `glossMaxWidth`. The wrap row keeps `rowGap: 8`.
- [ ] **Step 4: Run them to see them pass.** Same command. Expected: PASS, and the existing reader tests still pass.
- [ ] **Step 5: Commit.** `git add src/features/reader && git commit -m "fix(mobile): word cells have explicit heights so iPhone text measurement cannot overlap rows"`

### Task 2: Player ranges (this page, custom) and a wider speed

**Files:**
- Modify: `src/state/playRange.ts`, `src/audio/player.ts`, `src/state/playback.ts`
- Test: `src/audio/__tests__/ranges.test.ts` (create), `src/state/__tests__/playback.test.ts`

**Interfaces:**
- Consumes: existing `rangeAround(kind, start, count)` in `player.ts`, `PlaybackPrefs`.
- Produces:
  - `export type PlayRange = 'ayah' | 'from' | 'surah' | 'page' | 'custom'` in `playRange.ts`.
  - `export interface PlayBounds { first: number; last: number }` (zero-based ayah indexes, inclusive).
  - `rangeBounds(kind: PlayRange, start: number, count: number, extra?: { pageRange?: PlayBounds; custom?: PlayBounds }): PlayBounds`, exported from `player.ts`; `'page'` uses `extra.pageRange`, `'custom'` uses `extra.custom`, both clamped to `[0, count - 1]` and swapped when reversed; a missing extra falls back to `'from'`.
  - `playChapter(chapter, list, fromKey?, opts?: { range?: PlayRange; bounds?: { pageRange?: PlayBounds; custom?: PlayBounds }; prefs?; meta? })` and `setRange(kind, bounds?)`.
  - `usePlayRange` also stores `custom: PlayBounds | null` with `setCustom(bounds)`; `enterChapter` drops it with the range.
  - `PlaybackPrefs['rate']` is `number` from 0.5 to 2 in steps of 0.25; `DEFAULT_PREFS.rate` stays 1; a persisted value outside 0.5 to 2 or off the step loads as 1.

- [ ] **Step 1: Write the failing tests.** `rangeBounds('page', 3, 20, { pageRange: { first: 5, last: 9 } })` returns `{ first: 5, last: 9 }`; `'custom'` with `{ first: 9, last: 4 }` returns `{ first: 4, last: 9 }`; `'custom'` with `{ first: -2, last: 99 }` on 20 ayahs returns `{ first: 0, last: 19 }`; `'page'` with no `pageRange` equals `'from'`. `playChapter(..., { range: 'custom', bounds: { custom: { first: 2, last: 4 } } })` sets the store's `range` to `{ first: 2, last: 4 }` and the cursor index to 2. The playback store migrates a saved rate of 0.75 unchanged, 1.75 unchanged, 3 to 1 and 0.6 to 1; `usePlayRange.enterChapter(5)` clears `custom`.
- [ ] **Step 2: Run to see them fail.** Run: `npx jest src/audio/__tests__/ranges.test.ts src/state/__tests__/playback.test.ts`. Expected: FAIL, `rangeBounds` not exported.
- [ ] **Step 3: Implement.** `rangeAround` becomes `rangeBounds` (the player calls it; `ayah`, `from`, `surah` behave exactly as before). Widen the rate type and add the sanitiser to the playback store's persisted-state merge.
- [ ] **Step 4: Run to see them pass, then the audio and state suites.** Run: `npx jest src/audio src/state`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): page and custom play ranges, speed 0.5 to 2"`

### Task 3: Slider adapter

**Files:**
- Create: `src/ui/native/Slider.tsx`
- Modify: `jest.setup.ts` (mock `Slider` from `@expo/ui/swift-ui` as a view with role `adjustable`, label and value, firing `onValueChange` on `fireEvent`)
- Test: `src/ui/native/__tests__/slider.test.tsx`

**Interfaces:**
- Produces: `Slider({ label, value, min, max, step, onChange, format }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; format: (v: number) => string })`. On iOS a SwiftUI `Slider` in a `Host` with `tint(accent)`; elsewhere a row with a minus and a plus `Pressable` (labels "Slower" and "Faster", 44 pt) and the formatted value. Both expose `accessibilityRole="adjustable"`, `accessibilityLabel={label}` and `accessibilityValue={{ text: format(value) }}`.

- [ ] **Step 1: Write the failing tests** for both paths (mock `Platform.OS`): the fallback's plus raises the value by `step` and stops at `max`, minus stops at `min`; the iOS path forwards `onValueChange` snapped to `step`; both paths expose the accessibility value text.
- [ ] **Step 2: Run to see them fail.** Run: `npx jest src/ui/native/__tests__/slider.test.tsx`. Expected: FAIL, module missing.
- [ ] **Step 3: Implement the adapter** following `SegmentedControl.tsx`'s structure; a haptic `select` on each step change.
- [ ] **Step 4: Run to see them pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): Slider adapter with a stepper fallback"`

### Task 4: Playback sheet (`/reader/playback`)

**Files:**
- Create: `src/features/reader/PlaybackSheet.tsx`, `src/features/reader/ReciterSheet.tsx`, `src/features/reader/pageRange.ts`, `app/reader/playback.tsx`, `app/reader/reciter.tsx`
- Modify: `src/features/reader/ReaderSettingsSheet.tsx` (keeps text size and Show translation only), `app/_layout.tsx` (register both formSheet routes with the existing detents style), `src/copy.ts`
- Test: `src/features/reader/__tests__/playbacksheet.test.tsx`, `src/features/reader/__tests__/pagerange.test.ts`, update `__tests__/app/reader.test.tsx`

**Interfaces:**
- Consumes: `usePlayer`, `usePlayRange`, `usePlayback`, `useReciters`, Task 2's `PlayRange`, `PlayBounds`, `playChapter`/`setRange` options; Task 3's `Slider`.
- Produces: `pageRangeOf(verses: Verse[], index: number): PlayBounds | null` (the indexes of the ayahs that share `pageNumber` with `verses[index]`; null when out of range). `PlaybackSheet()` default export.

Sheet content, top to bottom, each with its testable label:
1. "Currently on: Surah {name} verse {n} | Page {p}" (the playing ayah, else the first visible; page from `Verse.pageNumber`).
2. A reciter button with the current reciter's name that pushes `/reader/reciter` (the reciter radio list moves there unchanged, same roles and selection).
3. "Play" chips: "This ayah", "From ayah N to the end of the surah", "This page", "Whole surah", "Custom range". The selected chip uses `chipOn`.
4. Under "Custom range", two steppers "From ayah" and "To ayah" that clamp to `1..versesCount` and keep from ≤ to.
5. "Playback speed": the Slider (0.5 to 2, step 0.25, label "Playback speed", format `1.25×`) and chips 0.5×, 0.75×, 1×, 1.25×, 1.5×, 2× bound to the same value; shown only when `canSetRate`.
6. "Repeat": the two existing chip rows, unchanged.
7. A full-width primary button "Play" (or "Pause" while this chapter plays) that applies the chosen range through `chooseRange` and starts it.

- [ ] **Step 1: Write the failing tests.** `pageRangeOf` on verses with pages `[1,1,2,2,2,3]` at index 3 returns `{ first: 2, last: 4 }`, at 9 returns null. Sheet: the position line reads "Currently on: Surah Al-A'raf verse 26 | Page 154" for a playing `7:26`; choosing "This page" then pressing Play calls `playChapter` with `range: 'page'` and the page bounds; "Custom range" with From 9 and To 4 plays 4 to 9 (clamped, swapped); the To stepper's plus stops at `versesCount`; the speed slider and chip stay in step (chip 1.5× sets the slider value 1.5); the Slider and chips are absent when `canSetRate` is false; the reciter button shows the saved reciter and pushes `/reader/reciter`; the settings sheet no longer renders the range, repeat, speed or reciter controls.
- [ ] **Step 2: Run to see them fail.** Run: `npx jest src/features/reader/__tests__/pagerange.test.ts src/features/reader/__tests__/playbacksheet.test.tsx`. Expected: FAIL, modules missing.
- [ ] **Step 3: Implement** the files above; the existing `restart()` and `currentRange()` helpers move from `ReaderSettingsSheet` into `PlaybackSheet.tsx` and learn `page` and `custom`. Copy keys carry the exact strings above.
- [ ] **Step 4: Run to see them pass,** then `npx jest src/features/reader __tests__/app/reader.test.tsx`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): playback sheet with position, reciter, ranges, custom range, speed slider and repeat"`

### Task 5: Surah header ornament and info sheet

**Files:**
- Create: `src/features/reader/SurahHeader.tsx`, `src/features/reader/SurahInfoSheet.tsx`, `app/reader/info.tsx`
- Modify: `src/features/reader/ReaderScreen.tsx` (replace the plain bismillah header component with `SurahHeader`), `app/_layout.tsx`, `src/copy.ts`
- Test: `src/features/reader/__tests__/surahheader.test.tsx`

**Interfaces:**
- Consumes: `Chapter` (`nameArabic`, `nameSimple`, `translatedName`, `versesCount`, `revelationPlace`, `bismillahPre`), `useReaderSettings.fontScale`.
- Produces: `SurahHeader({ chapter: Chapter | undefined; chapterId: number; showBismillah: boolean; fontScale: number })`: an ornamental frame drawn with the app's own SVG (two thin gold `goldBadge`-toned rules with a centred eight-point seal on each end, never the reference's ornament), the Arabic surah name in `NotoKufiArabic-SemiBold` 26, an info button (label "Surah information", 44 pt) at the frame's trailing end, then the basmala under it when `showBismillah`. `SurahInfoSheet` shows the Arabic name, the Latin and translated names, the verse count and the revelation place.

- [ ] **Step 1: Write the failing tests.** The header shows the Arabic name and the info button; the basmala appears only when `showBismillah`; without chapter data (`undefined`) it shows `Surah {id}` and still the info button disabled; pressing the info button pushes `/reader/info?chapter=7`; the sheet shows "206 verses" and "Makkah" for chapter 7; the header's basmala line height is `arabicLine` from Task 1's geometry.
- [ ] **Step 2: Run to see them fail.** Run: `npx jest src/features/reader/__tests__/surahheader.test.tsx`. Expected: FAIL, modules missing.
- [ ] **Step 3: Implement.** The ornament is one `Svg` of fixed 24 pt height, not an image asset.
- [ ] **Step 4: Run to see them pass,** then the reader suites. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): surah header ornament with an info sheet"`

### Task 6: Top audio pill, header and the three-dot menu

**Files:**
- Create: `src/features/reader/AudioPill.tsx`, `src/features/reader/useAudioClock.ts`, `src/features/reader/readerMenu.ts`
- Modify: `src/audio/player.ts` (publish `positionMs` and `durationMs` of the ayah now playing into a separate store, at most every 500 ms), `src/features/reader/ReaderScreen.tsx` (header becomes back chevron, surah chip, map, menu, close; the pill sits under it; the session bar moves under the pill), `src/copy.ts`
- Test: `src/features/reader/__tests__/audiopill.test.tsx`, `src/audio/__tests__/clock.test.ts`

**Interfaces:**
- Produces:
  - `useAudioClock: zustand store { positionMs: number; durationMs: number }`, written only by the player's status handler, never selected by a list or tile.
  - `formatClock(ms: number): string` giving `m:ss`; non-finite or negative gives `0:00`.
  - `AudioPill({ chapter, visibleVerse })`: play/pause (labels "Play" and "Pause", 44 pt), a progress bar with a marker (a `ProgressLine` of the ayah's elapsed fraction), the clock "0:12 / 0:31", and the points counter (a star and `formatCompact(points)` from `useReadingStats`, hidden when points are null).
  - `readerMenuItems(opts): { title: string; run: () => void }[]` returning "Playback", "Reader settings" and "Show translation" or "Hide translation"; `showReaderMenu(items)` opens `ActionSheetIOS` on iOS and `Alert` elsewhere, with a "Cancel" item.
  - Header buttons (each 44 pt, labelled): "Back" (chevron, same `close()` behaviour), the chip with the playing or open surah's Latin name that opens `/reader/playback`, "Surah and juz map" (Task 7's route), "More" (the menu), "Close".

- [ ] **Step 1: Write the failing tests.** `formatClock(75_000)` is "1:15", `formatClock(NaN)` is "0:00"; the pill shows "0:12 / 0:31" when the clock store says 12 000 and 31 000; the pill's play button calls the same toggle the old pill did and keeps the "Play" disabled state without audio; points show "1.2k" for 1 234 and are hidden for null; the clock store updates are throttled (two status ticks 100 ms apart produce one update); "More" opens the action sheet with the three titles; the menu's "Playback" pushes `/reader/playback`; the header has exactly the five labelled buttons; at a 320 pt window width and `fontScale` 1.3 every header button keeps a 44 pt hit area (style width and height ≥ 44).
- [ ] **Step 2: Run to see them fail.** Run: `npx jest src/features/reader/__tests__/audiopill.test.tsx src/audio/__tests__/clock.test.ts`. Expected: FAIL, modules missing.
- [ ] **Step 3: Implement.** The pill uses `Glass` with `useGlassOn()`; no per-tick re-render of `ReaderScreen`; only `AudioPill` selects the clock store.
- [ ] **Step 4: Run to see them pass,** then `npx jest src/features/reader __tests__/app/reader.test.tsx __tests__/app/nowplaying.test.tsx`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): top audio pill with clock and points, a five-button header and the more menu"`

### Task 7: Map sheet (surah and juz navigator)

**Files:**
- Create: `src/features/reader/MapSheet.tsx`, `app/reader/map.tsx`
- Modify: `app/_layout.tsx`, `src/features/reader/SurahList.tsx` and `JuzList.tsx` only if they cannot take an `onOpen` override (otherwise untouched)
- Test: `src/features/reader/__tests__/mapsheet.test.tsx`

**Interfaces:**
- Consumes: `SurahList`, `JuzList`, `SegmentedControl` (options "Surah" and "Juz").
- Produces: `MapSheet()`: a segmented Surah or Juz control over the matching list; choosing a row dismisses the sheet and `router.replace`s the reader to `/reader/{chapter}` (with `?verse=` for a juz row) so the back stack does not grow.

- [ ] **Step 1: Write the failing tests.** The sheet shows 114 surah rows under "Surah" and 30 juz rows under "Juz"; pressing "Al-Baqarah" dismisses and replaces with `/reader/2`; pressing a juz row replaces with the juz's first chapter and verse; the open surah's row is marked selected.
- [ ] **Step 2: Run to see them fail.** Run: `npx jest src/features/reader/__tests__/mapsheet.test.tsx`. Expected: FAIL, module missing.
- [ ] **Step 3: Implement** by composing the existing lists; no new data fetching.
- [ ] **Step 4: Run to see them pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): surah and juz map sheet for the reader"`

### Task 8: Bottom toolbar replaces the pill

**Files:**
- Create: `src/features/reader/ReaderToolbar.tsx`
- Delete: `src/features/reader/PillBar.tsx` once its play, bookmark and error logic lives in `ReaderToolbar.tsx` and `AudioPill.tsx` (share the play handler through one hook, `src/features/reader/usePlayAction.ts`)
- Modify: `src/features/reader/ReaderScreen.tsx`, `src/copy.ts`
- Test: `src/features/reader/__tests__/readertoolbar.test.tsx`; update `reader.test.tsx`, `polish.test.tsx` where they find `PillBar`

**Interfaces:**
- Produces: `usePlayAction(chapter, visibleVerse): { play: () => void; mine: boolean; playing: boolean; loading: boolean; disabled: boolean; error: Error | null; retry: () => void }`; `ReaderToolbar({ chapter, visibleVerse })`: floating blurred bar, five 48 pt buttons in this order, labels: "Show translation" or "Hide translation" (the read toggle, unchanged behaviour), "Search" (navigates to the search tab), the centre "Play" or "Pause" (primary fill, 52 pt), "Bookmark" (unchanged behaviour), "Reader settings" (pushes `/reader/settings`). A failed audio fetch shows the existing `ErrorCard` above the bar with retry.

- [ ] **Step 1: Write the failing tests.** The five buttons exist in that order with those labels; centre Play starts the chapter with the sheet's range choice exactly as the old pill did (port the old pill's play and bookmark assertions); "Search" calls `router.navigate('/search')`; the audio error card and retry show when the recitation query fails; the pill and toolbar play buttons stay in step (pressing one flips the label of both).
- [ ] **Step 2: Run to see them fail.** Run: `npx jest src/features/reader/__tests__/readertoolbar.test.tsx`. Expected: FAIL, module missing.
- [ ] **Step 3: Implement,** then update the two older suites' selectors.
- [ ] **Step 4: Run to see them pass,** then `npx jest src/features/reader __tests__/app`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): reader bottom toolbar with search, replacing the pill"`

### Task 9: Docs, device checklist and the full gate

**Files:**
- Modify: `mobile/README.md` (Reader section: chrome, sheets, the ranges not built), `docs/superpowers/specs/2026-11-11-sand-redesign-design.md` (§6.2 gains the four rulings above; §11 phase 4 marked *Shipped, awaiting the device check*)
- Test: none new

- [ ] **Step 1: Update README and spec.**
- [ ] **Step 2: Run the full gate.** Run: `npx jest && npx tsc --noEmit && npx eslint src __tests__ && npx expo export --platform ios`. Expected: all green, export succeeds.
- [ ] **Step 3: Commit.** `git commit -m "docs: Reader phase notes and rulings"`
- [ ] **Step 4: Device checklist for the handover message** (the user runs it; none of it can be seen from here): Al-A'raf verse 26 at 100% and 160% text size has no overlapping rows; the pill's clock moves and the marker follows; the chip, map, menu and close buttons all fit on the iPhone and the iPad; the playback sheet's custom range plays the chosen ayahs; the speed slider moves audio speed live; the toolbar's search opens the search tab.
