# Freeroam, Quran Majeed Style: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Freeroam's pyramid layout with a continuous, whole-Quran scroll of printed Mushaf pages that pinch-zooms by reflowing, snaps to the fixed 15-line page at minimum zoom, and carries Quran Majeed's header strip and six-button bar.

**Architecture:** `FreeroamReader` becomes a `FlashList` of the 604 printed pages (the same page-by-number fetch `MushafPageSlot` uses). Each page renders in one of two modes chosen by zoom: *fixed* (the existing `MushafLine` renderer, identical to the Mushaf pager) at minimum zoom, or *reflow* (a greedy line-breaker over the same tokens at a larger font) above it. Zoom, line-breaking and auto-scroll pacing are pure modules with unit tests; components stay thin.

**Tech Stack:** Expo SDK 58, React Native 0.88, `@shopify/flash-list` v2, `react-native-gesture-handler` 3.3, `react-native-reanimated` 4.7, zustand, Jest (`jest-expo`).

**Spec:** the design settled in conversation on 2026-11-23 (grilling Q1–Q19). Visual spec: `/home/erowmajor/Downloads/samplevid/Video.mov` (contact sheets in the session scratchpad). Glossary terms (Reading Layout, Mushaf layout, Freeroam) are in `CONTEXT.md`.

## Global Constraints

- Work only in `mobile/` on branch `feat/freeroam-majeed` (worktree `Quranstudy-wt-freeroam`). The Flutter app, server and Supabase are untouched.
- Quran text comes byte-for-byte from Quran Foundation: never alter, re-spell or re-order tokens; reflow only re-breaks lines. `src/features/reader/__tests__/textIntegrity.test.ts` must keep passing.
- Cache rule unchanged (≤ 7 days); no analytics added.
- Mushaf pager, word-by-word layout and `ReaderToolbar` stay as they are. The test "keeps the Mushaf pager scrollable, with no page zoom" (`reader.test.tsx:1126`) must keep passing unchanged.
- Shared Glow colour and highlight settings stay (other layouts use them).
- Runs in Expo Go: no new native modules, no dev build.
- Use Jariya's own fonts and assets. Nothing is copied from Quran Majeed.
- Commands run from `mobile/`: `npx jest <path>`, `npm run typecheck`, `npm run lint`.

## Decisions that refine the conversation

These came from reading the code and need the user's eye (also raised in the handoff message):

1. **Auto Scroll is new work.** `useAutoScroll.ts` only follows recitation; it has no pace and no countdown. Task 7 adds a separate timed hook.
2. **Colours come from `MushafStyle`** (`getMushafStyle(useReaderSettings(s => s.mushafStyle))`), not `readerStyle`. `MushafLine`, the banner and the ayah medallion already consume it, and it already has a cream-and-green scheme (`green`) and a dark one (`night`). Task 9 tunes those two toward Majeed. No new style ids, so the settings picker and saved settings are unaffected.
3. **Bookmark, Play and Share are chapter-scoped** today. In a whole-Quran scroll, "the chapter" is the surah at the top of the screen.

## Review Focus

1. A page that ends one surah and opens the next: each surah's banner renders exactly once, in order, in fixed and reflow modes.
2. Pinch while pages are still loading, or released mid-scroll: no jump, no blank page, scroll anchor stays on the same ayah.
3. Short printed lines (page 1, 2, surah openers) in reflow mode: no stretched lines; they do not get justified.
4. Reduce Motion on: the blur preview is skipped and zoom commits directly.
5. Android and Expo Go: jest cannot see these, so the device checklist at the end of the plan is the sign-off.

---

## File Structure

New, under `mobile/src/features/reader/freeroam/`:

| File | Responsibility |
|---|---|
| `zoom.ts` | Zoom constants block and pure helpers (clamp, snap, font size) |
| `reflow.ts` | Pure greedy line-breaker over `MushafToken[]` |
| `PageDivider.tsx` | Page-number medallion between pages |
| `FreeroamPage.tsx` | Fetches one printed page; renders fixed or reflow lines plus banners |
| `FreeroamHeader.tsx` | Green strip with Juz, page, Surah pills |
| `useFreeroamPosition.ts` | Visible page, Juz and Surah from scroll |
| `usePinchReflow.ts` | Pinch/double-tap gesture, blur preview, commit, "15-lines" label state |
| `useTimedAutoScroll.ts` | Pace-based scrolling and remaining-time estimate |
| `FreeroamBar.tsx` | Six-button bottom bar and countdown pill |
| `TranslationSheet.tsx` | Translation of the last-tapped ayah |

