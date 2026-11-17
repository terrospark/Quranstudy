# Reading Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the typeset page-flow reader the only Mushaf layout, opening at a requested verse, and remove the Madinah scan pager.

**Architecture:** `layout === 'mushaf'` already renders typeset lines through `MushafLines.tsx`. The scan pager branch in `ReaderScreen.tsx` and everything that exists only for it is deleted; the verse-start behaviour is pinned with a test.

**Tech Stack:** Expo/React Native, zustand, jest, tsc, eslint (all in `mobile/`); Fastify in `server/`.

**Spec:** docs/superpowers/specs/2026-11-17-reading-mode-design.md

## Global Constraints

- Verify with `cd mobile && npx jest && npm run typecheck && npx eslint <changed files>`; server: `cd server && npm test`.
- No new dependencies. Persisted reader settings must still load old saved values (an old `edition` key is ignored, not an error).
- Keep the server's `line_number` on page words (the typeset layout needs it).
- Commit with the `terrospark` identity used in earlier commits.

## Review Focus

- Saved settings containing `edition: 'madinah-print'` or `layout: 'mushaf'` load without error and open the typeset reader.
- `/reader/2?verse=12` in mushaf layout opens at verse 12, not verse 1.
- `?verse=` past the last verse of the chapter opens at the top, no crash.
- Routes `/reader/mushaf` and `/reader/page-jump` no longer exist and nothing links to them.
- The server starts and serves `/v1` routes with no `/mushaf` routes or data folder present.

### Task 1: Remove the scan pager

**Files:**
- Delete: `mobile/src/features/reader/MadinahPager.tsx`, `ChooseMushafScreen.tsx`, `PageJumpSheet.tsx`, `pageIndex.ts`, `__tests__/MadinahPager.test.tsx`, `__tests__/pageIndex.test.ts`, `mobile/app/reader/mushaf.tsx`, `mobile/app/reader/page-jump.tsx`, `scripts/import-mushaf.py`, `server/src/mushaf/`, `server/test/mushaf/`
- Modify: `ReaderScreen.tsx` (drop the `madinah-print` branches, `MadinahPager` import, page-jump/last-page selectors), `ReaderSettingsSheet.tsx` (drop the "Choose Mushaf" row), `readerSettings.ts` (drop `edition`, `ReaderEdition`, `setEdition`; `mergeReaderSettings` ignores unknown keys), `src/state/readerPosition.ts` (drop `lastPageNumber`, `setLastPage`, `pageJumpRequest`, `clearPageJumpRequest`), `mobile/app/_layout.tsx` (drop the two Stack.Screen entries), `server/src/app.ts` (drop mushaf registration), `.gitignore` (drop `server/data/mushaf/`).
- Test: `mobile/src/features/reader/__tests__/readerSettings.test.ts`, `reader.test.tsx`

**Interfaces:**
- Produces: `useReaderSettings` without `edition`; `ReaderScreen` renders only list-based bodies.

- [x] **Step 1: Write regression test** in `readerSettings.test.ts`: `mergeReaderSettings({ layout: 'mushaf', edition: 'madinah-print' }, current)` returns `layout: 'mushaf'` and has no `edition` property.
- [x] **Step 2: Run** `npx jest src/features/reader/__tests__/readerSettings.test.ts`; it passes after the migration change.
- [x] **Step 3: Delete and edit** the files above; remove tests of deleted code.
- [x] **Step 4: Run** the full verification from Global Constraints. At Task 1: Jest (1,408 passed), typecheck, and server tests (156 passed; 96 skipped) pass; ESLint reports existing React Hooks violations in `ReaderScreen.tsx`. The exact grep reports only the deliberate legacy-edition migration fixture at `mobile/src/features/reader/__tests__/readerSettings.test.ts:57`; there are no runtime references.
- [x] **Step 5: Commit** `refactor: remove the Madinah scan pager` (`bc81e18`).

### Task 2: Pin opening at a verse in reading mode

**Files:**
- Test: `mobile/src/features/reader/__tests__/reader.test.tsx`
- Modify (only if the test fails): `mobile/src/features/reader/ReaderScreen.tsx:231-238`

**Interfaces:**
- Consumes: `ReaderScreen({ chapter, initialVerse })`, `groupMushafLines`, `itemIndexByVerse`.

- [x] **Step 1: Write regression tests** (layout `'mushaf'`, chapter 2 fixture): `initialVerse=12` makes the list's `initialScrollIndex` the index of the line holding `2:12`; `initialVerse=9999` gives no `initialScrollIndex` and renders.
- [x] **Step 2: Run** them; both pass with the existing implementation (67 tests pass in `reader.test.tsx`).
- [x] **Step 3: Production change not needed:** existing `itemIndexByVerse` correctly resolves known verses to their line and leaves invalid targets at the top.
- [x] **Step 4: Run** full verification; Jest (1,410 passed), typecheck, focused ESLint, and server tests (156 passed; 96 skipped) pass.
- [x] **Step 5: Commit** `test(mobile): reading mode opens at the requested verse`.

### Task 3: Close observed gaps against Quran.com Reading mode

