---
status: accepted
amended_by:
  - 0016-grammar-is-the-madinah-route.md
  - 0012-look-closer-grammar-as-visits-to-real-ayat.md
amends:
  - 0010-the-learn-tab-is-the-fatihah-journey.md
---

# Field Marks: grammar is noticed on the Mushaf, inside the Ayah Lesson

Grammar was a separate place, its drills were dry, and its Quran items broke the rule that Learner-visible Quran text comes only from Quran Foundation. 53 hand-authored items retyped Quran words. The corpus-generated items retyped them too, and they graded QAC case labels that no scholar has reviewed. Grammar answers did reach the one Review queue, but nothing in the lesson ever led a Learner to Grammar. A Learner opening Mixed practice for the first time was told "You've practised everything here for now".

## Decision

1. **A Field Mark is one thing of grammar to notice in an ayah.** It is said plainly first, named after: English or Hausa first, then the transliterated Arabic term. Only ayat with curated, Mushaf-drawn items have one: 1:2 (a sentence about a thing), 1:5 (an action word that says "we") and 1:6 (a describing word follows the word it describes). 1:1, 1:3, 1:4 and 1:7 have none, because a new grammar claim nobody has reviewed is not taught (ADR 0009).
2. **The Look beat.** In an Ayah Lesson for an ayah with a Field Mark, a fifth step follows Read-back. The Malam's margin note gives the mark, and its curated items are then asked on the same ayah, drawn by `MushafAyah` from QF. "Not now" always finishes the lesson. Each item's first answer goes to the one Review queue through the existing grammar review endpoint. Nothing new is graded, and the Fātiḥah Journey does not wait on the Look.
3. **Quran grammar items are asked on the Mushaf.**
   - The bank gains `multiple_choice.mushaf {marked}` and a new type `tap_mushaf {wordCount, answer}`. The answer is the QF word position minus one.
   - The bank refuses to load such an item if it is not a Quran item, if it carries typed `arabic`, or if any Arabic letter appears in its prompt, explanation or options.
   - The six Fātiḥah items were rewritten this way: cases.02, cases.10, naat.11, nominal-sentence.06, verb-tenses.11 and word-types.13. Their grammar claims are unchanged.
4. **Quran items with typed Arabic are no longer served.** `GET /v1/grammar` and the progress counts include only `isLearnerVisible` items. Stored progress and queued reviews of hidden items stay valid. The phone's parser drops them as well.
5. **Corpus-generated grammar items are a lab** (`TEACHER_LABS=1`), like the other labs in ADR 0009.
6. **Grammar Home leads with "Met in Al-Fātiḥah"**: the Field Marks in ayah order, each opening its topic.
7. **Empty states say why.** A topic with no questions, Mixed practice before any topic is started, and all practised for now each get their own message.
8. **The Grammar screens are React Native on every platform.** The Mushaf glyphs are drawn in React Native, so the SwiftUI Grammar screens are removed.

## Consequences

- Quran-sourced grammar now covers only the three Fātiḥah marks. Bringing back the other 47 Quran items means rewriting each one on the Mushaf. Adding marks to 1:1, 1:3, 1:4 and 1:7 needs a named scholar's review first.
- The Hausa and Arabic wording of the marks needs a native reviewer.
- Grammar's invented-sentence items keep their typed Arabic. They are not Quran text.