Modified: `FreeroamReader.tsx` (rewritten, pyramid deleted), `ReaderScreen.tsx` (branch order, toolbar), `mushafStyles.ts` (tuning), `copy.ts` (strings), `__tests__/reader.test.tsx` (Freeroam test), `CONTEXT.md` (already done).

Tests: `freeroam/__tests__/` beside each module.

---

### Task 1: Zoom constants and helpers

**Files:**
- Create: `mobile/src/features/reader/freeroam/zoom.ts`
- Test: `mobile/src/features/reader/freeroam/__tests__/zoom.test.ts`

**Interfaces:**
- Produces: `ZOOM` constants object, `clampZoom(z: number): number`, `snapZoom(z: number): number`, `isFixedPage(z: number): boolean`, `reflowFontSize(zoom: number, baseFont: number): number`.

- [ ] **Step 1: Write the failing tests** `clamps to [ZOOM.min, ZOOM.max]`, `snaps within ZOOM.snapBand of 1 to exactly 1`, `isFixedPage(ZOOM.min) is true and isFixedPage(1.2) is false`, `reflowFontSize(1, 24) === 24 and grows linearly with zoom`.
- [ ] **Step 2: Run** `npx jest src/features/reader/freeroam/__tests__/zoom.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** `zoom.ts`. One constants block, every value tunable: `min: 1`, `max: 2.6`, `doubleTap: 1.55`, `fixedPageBelow: 1.08` (below this the fixed 15-line page shows), `snapBand: 0.06`, `labelMs: 900`. Estimated from the video; the user tunes after device checks. Note `min: 1` is the fixed page, replacing the old 0.75 minimum.
- [ ] **Step 4: Run tests.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(freeroam): zoom constants and helpers`.

### Task 2: Reflow line-breaker

**Files:**
- Create: `mobile/src/features/reader/freeroam/reflow.ts`
- Test: `mobile/src/features/reader/freeroam/__tests__/reflow.test.ts`

**Interfaces:**
- Consumes: `MushafToken` from `../MushafLines`; `mushafWidth(family: string, text: string): number`, `MUSHAF_MEASURE_SIZE`, `MUSHAF_WORD_GAP_RATIO` from `../mushafWidths` / `../mushafLayout`.
- Produces: `reflowTokens(tokens: readonly MushafToken[], opts: { family: string; fontSize: number; columnWidth: number; widthOf?: (t: MushafToken) => number }): MushafToken[][]`.

- [ ] **Step 1: Write failing tests** using a fake `widthOf` (each token 100 units): (a) concatenating the output lines returns the input tokens, same objects, same order (text integrity); (b) no line exceeds `columnWidth` unless a single token is wider; (c) a smaller `columnWidth` yields more lines; (d) a verse marker token may start a line (matches the video); (e) empty input returns `[]`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** a greedy breaker: line width = sum of token widths × `fontSize / MUSHAF_MEASURE_SIZE` plus `(n−1) × fontSize × MUSHAF_WORD_GAP_RATIO`; default `widthOf` calls `mushafWidth(family, drawn text)`. Never split or mutate a token.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(freeroam): reflow line-breaker`.

### Task 3: Page view and divider

**Files:**
- Create: `freeroam/PageDivider.tsx`, `freeroam/FreeroamPage.tsx`
- Test: `freeroam/__tests__/FreeroamPage.test.tsx`

**Interfaces:**
- Consumes: `useVersesByPage(pageNumber, translationId, edition)` (`api/queries.ts:145`), `groupMushafPages`, `lineStartsSurah` (`mushafPages.ts`), `MushafLine`, `MushafPageLayoutProvider` (`MushafLines.tsx`), `SurahBanner`, `reflowTokens` (Task 2), `isFixedPage` (Task 1).
- Produces: `<FreeroamPage pageNumber zoom width script tajweed readerStyle highlightStyle playingVerseKey startingVerseKey onVersePress />` with testIDs `freeroam-page-{n}`, `freeroam-divider-{n}`; `<PageDivider pageNumber />`.

- [ ] **Step 1: Write failing tests** with `useVersesByPage` mocked via the existing `pagesFrom(...)` helper pattern in `reader.test.tsx`: (a) at `zoom = ZOOM.min` the page renders 15 `MushafLine`s (same testIDs the pager uses); (b) at `zoom = 1.6` it renders a different line count and the same token texts in the same order; (c) a divider with the page number renders after each page; (d) a page whose lines include a `lineStartsSurah` line renders one `SurahBanner` per surah start.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** both components. Fixed mode wraps lines in `MushafPageLayoutProvider` exactly as `MushafPageView` does (`MushafPager.tsx:446` onward is the reference). Reflow mode renders each reflowed line RTL with `justify` except the page's last line and printed-centred lines (`isMushafLineCentered`). Colours from `getMushafStyle`.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(freeroam): page view with fixed and reflow modes`.

