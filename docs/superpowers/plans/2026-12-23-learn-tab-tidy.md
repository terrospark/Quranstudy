# Learn tab tidy: implementation plan

**Goal:** the Learn tab shows each thing once, with Al-Fātiḥah on a screen of its own.
**Spec:** docs/superpowers/specs/2026-12-23-learn-words-review-design.md, part 1.
**Constraints:** strings only through `shared/strings` + `npm run gen` (en, ar, ha); works right to left, at
large text and in dark; every existing testID a test or hint relies on keeps its meaning.

## Review focus

- A guest: the short card opens the undyed page and never waits on a journey.
- The journey fails or is still loading: the card still opens the screen.
- An ayah finished in a lesson: leaving the lesson lands where the page lights up.
- `/practice/fatihah` opened directly, with nothing behind it: Back goes to Learn.
- All seven done but the server sends no prayer surahs: the card stays with Al-Fātiḥah.

## Tasks

1. **Short ladder card.** `LadderClimb` becomes a row of four levels in one card (same testIDs
   `ladder-level-head-N`, `ladder-here-N`, `ladder-tally-N`, `ladder-whole`), taking `say?: string | null`.
   `LadderHome({ doors }: { doors?: ReactNode })` draws today, doors, ladder; `StepShelf` is deleted.
   Tests: `ladderHome.test.tsx`, `restyle.test.tsx`.
2. **Al-Fātiḥah screen.** `FatihahScreen` in `features/fatihah/`, route `mobile/app/practice/fatihah.tsx`,
   registered beside `practice/grammar`; holds FatihahLearn + PrayerSurahs, or FatihahGuest.
   `FatihahCard({ learnerId }: { learnerId: string | null })` on the tab. Lessons return to it.
   Tests: `features/fatihah/__tests__/fatihahCard.test.tsx`.
3. **The tab.** `LearnNative` and `LearnGuest` in the spec's order. ADR 0032. Screenshots light, dark,
   Arabic, 320 px wide.
