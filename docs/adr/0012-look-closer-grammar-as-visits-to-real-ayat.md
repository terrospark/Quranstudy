---
status: accepted
amends:
  - 0011-field-marks-grammar-on-the-mushaf.md
amended_by:
  - 0016-grammar-is-the-madinah-route.md
  - 0013-the-madinah-route.md
---

# Look closer: grammar is a Visit to a real ayah

Field Marks (ADR 0011) put grammar on the Mushaf, but only inside the Fātiḥah lesson. Grammar's own screens still led with topic lists, most items were invented sentences, the Playground served QAC lemmas to anyone, and a Learner could be graded twice on the same item by resuming or replaying a lesson. The owner asked that all Quran Arabic come from the real Mushaf, properly aligned, and that grammar help Learners understand the meaning of the Quran.

## Decision

1. **A Stop is one idea met in one real ayah.** It names the ayah by verse key and its words by Quran Foundation position. It holds no Quran Arabic: the ayah is drawn by `MushafAyah` from QF `text_uthmani` + `code_v2` in QCF V2. The Arabic grammar term is not Quran text and is set in the plain Arabic UI font (Noto Kufi Arabic) at `arabicLineHeight`. Stops live in `mobile/src/features/grammar/stops.ts`.
2. **A Visit is find → see → compare.** The Malam asks about the meaning and the Learner taps the word in the ayah. Only once it is found is it lit and the word it leans on framed, and only then is the idea named: felt first, named second. After two misses "Show me" is offered. A miss is never counted.
3. **Only reviewed Stops are graded.** The three Fātiḥah Stops (1:2, 1:5, 1:6) carry the curated Mushaf-form bank items and Compare grades them. The 13 Juz ʿAmma Stops are drafts: labelled "Not yet reviewed by a scholar", never graded, until a named scholar reviews them.
4. **Grading is once per item per Learner per day, on the device.** A resumed lesson, a replayed lesson, or a Visit from Grammar after the lesson does not grade again. Not on the server, because a new FSRS card is legitimately due the same day.
5. **The lesson's Look step is the ayah's Visit.** It does not wait on the grammar catalog, so the step count is known from the start. The last button cannot finish the lesson twice.
6. **Grammar home is a gallery.** Rooms of Stops (Al-Fātiḥah, Who does what, Names and how they join, Little words that steer), then "Your labels" (Stops the Learner kept, per Learner, on the device), then practice by topic with only topics that have Mushaf-form questions.
7. **The server serves Mushaf-form items only** (`GET /v1/grammar?forms=mushaf`). Hidden items are never due in Review and cannot be reviewed. The Playground route and screen are removed.
8. **Hausa:** Stop text is English with "Hausa coming" until a Hausa text is written and checked.

## Consequences

- Grammar answers are not yet in the Review screen, which is words-only. Not built.
- The 47 hidden typed-Quran bank items stay hidden until rewritten as Mushaf-form items.
- The draft Stops' readings are standard iʿrāb but unreviewed. A scholar must review them before they are graded.

## Amendment (Skeptic round 2)

- `isLearnerVisible` is now true only for Quran items asked on the Mushaf. Invented sentences are kept in the bank but are not served, due in Review or reviewable until each has a real-ayah form. Apps that do not send `forms=mushaf` get no items.
- Graded at most once per item per Learner per day covers topic and mixed drills as well as Compare. An item counts only once its save succeeds or is queued on the phone, so a rejected save can be graded again.
- A miss in the find beat names the tapped word by its Quran Foundation meaning. Framed result words have screen-reader labels. The partner frame is drawn in ink, so a custom accent can't make it the same colour as the marked word.
- The Fātiḥah Stops have Hausa text, which still needs native review. Any other non-English reader is told the text is shown in English for now.
