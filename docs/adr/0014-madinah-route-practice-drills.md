---
status: accepted
amended_by:
  - 0015-madinah-route-as-book-chapters.md
amends:
  - 0013-the-madinah-route.md
---

# Madinah Route practice: the course's kinds of drill, in Jariya's own sentences

The owner asked for lessons to use the exercises and examples from the Madinah books. The books are copyright (the English edition is published by Goodword Books), and their example sentences are invented Arabic, not ayat. The owner chose "same drills, new wording".

## Decision

1. **Each route lesson gets Practice.** `mobile/src/features/grammar/practice.ts` holds 2–3 drills per lesson of Book 1 (not the Lesson 21 look-back). They follow the course's lesson order and its kinds of drill: read and understand, fill the gap, change the word (make it known, plural, dual, feminine). The screen is `/practice/grammar-practice?wp=<waypoint id>` (`RoutePractice.tsx`), opened from a "Practise this lesson" row on the route.
2. **Fresh sentences, nothing from the book.** Every sentence and option is written for Jariya. None is copied from the books or reconstructed from memory of them.
3. **Practice Arabic is never presented as Quran.** It is plain Arabic in the Arabic UI font (Noto Kufi Arabic, `arabicLineHeight`), never the Mushaf font. Every drill with Arabic carries the line "Practice sentence, not from the Quran". The Quran examples stay in the lesson's Stops, drawn from the Mushaf. A test rejects Quran-only marks (small high letters, waqf signs, alif waṣla) in practice text, and no ayah or phrase of an ayah is used.
4. **Not graded.** A wrong pick shows "Not this one. Try another." The right pick explains why. Nothing goes to Review, and nothing is stored.
5. **Drill text is English for now.** A Hausa or Arabic interface gets the "shown in English" note, as for the route.

## Consequences

- The Arabic in the drills was written by the developer, not reviewed by a teacher. It needs a native Arabic teacher's review before release, as the Stops need a scholar's.
- Option order is shuffled per drill by its id (stable), so the right answer is not always first.
