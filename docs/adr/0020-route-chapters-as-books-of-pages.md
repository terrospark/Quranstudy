---
status: accepted
amends:
  - 0015-madinah-route-as-book-chapters.md
  - 0017-route-endings-as-coloured-beads.md
---

# A Route chapter is a little book of pages, not a scroll

The owner asked: "make the lessons page by page, instead of a scroll, make it interactive and be mega creative".

## Decision

1. A chapter (`/practice/grammar-chapter?wp=`) is a book with one idea per page (`pages.ts`, `lessonPages`): cover, each paragraph of the explanation, the ending card where the chapter has one, the words, each example, each practice question, and a closing page.
2. Pages turn by a sideways swipe, by the "Turn the page" and back buttons, or by tapping a bead. Each turn flips in from the side it came from (no animation with Reduce Motion) with a light haptic. "Page n of N" is announced to screen readers.
3. A string of beads at the top stands for the pages, shaped by what each holds: a diamond for the cover and each example, a dot for an idea, a square for the words, a ring for a question, a star for the close. Opened pages are filled, the open one is gold.
4. Every page asks the learner to do something small:
   - idea pages set each Arabic word in the Arabic font and in gold, with a large faint numeral behind;
   - the words are tiles to turn over: Arabic face up, English behind, "n of N turned";
   - an example shows the Arabic alone on a slate, and its meaning only on a tap ("Read it aloud first");
   - a question is one per page; after the right answer, "Next" turns the page;
   - the closing page shows the Route's growing sentence as it stands after this chapter (ADR 0019) and the "Mark chapter done" button. Done no longer happens by itself after the last question: the learner marks it.
5. Unchanged: nothing is graded or sent to Review; all the Arabic is Jariya's own teaching Arabic in the Arabic UI font, never the Mushaf font, and "not from the Quran" stays on screen under every page.

## To check

- The swipe sits on a vertical ScrollView (pages can be long at large text sizes). It needs trying on an iPhone and iPad, with VoiceOver too.
