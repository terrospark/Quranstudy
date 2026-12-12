---
status: accepted
amended_by:
  - 0014-madinah-route-practice-drills.md
  - 0015-madinah-route-as-book-chapters.md
amends:
  - 0012-look-closer-grammar-as-visits-to-real-ayat.md
---

# The Madinah Route: the course's order, walked through the Mushaf

The owner asked to use the Arabic course for English-speaking students that Dr. V. Abdur Rahim devised and taught at the Islamic University of Madinah. Look closer (ADR 0012) has Stops on real ayat, but they are grouped by theme with no order from easy to hard. The Madinah course gives that order. The book's text, sentences and exercises are copyright, and its sentences are invented Arabic, which the Mushaf rule forbids.

## Decision

1. **Order only.** Jariya follows the lesson order of Book 1 and the grammar point each lesson names. It copies no text, sentences, vocabulary lists or exercises from the book. Every point is written in Jariya's own words.
2. **Waypoints point at Stops.** Each lesson is a Waypoint (`mobile/src/features/grammar/route.ts`). A Waypoint holds no Arabic: it names Stops, and every Stop is a real ayah drawn by `MushafAyah` from Quran Foundation. Waypoint ids (`b1-01`, `b1-04a`) are stable, so a later relabelling (for example a different edition's lesson boundaries) keeps progress.
3. **Honest gaps.** A lesson or part of a lesson with no clear Quran example is listed as "No clear Quran example found yet". It is never filled with an invented sentence, and it does not count toward the total. In Book 1: parts of Lessons 5, 8, 10, 15 and 18. (Lesson 19 counts a masculine word at 3:41, Lesson 20 a feminine one at 19:10.) Lesson 17 reuses Stops met earlier. Lesson 21 is a look back that opens the Field Book.
4. **Drafts, never graded.** The 26 new route Stops (`routeStops.ts`, room `route`, kept out of the gallery's rooms) are drafts: `graded: false`, no bank items, labelled "not reviewed by a scholar". Finding a Stop on the route only marks it found on the phone. Nothing goes to Review until a scholar has reviewed it.
5. **Positions are proved.** Every Stop's word positions are checked by `stopPositions.test.ts` against a lock file of Quran Foundation word types and transliterations (`stopPositions.lock.json`, no Arabic). Route Stops carry a `witness`, the QF transliteration of each answer word, so a wrong position fails the test. The lock holds every word of each ayah, and the test fails if the answer word appears again in the ayah without being an accepted answer (a correct tap must never be marked wrong). Refresh the lock with `LOCK_STOPS=<server> npx jest stopPositions`.
6. **Never a gate.** Every lesson is always open. Grammar Home shows the route's title, the credit, "n of N lessons found", and the next Stop as a suggestion. The route screen shows the home ayah (2:2) with the found words lit ("You can read n of 7 words"), the whole trail, and the Field Book of found words drawn from the Mushaf.
7. **Progress on the phone.** A Stop is found when the Learner taps the right word (not on "Show me"), however they then leave. Found Stops are kept per Learner in a separate persisted store (`jariya-grammar-route`). Look closer's store is unchanged.
8. **Credit without endorsement.** The route names the course and its author and says it is not made or endorsed by Dr. Abdur Rahim or the Islamic University of Madinah.
9. **Client only.** No server change, so apps already installed are unaffected.

## Consequences

- A Learner can follow a proven teaching order while every example stays in the Mushaf.
- The 25 draft Stops, and the grammar labels on them, need a scholar's review before any of them is graded.
- Hausa and Arabic Stop text falls back to English ("Hausa coming"). The new ha/ar strings need native review.
- Books 2 and 3 are not on the route yet.
- If a licence is ever agreed with the publisher, this ADR is the place to record it. None is assumed now.
