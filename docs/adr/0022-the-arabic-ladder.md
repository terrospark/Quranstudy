# 0022. The Arabic Ladder

Date: 2026-12-15. Status: accepted. Changes the name and the scope set in 0013; its rules stand.
Changed by 0029 (the order of a Rung, Steadying days, guests).

## Context

The grammar course was called the "Madinah Route" and covered Book 1 only, behind a small door at
the bottom of the Learn tab. The owner wants one course a beginner can start and follow to the end
of the three books, under a name of its own, with the Learn tab built around it. A beginner who
cannot yet read the script had nowhere to start, and nothing brought a finished chapter back.

## Decision

- The course is the **Arabic Ladder**. A chapter is a **Rung** (the interface says "step"). The
  names "Madinah Route" and "Madinah Book" are no longer used anywhere a Learner or a store
  reviewer reads.
- Four **Levels**: the Ground (reading the script, written by Jariya, not from the course), then
  Levels 1, 2 and 3, which follow the lesson order of Books 1, 2 and 3 of Dr. V. Abdur Rahim's
  Madinah Arabic course. Only the order of grammar points is followed; every explanation, word
  list, example and drill is Jariya's own.
- The credit stays, as a credit and not as the product's name, with the same "not made or endorsed
  by" sentence as 0013. Permission from the author's estate or publisher is still being sought.
- Rung ids are stable: `g-NN` for the Ground, `b1-NN` (unchanged), `b2-NN`, `b3-NN`. The store name
  `jariya-grammar-route` and the `/practice/grammar` paths are unchanged, so no progress or link
  breaks. In code a Rung is still a `Waypoint` in `route.ts`.
- Content lives one file per Level in `mobile/src/features/grammar/content/`.
- A Level that no teacher of Arabic has read carries a plain note saying so (`Level.reviewed`).
- **Steadying**: a Rung climbed comes back 1, 3, 7 and 21 days later as a short mixed set of
  questions. It is kept on the phone, is not the server's Review queue (0002), and is never scored
  against the Learner.
- Unchanged from 0013 and 0015: never a gate, progress on the phone per Learner, client only, plain
  Arabic labelled "not from the Quran", no Quran text typed.

## Consequences

- Levels 2 and 3 are written without a teacher and may hold mistakes until one reads them. Tests
  hold what a machine can: no word before the Rung that teaches it, one right answer a question,
  every line vowelled, every spoken line with a clip or on the awaiting list.
- New Arabic lines are silent until the owner reruns the voice notebook (0021).
- The Learn tab now leads with the ladder; Al-Fātiḥah (0010) stays on the tab as its own card.

## One ladder screen on every platform

The ladder screen (`/practice/grammar`) had a SwiftUI twin for iOS. It is removed: the ladder is
drawn by one React Native screen everywhere. The twin could not be run or tested where the ladder
was built, and two screens for one ladder drift apart. A SwiftUI ladder can come back once it can
be tested on a device.