### Task 4: Header strip and position tracking

**Files:**
- Create: `freeroam/FreeroamHeader.tsx`, `freeroam/useFreeroamPosition.ts`
- Test: `freeroam/__tests__/position.test.tsx`

**Interfaces:**
- Consumes: page data from `useVersesByPage`; `useChapters()`.
- Produces: `useFreeroamPosition(): { onViewableChange(pages: number[]): void; page: number; juz: number; chapter: number }`; `<FreeroamHeader page juz chapterName onBack onOpenJuz onOpenPage onOpenSurah />`.

- [ ] **Step 1: Write failing tests**: viewable pages `[420]` yields page 420, Juz 21, chapter 33 from fixture verses; two surahs on one page report the one at the top of the screen; header shows three pills with those labels.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Pills open the existing jump sheet (`MapSheet`, `pagejump` helpers) where one exists; otherwise render as static labels (no new navigation).
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(freeroam): header strip and position tracking`.

### Task 5: Pinch reflow gesture

**Files:**
- Create: `freeroam/usePinchReflow.ts`
- Test: `freeroam/__tests__/pinch.test.ts`

**Interfaces:**
- Consumes: `clampZoom`, `snapZoom`, `isFixedPage`, `ZOOM` (Task 1); `Gesture.Pinch`, `Gesture.Tap` (gesture-handler); `useA11y().reduceMotion`.
- Produces: `usePinchReflow(): { zoom: number; gesture: ComposedGesture; previewStyle: AnimatedStyle; showFixedLabel: boolean; reset(): void }`.

- [ ] **Step 1: Write failing tests** on the pure reducer behind the hook: (a) commit at 1.03 snaps to 1 and sets `showFixedLabel`; (b) double-tap at 1 goes to `ZOOM.doubleTap`, at any zoom above `fixedPageBelow` returns to 1; (c) with `reduceMotion` there is no preview scale.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** During the pinch, scale and blur the visible content with a reanimated shared value (cheap, GPU); on end, `runOnJS` the committed zoom so React re-renders pages crisply. Reuse the logic of the old `FreeroamReader.tsx` `commitZoom`/`toggleDoubleTapZoom` (lines 110-139) before deleting it in Task 6.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(freeroam): pinch reflow gesture`.

### Task 6: Assemble FreeroamReader and wire ReaderScreen

**Files:**
- Modify: `freeroam/../FreeroamReader.tsx` (rewrite; delete `PYRAMID_TIER_WIDTHS`, `STANZA_SIZE`, finials, the old zoom code), `ReaderScreen.tsx:599-660` and `:425`, `copy.ts`
- Test: update `__tests__/reader.test.tsx` Freeroam test (around line 1143)

**Interfaces:**
- Consumes: Tasks 3, 4, 5.
- Produces: `<FreeroamReader chapter initialVerse script tajweed readerStyle highlightStyle playingVerseKey startingVerseKey top bottom onVersePress onChapterChange />` replacing the old verse-list props. `testID="freeroam-list"` stays.

- [ ] **Step 1: Rewrite the Freeroam test** to assert: `freeroam-list` renders, `freeroam-page-2` renders without `verses.data` being loaded (it is page-driven now), no `freeroam-pyramid-canvas`, no `mushaf-pager`, the header shows the surah, and "Switch to Study view" still switches layout. Add: opens at the page of `initialVerse`.
- [ ] **Step 2: Run** `npx jest src/features/reader/__tests__/reader.test.tsx -t Freeroam`. Expected: FAIL.
- [ ] **Step 3: Implement.** `FlashList` over `PAGE_NUMBERS`; `initialScrollIndex` from the page of the opened ayah (`pageIndexForVerse`-style lookup used by `MushafPager`); `onViewableItemsChanged` feeds `useFreeroamPosition`; `prefetchAdjacentPages` as the pager does. In `ReaderScreen.tsx`, move the `layout === 'freeroam'` branch above the `verses.isLoading || !verses.data` gate so it does not wait on a surah fetch, and do not render `ReaderToolbar` in Freeroam (the bar from Task 8 replaces it).
- [ ] **Step 4: Run the Freeroam test and the Mushaf pager test.** Expected: both PASS.
- [ ] **Step 5: Commit** `feat(freeroam): continuous whole-Quran page scroll`.

### Task 7: Timed Auto Scroll

