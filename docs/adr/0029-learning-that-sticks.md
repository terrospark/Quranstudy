---
status: accepted
amends:
  - 0010-the-learn-tab-is-the-fatihah-journey.md
  - 0021-spoken-arabic-in-route-chapters.md
  - 0022-the-arabic-ladder.md
---

# Learning that sticks

An audit of the Learn tab on 2026-12-22 read all 99 Rungs and answered all 475 questions. The explanations were sound, but the lessons asked a Learner only to recognise: the right answer moved one place each time, so it could be found without reading; questions came after every idea rather than beside theirs; a missed question never returned; and most Rungs ended without a word of the Quran. After Al-Fātiḥah the Malam had nothing more to teach. The founder asked for everything the audit recommended to be built.

## Decision

### A Rung

- The order is: words, a sentence to guess at, each idea followed by its own question, listening, examples, a word family, one thing to build, one to spell, one to correct, any questions left, the family story, frequent Quran words, a real ayah, the end. A page appears only where the Rung has something for it.
- Options are mixed afresh on each visit. A missed question comes back once before the end, and the last page names what was missed. A Rung reopens where it was left.
- **Making, not only choosing.** The Learner puts a sentence or a word back together, finds and mends the one wrong word a student wrote, and is asked to say the line aloud. The app does not listen or judge.
- "Correct the student" uses only a hand-picked list of wrong words, because an ordinary wrong option can be right with another meaning. The wrong line is never spoken.
- **A family story**, two lines a Rung through Levels 1 to 3, in plain Arabic labelled "not from the Quran" and marked as not yet read by a teacher. A test holds it to words already taught.
- **The Quran in every lesson that can carry it.** 92 Rungs end in a real ayah, 88 bring one or two of 100 frequent Quran words, and three Rungs of the Ground compare Quran words that differ in one close sound. All are stored as references only and drawn from the Mushaf. Quran pages and plain Arabic pages say which they are.
- The close-sounds page plays Quran Foundation word audio when it opens. ADR 0021 allowed that only for the listening round.
- **Steadying** comes back after 1, 3, 7, 21, 60 and then every 120 days (ADR 0022 stopped at 21), with new forms of question rather than the same ones. A visit takes up to five Rungs and asks two questions of each; both must be right for the wait to grow. With one question a single lucky answer sent a Rung weeks away: in a simulation, 60 to 79% of Rungs moved on that way.
- A guest climbs the whole ladder, kept on the phone.
- Unchanged: a Rung is never a gate and never graded (ADR 0014, 0015, 0022).

### After Al-Fātiḥah

- The journey goes on into seven short surahs recited in prayer: 112, 113, 114, 108, 103, 110 and 109. They open together once Al-Fātiḥah is done, in any order; the ayat inside one are in order, enforced by the server and the database as in ADR 0010. The app never begins a surah for the Learner.
- `GET …/teacher/journey` sends them in a new optional field, `surahs`. `ayahs` and `current` still mean Al-Fātiḥah alone, because installed versions read them that way.
- In an Ayah Lesson a missed word is asked again, and only the first answer is graded.
- **"Did you hear this in your salah?"** Once a day the Learn tab shows one ayah finished on an earlier day. The meaning appears after the answer. Only the latest answer is kept, on the phone; there is no count, streak, reminder or upload.

### The older course ("Whole path")

- It no longer says how much of the Quran a lesson opens. Those figures were typed in, not measured.
- Its Quran words are drawn from the Mushaf by reference. The API still sends the old typed text for installed versions, and the app ignores it.

## Considered Options

- **Points, hearts or a streak on the ladder.** Rejected: they reward opening the app, and ADR 0014 keeps grading out of the ladder.
- **Making "correct the student" from any wrong option.** Rejected: some of those lines are good Arabic with another meaning.
- **Judging the Learner's voice.** Rejected: a wrong verdict on someone's recitation does more harm than none.
- **Recording answers about salah on the server, or counting them.** Rejected: a person's prayer is not the app's to measure.
- **One fixed order for the prayer surahs.** Rejected: Learners already recite different ones.

## Consequences

- The migration `20261222000001_prayer_surah_journey.sql` must reach the database before the API that uses it is deployed.
- The story, the corrections, the notes beside each ayah, and the new Arabic and Hausa interface lines were written without a teacher or native speaker, and need one.
- The 178 story lines have no voice clip until the owner reruns the voice notebook (ADR 0021).
- Lessons are longer: the middle Rung went from 18 pages to 25. Every page can be passed over and a Rung reopens where it was left, but splitting the longest Rungs is still open.
- Whether this teaches better is not yet known. Returning to missed questions and spacing the visits are well supported by research, though not these exact days; guessing first and building over choosing are contested; no evidence was found for correcting another's error or for ending on a real ayah.
- Watching five beginners shows what confuses them, not what they learn. A test of learning needs consent, a test beforehand, old and new Rungs compared within the same person in changing order, eight to ten unseen questions with free answers seven days later, marking by someone who does not know which Rung was which, and a pass mark set in advance. About 15 people can show a large effect and 34 a medium one. People who drop out are counted.
