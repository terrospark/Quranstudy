# Practice Tab Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the Practice tab (iOS SwiftUI) from one long scroll into a focused screen with one due-aware "Next up" action, a Word path card, and a short "More practice" list; Memorize leaves Practice.

**Architecture:** Add a `NextUpCard` that chooses between Review (when `vocab.due > 0`) and Continue Word path. Rework `PracticeListSwift` into Word path card + three More-practice rows. Strip the Memorize section and header buttons from `PracticeSwift`. The non-Swift fallback `MemorizeNative` is untouched.

**Tech Stack:** Expo / React Native, expo-router, SwiftUI bridge components, Jest + @testing-library/react-native.

**Spec:** docs/superpowers/specs/2026-11-17-practice-tab-redesign-design.md

## Global Constraints

- All user-facing strings live in `mobile/src/copy.ts`.
- Due count comes from `useVocabSummary().due` (`GET /reviews/due` is not implemented).
- Due reviews outrank new-word teaching in the hero.
- Tap targets are at least 44pt, with semantic colours and Dynamic Type; Android is out of scope.
- `MemorizeNative` in `mobile/app/(tabs)/memorize.tsx` is unchanged.
- Verify with `cd mobile && npm test && npm run typecheck`.

## Review Focus

- `due` is 0 and `total` is 0 (new learner): show the empty state, not a hero.
- `due` is very large (999+): the label does not overflow.
- Vocab summary fails to load: the screen still shows the Word path and More-practice rows.
- Loading state: the hero is not shown with a stale or zero due count.
- No learner or profile error: the existing states are preserved.

---

### Task 1: Copy and NextUpCard

**Files:**
- Modify: `mobile/src/copy.ts` (near lines 369-396)
- Create: `mobile/src/screens/practice/NextUpCard.tsx`
- Test: `mobile/__tests__/screens/NextUpCard.test.tsx`

**Interfaces:**
- Produces: `NextUpCard(props: { due: number; onReview: () => void; onWordPath: () => void })`.
- Copy keys added: `nextUpLabel`, `nextUpReview(n: number): string`, `nextUpReviewCta`, `nextUpContinue`, `nextUpContinueCta`, `morePracticeLabel`, `quickMeaning`, `listenQuestions`.

- [ ] **Step 1: Write failing tests.** `'shows review with count when due > 0'` expects text `copy.nextUpReview(7)` and that pressing the CTA calls `onReview`. `'shows continue word path when due is 0'` expects `copy.nextUpContinue` and that pressing the CTA calls `onWordPath`. `'caps huge counts'` expects `nextUpReview(1200)` to contain `999+`.
- [ ] **Step 2: Run** `cd mobile && npx jest __tests__/screens/NextUpCard.test.tsx`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement the copy keys and `NextUpCard`.** Reuse the `SwiftCard` and `SwiftButton` pattern from `PracticeHeaderSwift.tsx`. `nextUpReview` caps at `999+`.
- [ ] **Step 4: Run** the same test. Expected: PASS.
- [ ] **Step 5: Commit** `feat(mobile): practice next-up card`.

### Task 2: Rework list and header

**Files:**
- Modify: `mobile/src/screens/practice/PracticeListSwift.tsx`
- Modify: `mobile/src/screens/practice/PracticeHeaderSwift.tsx`
- Test: `mobile/__tests__/app/practice-swift.test.tsx` (rewritten in Task 3)

**Interfaces:**
- Consumes: Task 1 copy keys.
- Produces: `PracticeListSwift(props: { summary; onWords; onAudio; onWordsBySurah; onQuick; onWordPath })`. The Review row and `dueCount` prop are removed.
- Produces: `PracticeHeaderSwift(props: { summary; error; onRetry })`, which keeps the stats and empty state. The Custom and Quick buttons are removed.

- [ ] **Step 1:** In `PracticeListSwift`, keep the Words coverage card and the Word path card with progress. Add a "More practice" section (`copy.morePracticeLabel`) with three `PracticeRow`s: Quick meaning practice (`onQuick`), Listen (`onAudio`), Words by surah (`onWordsBySurah`).
- [ ] **Step 2:** In `PracticeHeaderSwift`, drop the Custom and Quick buttons and their props.
- [ ] **Step 3:** Run `npm run typecheck`. Expected: only `PracticeSwift.tsx` errors remain, fixed in Task 3.

### Task 3: Wire PracticeSwift and rewrite tests

**Files:**
- Modify: `mobile/src/screens/practice/PracticeSwift.tsx`
- Modify: `mobile/__tests__/app/practice-swift.test.tsx`
- Modify: `mobile/app/(tabs)/_layout.tsx` (optional badge)

**Interfaces:**
- Consumes: `NextUpCard`, the new `PracticeListSwift` and `PracticeHeaderSwift` props.

- [ ] **Step 1: Update tests.** Remove the Memorize-section tests, since Memorize has its own tab. Add:
  - `'hero offers review when words are due'`: `vocab.due = 7`, press the CTA, expect `router.push('/practice/length?mode=review')`.
  - `'hero continues word path when nothing is due'`: `due = 0`, expect `router.push('/practice/word-path')`.
  - `'empty vocab shows empty state not hero'`.
  - `'vocab error still shows rows'`.
  - Keep the no-learner, profile-error, refresh and loading tests.
- [ ] **Step 2: Run** `npx jest __tests__/app/practice-swift.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** Render header, then `NextUpCard` (only when vocab is loaded and `total > 0`), then the list. Drop the sky, target and hifz Memorize section and their hooks. Route `onQuick` to `/practice/length?mode=meaning` and `onAudio` to `/practice/length?mode=audio`. Keep `refresh()` to refetch vocab.
- [ ] **Step 4:** Optional tab badge. In `mobile/app/(tabs)/_layout.tsx`, on the phone `NativeTabs.Trigger` for the practice tab, render `<NativeTabs.Trigger.Badge hidden={!due}>{String(Math.min(due, 99))}</NativeTabs.Trigger.Badge>`. Skip this step if the typecheck fails.
- [ ] **Step 5: Run** `cd mobile && npm test && npm run typecheck`. Expected: all green.
- [ ] **Step 6: Commit** `feat(mobile): redesign Practice tab around a due-aware next-up card`.

### Task 4: Device check

- [ ] On iPhone (Expo Go), confirm the hero switches between Review and Word path, the rows navigate correctly, and the earlier uncommitted Word path width fix in `WordPathSwift.tsx` still looks right. Report results to the user.
