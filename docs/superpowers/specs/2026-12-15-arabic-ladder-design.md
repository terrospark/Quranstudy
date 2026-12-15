# The Arabic Ladder: design

Date: 2026-12-15. Approved in conversation by the owner ("go ahead. use arabic ladder for the name. be creative and innovative").

## Intent

A Learner who opens the Learn tab should know where to start learning Arabic, what comes next, and how far they have come, from not reading the script to the end of the three-book Madinah curriculum. Today the app has 24 chapters (Book 1) behind a small door at the bottom of the Learn tab, under the name "Madinah Route".

## Goals

1. One course called the **Arabic Ladder**. The names "Madinah Route" and "Madinah Book" leave the app, the docs and the store text.
2. The ladder has four levels: **The Ground** (reading the script), **Level 1, 2, 3** (the order of Books 1, 2, 3 of the Madinah course).
3. The Learn tab is rebuilt around the ladder: one card that says what to do today, the ladder itself, and Al-Fātiḥah kept as its own card.
4. Finished chapters come back for review across days (1, 3, 7, 21 days).
5. Everything that helps a beginner start: a reading level before Level 1, a way for someone who already knows some Arabic to find their rung, and a plain statement after each rung of what they can now say.

## Non-goals

- No account-side storage of ladder progress (stays on the phone per Learner, as ADR 0013 decided).
- No grading, no streak pressure, no locks. Every rung is always open (ADR 0013).
- No Quran text typed anywhere (ADR 0015 stands: plain Arabic, labelled "not from the Quran").
- No new voice clips made by us: the owner runs the Colab notebook. New lines wait in `voiceAwaiting.json`.

## Anti-goals

- Arabic that is wrong. Levels 2 and 3 are harder grammar written without a teacher; each carries a "not yet reviewed by a teacher" note until one has read it, and machine checks guard what a machine can guard.
- Copying the book. Only the order of grammar points is followed. The credit line naming Dr. V. Abdur Rahim's course stays, reworded so it is a credit and not the product's name.
- Breaking saved progress. Rung ids `b1-01` … `b1-23` never change.

## Vocabulary (CONTEXT.md)

- **Arabic Ladder**: the course. Replaces "Madinah Route".
- **Rung**: one chapter of the ladder. Replaces "Waypoint" in speech; the UI says "Step 12" where a number is shown, because "rung" translates poorly.
- **Level**: a stretch of the ladder: The Ground, Level 1, Level 2, Level 3.
- **Ladder Practice**: replaces "Route Practice".
- **Steadying**: the review of a rung climbed earlier, due after 1, 3, 7 and 21 days.

Code identifiers (`route.ts`, `ROUTE`, `useRoute`, the `/practice/grammar` path, the `jariya-grammar-route` store name) stay, so no saved progress or deep link breaks. Comments and user-facing words change.

## Approaches

1. **One long list** of 90 chapters under a new title. Cheapest; a wall of rows, and it tells a beginner nothing about where they are.
2. **A ladder of levels (chosen).** Levels fold; the Learner's own level is open, the rest show a count. One "today" card on the Learn tab picks the next thing. It reuses the chapter player, the store and the voice pipeline unchanged, and scales to 90 rungs.
3. **A game map** (winding path, mascots, locks). Works against the app's calm tone and against "never a gate".

## Design

### Data

`route.ts`: `Waypoint.book` becomes `level: 0 | 1 | 2 | 3`; `LEVELS` describes each level (id, rungs, whether a teacher has reviewed it). Ids: `g-01…` for The Ground, `b1-…` unchanged, `b2-01…b2-31`, `b3-01…b3-34`. `ROUTE` remains the full ordered list, so `nextChapter` and the tally keep working. `chapters.ts` and `practice.ts` are split per level (`content/ground.ts`, `level1.ts`, `level2.ts`, `level3.ts`) and joined, because one file of 90 chapters cannot be reviewed.

### The Ground (start here)

Short rungs teaching the script with sound: letters in families by shape, the three short vowels, sukūn, shaddah, tanwīn, long vowels, joining. The sun and moon letters are named in the last Ground rung and taught where the course teaches them, in Level 1. Same chapter player; the drills ask which sound a written form has, and each rung's words are heard in its listening page once their voice clips are recorded. A Learner who can already read skips it with one tap ("I can read Arabic"), which marks The Ground done.

### Find your rung

A short check a Learner can take from the ladder screen: one question from every few rungs, climbing until two are missed. It then offers to mark the rungs below as done. It never locks anything.

### Steadying

`routeStore` version 2 keeps, per Learner and rung, when it was last climbed or steadied and how many times (`{ at, n }`). A rung is due when `now >= at + [1, 3, 7, 21][n]` days; after four it rests. Migration: rungs done under version 1 start at `n: 0` with their first wait beginning at the update, so they fall due a day later; a session takes at most five rungs, the longest overdue first. A steadying session is five questions drawn from the due rungs, mixed; a right answer everywhere moves each rung one interval on, a miss brings that rung back the next day and keeps the interval it had reached. The ladder shows a due rung with a quiet word beside its step number ("To steady"); nothing turns red.

### Learn tab

Top to bottom:

1. **Today on the ladder**: one hero card. It names the next rung ("Step 12 · Anti and ayyu"), shows a small ladder glyph with the Learner's height, and one button, Climb. If rungs are due, a second line: "Steady 3 rungs first", which opens steadying.
2. **The ladder**: four level cards. The Learner's level is open and shows its rungs as a vertical ladder (rail, rungs, a mark on done rungs, the next rung lifted); other levels are folded with "9 of 24". Levels 2 and 3 show the teacher-review note.
3. **What you can say now**: the growing sentence already built for the route screen, moved here in small.
4. **Al-Fātiḥah**: the existing journey as its own card, below. The Words door stays as a row.

The old `/practice/grammar` screen becomes the full ladder (all levels), reached from "See the whole ladder".

### Content rules, checked by tests

- No word used in an example or drill before the rung that teaches it (existing test, extended to all levels).
- Every drill has exactly one right answer among its options; options are distinct as written (many differ only in their vowel marks, on purpose: the marks are what is being taught).
- Every Arabic line is fully vowelled (a test counts unmarked letters).
- Every spoken line has a clip or is listed in `voiceAwaiting.json`.
- Rung ids unique and in order; every rung has a chapter and at least five drills (The Ground: at least four).
- Level 1's lesson 11 is brought back to the book: the fixed form "I love" with the object endings, not a full present tense. The present tense moves to where Book 2 teaches it. Clips already recorded are kept where the line survives.

### Sources for the order

The lesson maps of Books 2 and 3 are taken from the author's own English handouts and the books' contents pages, recorded in `research_notes/…/books_2_3_lesson_map.md` with a verified / unverified tag per lesson. A rung whose lesson could not be verified is written last and says so in its ADR entry.

## Build order

Each step is tested and committed before the next.

1. Rename and data model (levels), strings in three languages, CONTEXT.md, ADR 0022, docs.
2. Learn tab and the ladder screen (React Native and the SwiftUI variant kept in step).
3. Steadying.
4. The Ground.
5. Find your rung.
6. Level 2 content.
7. Level 3 content.

## Left to the builder

Exact copy, the ladder drawing, how many rungs The Ground has, the wording of the teacher-review note.

## Known limits

- The SwiftUI screens cannot be run on this machine; they are kept in step by reading and by type-check only.
- New Hausa and Arabic interface strings are machine-written and listed in `docs/review/new-strings-ar-ha.tsv` for a native reader.
- New voice lines (well over a thousand) stay silent until the owner reruns the notebook.
