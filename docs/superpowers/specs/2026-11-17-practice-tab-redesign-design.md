# Practice tab redesign

Status: written for owner review. Date: 2026-11-17. Scope: iOS SwiftUI Practice tab (`mobile/src/screens/practice/`). Android/web keep the RN fallback unchanged.

## Intent
Opening Practice should answer "what do I do next?" at a glance. Today it is one long scroll that mixes vocabulary practice with a full Memorize section, shows four identical rows, and hides the due-review count inside Word path.

## Goals
- One primary "Next up" action showing a due count, visible without scrolling.
- Word path (newest, FSRS) is promoted instead of being 1 of 4 equal rows.
- One review entry point for words instead of two competing ones.
- Practice contains only vocabulary practice.

## Non-goals
- No change to Word path internals, FSRS scheduling, or quiz screens.
- No new server endpoint (see Constraints).
- No Android/web redesign.

## Anti-goals
- Do not bury time-sensitive reviews under "teach a new word".
- Do not lose access to any current feature (Memorize stays reachable from its own tab).

## Findings that shaped this
- Memorize already has its own tab (`mobile/app/(tabs)/memorize.tsx`, plus `/review` and `/memorize/surah/[id]`). The Memorize block in `PracticeSwift.tsx` (progress bar, stats, target, QuranSky, review button) duplicates it, so it is removed from Practice, not shrunk.
- The combined due list `GET /reviews/due` exists only in the FSRS planner spec; it is not implemented (no matches in `server/src` or `mobile/src`). So the hero must not depend on it.
- Today word due comes from `useVocabSummary().due` and ayah due from `useHifzDue`. They stay separate sources.

## Approaches
1. **Reorder only, keep all rows.** Rejected: leaves duplicate review entry points, no clear next action.
2. **Word path as permanent hero.** Rejected: buries due reviews, which the FSRS spec prioritises.
3. **Chosen: due-aware "Next up" hero + trimmed list, Memorize moved out.** Hero shows `Review N due` when `vocab.due > 0`, else `Continue Word path`. (Owner delegated the call to a model recommendation; Memorize removal and due-over-new priority are my calls, confirmed by "go ahead".)

## Design
```text
Practice                                  [profile]

NEXT UP
[ Review 8 due words            Start → ]    <- vocab.due > 0, opens /practice/length?mode=review
[ Continue Word path            Start → ]    <- nothing due, opens /practice/word-path

WORD PATH
N of M words · coverage bar           View →  (existing Words card, opens /practice/words)

MORE PRACTICE
Quick meaning practice                 →      (from header; /practice/length?mode=meaning)
Listen                                 →      (renamed from Audio questions)
Words by surah / Custom                →      (one row; /practice/surah)
```
- Review and strengthen row is deleted; its due count moves onto the hero.
- Word path row stays one tap away, with its own progress line.
- Empty states: new learner (no words taught) → hero is "Start Word path"; vocab summary error → hero hidden, `SwiftError` with retry as today.
- Styling follows Ink & Paper (raised card for hero, hairline rows).

## Files
- `mobile/src/screens/practice/PracticeSwift.tsx`: drop the Memorize section and its hooks (`useHifzDue`, `useTarget`, `useHifzSummary`, `QuranSky`), add hero.
- `mobile/src/screens/practice/PracticeListSwift.tsx`: remove Review row, rename Audio, merge surah rows.
- `mobile/src/screens/practice/PracticeHeaderSwift.tsx`: fold Custom/Quick into More practice.
- `mobile/src/copy.ts`: new strings.
- New small `NextUpCard` in the same folder.
Size: small-to-moderate, about 4 files, no server work.

## Platform guidance applied
Source note: the three pages you linked are landing pages with little design content. The HIG tab-bar and layout pages did not render through the fetch tool, so the rules below are Apple HIG guidance from general knowledge, not quoted from those pages. Verify against the live HIG before finalising.
- One prominent action per screen: the hero is the only filled button; everything else is plain or bordered rows.
- Due count on the Practice tab bar item as a badge (HIG: badges only for actionable info, e.g. due reviews). Added to scope: `mobile/app/(tabs)/_layout.tsx` sets a badge from `useVocabSummary().due`. Check that Expo Router's native tab support allows badges; if not, skip it.
- Touch targets at least 44x44 pt; whole rows tappable (already true for `SwiftCard onPress`).
- Dynamic Type: use the app's `swiftFont` scale, allow wrapping, never fix card heights; check at the largest accessibility size.
- Use semantic colours/Ink & Paper tokens only, so Dark Mode works; sections are labelled, with 24 pt or more between them.
- Android (Compose/Material guidance) is out of scope: Android keeps the current RN screen via `swiftUIScreens()`.

## Left to the builder
Exact copy, icon choices, and whether the hero is a new component or reuses `SwiftCard`. Verify on device in Expo Go (iPhone) with due>0, due=0, and new-learner states.

## Addendum (2026-11-24): Words and Grammar sides
This replaces the goal "Practice contains only vocabulary practice". Practice now has two sides, chosen with a Words | Grammar switch placed below the header and Next-up card. On iOS the switch is a native segmented Picker; on Android and web it is the RN `Segmented`. The side is remembered (`mobile/src/state/practiceSide.ts`).
- Words is unchanged from this spec.
- Grammar lists the Grammar Topics by level. Each Topic has a Rule Card and a Grammar Drill of up to 10 items. There is also a Mixed practice drill. See `mobile/src/features/grammar/`.
- Grammar Items share the FSRS Review queue: [ADR 0002](../../adr/0002-grammar-items-share-the-review-queue.md). Grammar due items in Review and the Next-up count are a later milestone. Until then the Next-up card counts words only.
- Plans: [server](../plans/2026-11-24-grammar-practice-server.md), [screens](../plans/2026-11-24-grammar-practice-screens.md).
- Signed-out (guest) practice has no Grammar side.