**Reference studied before implementation:** https://quran.com/al-baqarah?readingMode=arabic&startingVerse=12 and the raw sources listed in `docs/mushaf-layout.md`, plus Quran.com `ReadingView/Page.tsx`, `ReadingView/Line.tsx`, `ReadingView/PageFooter.tsx`, `Verse/VerseText.tsx`, `Verse/pageUtils.ts`, `ReadingView/hooks/useScrollToVirtualizedVerse.ts`, `ReadingView/hooks/scrollToVerseTarget.ts`, `ReadingView/WordPopover/index.tsx`, and `ReadingView/WordMobileModal/index.tsx`.

**Observed gaps (not assumptions):**

- **Centered lines:** local `MushafLines.tsx` centers every line at or below 72% of the width and forces the final verse line centered (`SHORT_LINE_RATIO`, `finalLine.centered`). Quran.com `Verse/pageUtils.ts` centers pages 1–2 and only its explicit short-line exceptions: 255:2, 528:9, 534:6, 545:6, 586:1, 593:2, 594:5, 600:10, 602:5/15, 603:10/15, 604:4/9/14/15. Other lines are `space-between`.
- **Surah header:** Quran.com `ReadingView/Page.tsx` inserts `ChapterHeader` only when the page's first verse is verse 1; it includes chapter title and Bismillah. Local `ReaderScreen.tsx` put its custom `SurahHeader` (Jariya's seal ornament and Bismillah) in `ListHeaderComponent` for every Mushaf route, rather than at the chapter's first page.
- **Page footer:** Quran.com `PageFooter.tsx` puts that page's number centered at its bottom and the page container draws a bottom hairline. Local grouping inserted `MushafPageSeparator` before the next page and labeled it with the *next* page number, between two rules.
- **Word interaction:** Quran.com `VerseText.tsx` wraps words in interactive `QuranWord`; mobile uses a word-actions bottom modal (`WordMobileModal`) and desktop a popover (`WordPopover`) while selecting/highlighting the verse. Local Mushaf tap opens the existing word sheet but also starts word audio immediately; its long press opens the ayah sheet. Keep the existing app sheet navigation, but remove the surprising auto-play from a reading-mode word tap.
- **Starting verse:** Quran.com waits for the page lookup/list, scrolls to the target page/verse position, then highlights that verse for 5 seconds (`STARTING_VERSE_HIGHLIGHT_DURATION_MS = 5000`). Local list already starts at the exact target line (Task 2), but has no transient starting-verse highlight. Keep the more precise line-at-top anchor and add the observed temporary highlight.
- **Juz/hizb:** Quran.com `Line.tsx` exposes page/chapter/hizb as line metadata (`data-page`, `data-chapter-id`, `data-hizb`); `PageFooter.tsx` visibly renders only the page number, not juz/hizb labels. Local verse data has `juzNumber`, but the word payload/type has no `hizbNumber`; do not invent visible labels or change the server schema for this UI task.
- **Already matching / constrained:** grouping uses page + line, ordinary lines use `space-between`, page/line exceptions are centered, and end-marker words are retained or synthesized. Quran.com uses page-specific QCF fonts; these are explicitly out of scope and must not be added.

**Files:** modify `mobile/src/features/reader/MushafLines.tsx`, `ReaderScreen.tsx`, and focused tests; no dependencies or server schema changes.

- [x] **Gap group 1 — Centering:** tests cover ordinary/final lines staying justified and the documented page exceptions centered; removed generic short-line/final-line centering. Focused Jest (6/6) and ESLint pass.
- [x] **Gap group 2 — Surah header:** Mushaf now omits the global list header and renders the title/Bismillah frame before the verse-1 line only; the Mushaf variant omits the Jariya seal. Reader tests (74/74) and focused ESLint pass.
- [x] **Gap group 3 — Page footer:** page items are now footers after that page's final line, including the final loaded page, labeled with their own page number above a bottom rule. Ordering/labels tested; focused Jest (76/76) and ESLint pass.
- [x] **Gap group 4 — Word tap:** test confirms a Mushaf word tap opens the existing word sheet without starting playback; removed auto-play from Mushaf taps only (word-by-word playback remains). Reader test (71/71) and focused ESLint pass.
- [x] **Gap group 5 — Starting verse highlight:** valid initial verse is highlighted for 5 seconds; invalid/absent targets are not. Reader tests verify only the target verse is highlighted; focused Jest (75/75), typecheck, and changed-file ESLint (same 12 errors + 1 warning already present in `ReaderScreen.tsx`) run.
- [x] Run focused reader tests, full mobile Jest (1,418 passed)/typecheck, changed-file ESLint, and server `npm test` (156 passed; 96 skipped); commit each gap group separately. ESLint has the same 12 React Hooks errors + 1 warning in `ReaderScreen.tsx` as the pre-Task3 baseline; all other changed files pass.

### Task 4: Device check (user)

- [ ] Reload Expo Go; Settings → Reader → Mushaf; open Al-Baqarah at verse 12 via `/reader/2?verse=12`; confirm pages scroll smoothly, lines are justified, verse 12 is at the top, and the phone does not freeze.
- Device verification requires an Expo Go session on the user's phone and remains unverified in this shell.