**Files:**
- Create: `freeroam/useTimedAutoScroll.ts`
- Test: `freeroam/__tests__/timedAutoScroll.test.ts`

**Interfaces:**
- Produces: `paceToPxPerSec(minutesPerJuz: number, pxPerJuz: number): number`, `remainingLabel(remainingMs: number): string` (`"4m 20s"`), `useTimedAutoScroll(listRef, opts): { running: boolean; start(): void; stop(): void; minutesPerJuz: number; faster(): void; slower(): void; remainingMs: number }`.

- [ ] **Step 1: Write failing tests** for `paceToPxPerSec` (30 min/juz over a known height), `remainingLabel(260000) === '4m 20s'`, `faster` lowers minutes by 5 down to a floor, user drag stops scrolling for `FOLLOW_PAUSE_MS` (import from `../useAutoScroll`).
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** with `requestAnimationFrame`-driven `scrollToOffset`; default 30 min/juz as in Majeed's screenshot. Respect Reduce Motion by stepping instead of gliding.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(freeroam): timed auto scroll`.

### Task 8: Six-button bar, Translation sheet, Share

**Files:**
- Create: `freeroam/FreeroamBar.tsx`, `freeroam/TranslationSheet.tsx`
- Modify: `copy.ts`
- Test: `freeroam/__tests__/FreeroamBar.test.tsx`

**Interfaces:**
- Consumes: `usePlayAction(chapter, visibleVerse)`, `useBookmark(chapter, visibleVerse, page)`, `useTimedAutoScroll` (Task 7), `readerMenuItems` + `showReaderMenu` (`readerMenu.ts`), `shareAyahCard` (`AyahShareCard.tsx:125`), `useVerses` / `useVersesByPage` for the translation text.
- Produces: `<FreeroamBar ... />` with six buttons labelled Play, Bookmarks, Auto Scroll, Share, Translation, More, and the countdown pill.

- [ ] **Step 1: Write failing tests**: six labelled buttons; Play calls `usePlayAction().play`; Bookmarks calls the bookmark function; Auto Scroll toggles and shows the pill `¾ Juz: 4m 20s remaining` style text; Share calls `shareAyahCard` with the first visible ayah; Translation opens the sheet with the last-tapped ayah's translation (and says "Tap an ayah first" when none); More shows `readerMenuItems`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Visual per the video: round icon buttons with captions on the strip colour from `MushafStyle`. The sheet follows the `MapSheet.tsx` pattern.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `feat(freeroam): six-button bar, translation sheet, share`.

### Task 9: Theme tuning

**Files:**
- Modify: `mobile/src/features/reader/mushafStyles.ts` (the `green` and `night` entries), `freeroam/FreeroamHeader.tsx`
- Test: existing `mushafChromeFit.test.ts` and contrast checks in `src/theme/__tests__`

- [ ] **Step 1:** Compare the `green` and `night` styles against the screenshots (cream page, green strip; charcoal page, dark-green strip) and adjust colours only. Do not change token or layout code.
- [ ] **Step 2: Run** `npx jest src/features/reader src/theme`. Expected: PASS, including contrast tests.
- [ ] **Step 3: Commit** `style(freeroam): tune green and night mushaf styles toward Majeed`.

### Task 10: Cleanup and full verification

- [ ] **Step 1:** Delete any now-unused pyramid code, `readerLayoutFreeroam` copy stays. Grep: `git grep -n "PYRAMID\|freeroam-tier\|freeroam-pyramid"` returns nothing.
- [ ] **Step 2: Run** `npm run typecheck && npm run lint && npx jest`. Expected: all pass, including `textIntegrity.test.ts` and the Mushaf pager test.
- [ ] **Step 3: Commit** `chore(freeroam): remove pyramid layout`.

## Device checklist (your sign-off, Expo Go)

Pinch in and out (blur, then crisp reflow; "15-lines" label at minimum); double-tap; scroll across a surah boundary (header pills and banner); Auto Scroll start, pace, drag-to-pause; Play follows the highlight; Translation, Share, Bookmark; light and dark mushaf styles; Reduce Motion on. Send screenshots of anything off and the constants in `zoom.ts` get tuned from them.

## Self-review notes

- Spec coverage: whole-Quran scroll (T6), dividers and banners (T3), pinch reflow and snap (T1, T5), header (T4), six-button bar with all behaviours (T7, T8), theme (T9), pyramid deletion (T6, T10), Mushaf pager untouched (Global Constraints, T6 step 4), tests rewritten (T6), glossary (done).- Review Focus coverage: item 1 is Task 3 test (d); item 2 and 4 are Task 5; item 3 is Task 3 (centred lines); item 5 is the device checklist.
