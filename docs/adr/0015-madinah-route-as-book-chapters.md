---
status: accepted
amended_by:
  - 0016-grammar-is-the-madinah-route.md
amends:
  - 0013-the-madinah-route.md
  - 0014-madinah-route-practice-drills.md
---

# The Madinah Route is the book's chapters, not Quran verses

The owner asked for the route to "use the books chapters not quran verses", and for English only for now.

## Decision

1. Each of the 24 Waypoints of Book 1 (ADR 0013) is now a **chapter**: a short explanation, a word list, example sentences and the Route Practice drills (ADR 0014), in that order, on one screen (`/practice/grammar-chapter?wp=`).
2. All of it is written fresh for Jariya in our own words, following only the book's lesson order and named point. Nothing is copied from the book (copyright, Goodword Books).
3. The Arabic is plain Arabic for learning the language. It is set in the Arabic UI font and labelled "Arabic for learning the language, not from the Quran". It contains no Quran text, and a test rejects Quran-only marks (U+06D6–06ED, U+0670, U+0671) in chapters and drills.
4. The route no longer points at ayat. The 25 route Stops, the home ayah (2:2), "found" progress and the Field Book are removed. Look closer (ADR 0012) and its Stops on real ayat are unchanged.
5. Progress is the chapters the Learner marks done, per Learner on the phone (`jariya-grammar-route`, `done`). The next chapter is a suggestion; every chapter can be opened at any time. Nothing is graded and nothing goes to Review.
6. Lesson 21 (a test lesson in the book) is a review chapter: the first drill of each earlier lesson.
7. English only for now: the new route and chapter strings carry English text in Hausa and Arabic too, with no language notes. Hausa comes after a native review.
8. Credit says the order follows Dr. V. Abdur Rahim's course, that the text is Jariya's own, and that the course and its author have not endorsed the app.

## Consequences

- This is an owner-approved exception to the CLAUDE.md rule that a teaching example uses a real ayah: Madinah chapters teach the language with plain sentences. Quran Arabic is still only ever drawn from the Mushaf.
- The chapter Arabic needs review by an Arabic teacher before release.
- The old `found` field in saved route progress is ignored.
