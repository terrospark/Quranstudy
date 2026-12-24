# Learn tidied, Words and Review made playful, Levels 2 and 3 in the readers' order

Date: 2026-12-23. Branch: feat/learn-malam. Approved by the owner in conversation ("go ahead").

## Intent

The owner asked for Levels 2 and 3 to be built, the Learn tab to look neater "not that we are changing
anything", and Words and Review to become fun and interactive. The Learner is often a beginner or a child
on a phone. Success: the next thing to do is plain at a glance, and practice is something to do, not a list
to choose from.

## Never

- No points, hearts, streaks, timers or leaderboards (ADR 0029).
- Quran words come from the Mushaf by reference, in their printed order: never scrambled, split or typed.
- Quran text does not move or bounce. Play lives in what the Learner does and in the page around it.
- Nothing a Learner can reach today becomes unreachable.
- The app does not judge a recitation.

## 1. Learn tab

Each thing appears once. In order:

1. Today's step (the blue card, unchanged). For someone new, "I can already read Arabic" and "Find your
   step" stay right under it; after a first step they move to the foot of the ladder part, as now.
2. Review (when something is due) and Words, side by side.
3. The Arabic Ladder in one short card: the four levels in a row, each with its picture and count, the
   Learner's own level marked, then "What you can say now", then "See the whole ladder". The row of step
   pictures leaves the tab, because the blue card shows the next step and the whole ladder lists them all.
4. Al-Fātiḥah in one short card: how many ayat are understood, and one button. The dyed page, the thread,
   the lesson card, the slate and the prayer surahs move unchanged to a screen of their own, one tap away.
   When all seven are done the card speaks of the prayer surahs instead.
5. "Did you hear this in your salah?", unchanged, on the days it has something to ask.

## 2. Words

One large "Play today's words" button starts a short round that mixes:

- **Find it:** a real ayah from the Mushaf; tap the word that means "mercy".
- **Catch it:** a word is heard; tap it among a few. As built it is not marked: matching a sound to a
  written word does not show that its meaning is known.
- **Pairs:** join words to meanings. Not marked, and changes no schedule. As built it comes last, because
  first it would give the answers away.

Only the first answer to a word in Find it counts, sent as answers are today. A miss shows the right word and comes
back once. Quick practice, Word path, audio questions, review, Words by surah and All words all stay
reachable, quieter, below. On iPhone the new page replaces the SwiftUI Words page rather than being built
twice.

## 3. Review

Recite from memory first, as now. "Stuck?" uncovers the first word, then one more word at each tap, and
the whole ayah whenever it is asked for. If help was used, "Struggled" is suggested, but both answers stay
open and the Learner decides. The server and its two answers do not change.

## 4. Levels 2 and 3

All 65 steps take Level 1's page order (ADR 0030). Every step is checked by the same test that holds
Level 1: no word needed before a page has shown it. A word no picture can show honestly has its meaning
open from the start. "Notice" appears only where three taught words share one point. No teacher of Arabic
has read these levels; the app keeps saying so. Saved places from the old order open at the cover.

## Approaches considered

- **Tidy by restyling every block and keeping them all on the tab.** Rejected: the crowding is three blocks
  saying the same next step and one very tall page, not their colours.
- **Fold sections shut on the tab.** Rejected: hidden halves of a page are harder for a beginner than a
  screen with a name.
- **Chosen: each thing once, tall things one tap away.**

## Order and size

Four parts, each with its own plan, tests, commit and screenshots: Learn tab, Words, Review, Levels 2 and 3.
The last is the largest, because of the word-by-word checking.
