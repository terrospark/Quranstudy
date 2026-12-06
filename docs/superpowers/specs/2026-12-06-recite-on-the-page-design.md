# Recite on the page: memorize recitation redesign

Date: 2026-12-06. Status: approved design. Prototype (the source of truth for look and motion):
https://claude.ai/artifact/LSM3Xsqs3Cy4R8vahBxjGz (version 1796566898-a63a, page 3, Al-Baqarah 8-12).

## Why

The current recitation card (`mobile/src/features/recite/ReciteCard.tsx`) shows the passage as wrapped words with
grey boxes for hidden words, inside an app card. The user rejected that look. Research (Tarteel, Ayafy, HifzPath,
Tehfiz, Project LISTEN) and the user's choices point to one idea: **recite from memory on the real mushaf page, and
let the page write itself as you recite.** Mistakes are shown gently and never block progress for long.

## Decisions the user made

1. Real mushaf page: QCF V2 page font, the 15 printed lines, styled with the reader's chosen mushaf style
   (green, cyan, warm, night from `features/reader/mushafStyles.ts`).
2. Whole page shown, with the other ayat on the page faint (18% ink). Not "passage lines only".
3. "Just the mushaf" chrome: no card; the page fills the screen in its double frame with surah name, juz and
   page number.
4. Concept "the page writes itself", with the extras below.
5. UI text clean: Readex Pro for all English text and the Arabic ayah numbers outside the page. No italics.

## The screen

Full screen, opened from the Memorize card's recite button (MemorizeOrbits). Top to bottom:

- Close button, then **one status line** (15px, muted, fades in on change, announced to screen readers).
- **The mushaf page** (the page holding the passage). Other ayat faint; passage words hidden until recited.
  Page turns in (rotate from the right edge) when the screen opens and when the passage crosses to the next page.
  A faint paper grain on the page.
- A 40px slot: "Press and hold to peek" button when stuck; "Watch your recitation" when finished; empty otherwise.
- **Ayah row**: one small round marker per passage ayah (Arabic numerals), outlined; the current one in the accent
  colour; finished ones filled (with a small pop).
- **The mic**: an 8-pointed rub el hizb star in the accent colour with the mic icon; turns slowly while listening;
  pause icon while listening; replay icon when finished (smaller, 58px).

## How words behave (maps to `ReciteWordState` in `useReciteSession.ts`)

| State | On the page |
|---|---|
| hidden | blank paper |
| current | blank, with a pulsing accent nib at the word's right end, on the thread |
| said | word inks in (blur 4px to sharp, 0.55s); thread (1.5px rule-colour line) under it |
| retry (wrong word) | faint ink smudge where the word goes, darker each try; status "Not quite. Say that word again." then "Once more." |
| correcting (3rd wrong try, reciter plays the word) | two accent rings ripple out from the word's place; status "Listen. The reciter is saying the word."; then the word inks in, in the accent colour |
| helped (peeked) | word printed in the accent colour |

- **Knots**: when the learner paused before a word (gap since the previous word > threshold, from the session's
  `tMs` times; start with 2.5 s and tune on device), a small hollow loop sits on the thread at that word.
- **Ayah complete**: its end marker on the page blooms in; a soft accent glow sweeps across the ayah's words
  right to left (0.06 s stagger); its marker in the ayah row fills.
- **Peek**: press and hold anywhere on the page (or the peek button) shows the current word at 55% accent; on
  release the word counts as helped (existing helped flow). Peek only while paused or stuck.
- **Stuck** (existing pause logic): status "Take your time.", or at an ayah join "Joining ayah 8 to 9. Take your time."

## When finished: the thread

The passage's thread is pulled off the page into one line across the screen (draws in over 1.6 s), with the ayah
markers as beads along it and marks at their word positions:
pause = hollow knot, slip = short tick below, peek = accent dot above, said for you = accent ring.
Tapping a mark makes that word on the page pulse twice. Status: "Recited. 2 pauses, 1 slip, 2 peeks, 1 word said
for you." or "Recited from memory, with nothing missed."

**Watch your recitation** replays the page writing itself at the learner's own pace (fast for fluent words,
lingering at pauses and helped words), then returns to the finished view. The star restarts the recitation.

## Rules

- Reduced motion: no animation; states still shown by colour and marks.
- Accessibility: page is one accessible element whose label is the recited text so far; status line is a live
  region; marks on the thread are buttons with labels ("You paused before <word>").
- Strings: every new line goes through `shared/scripts/strings.mjs` (en, ar, ha) with copy fixtures.
- Grading and saving are unchanged: slips, help and correction feed the existing review as today.
- Android keeps the "unavailable" state. The hifz test's `ReciteWords` use stays as it is for now.

## Out of scope

Choosing your own passage, a random-ayah test, haptics, changing grading.

## Open questions for the plan

- Passage crossing two pages: turn the page when the nib reaches the next page (proposed) vs. show both.
- Pause threshold for knots (2.5 s to start) and whether to show knots inside the first word of an ayah join.

## Addendum (2026-12-06): Memorize tab panel and Liquid Glass

- **Memorize tab.** The recite card is replaced by a "Recite from memory" panel: a small still image of the
  mushaf page (passage blank until recited today), the passage and page, and a star button. Pressing it opens the
  recitation as its own full-screen page. Once recited, the panel shows today's thread and one line of counts.
  The listening session runs only on the recitation screen, never while the learner browses the tab.
- **Liquid Glass (iOS 26, glass on).** The recitation screen's floating controls (close, status, style button,
  ayah dock, star, peek) are SwiftUI Liquid Glass; the star is tinted glass in the style's accent; the peek
  capsule morphs out of the dock. On older iOS, with glass off, and on Android, the app's frosted fallback.
- **Not glass:** the Memorize tab's panels stay solid. Glass is for controls that float over content; glass panels
  inside a scrolling tab re-sample the background every frame and cost battery for no gain. (The prototype's
  glass tab board shows glass panels; this is the one deliberate difference.)
