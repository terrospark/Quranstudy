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
- [x] **Step 4: Run** the full verification from Global Constraints. Jest (1,408 passed), typecheck, and server tests (156 passed; 96 skipped) pass; ESLint reports existing React Hooks violations in `ReaderScreen.tsx`. `grep -rn "MadinahPager\|madinah-print\|pageJumpRequest" mobile/src mobile/app server/src` prints nothing.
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

### Task 3: Device check (user)

- [ ] Reload Expo Go; Settings → Reader → Mushaf; open Al-Baqarah at verse 12 via `/reader/2?verse=12`; confirm pages scroll smoothly, lines are justified, verse 12 is at the top, and the phone does not freeze.
