---
status: accepted
amended_by:
  - 0010-the-learn-tab-is-the-fatihah-journey.md
amends:
  - 0008-classical-arabic-teacher-engine-and-grounded-tutor.md
  - 0007-qf-content-sync-and-maqam-offline-packs.md
---

# Ayah Lessons draw every letter, word and ayah from the Mushaf; unreviewed layers wait

ADR 0008 built the Classical Arabic Teacher Engine with four layers, an AI Ustādh, a guest sample, an Arabic Lab, Hausa cognates, a second due count (`skill_progress`) and FIRe credit outside ts-fsrs. A review of the branch found that Learners would see Arabic the app had typed itself (`imlaei_text`, hand-written guest glosses, invented minimal-pair sentences), that a lesson with nothing checked counted as a pass, that the one Review queue (ADR 0002) had a rival, and that the offline pack sent Quran Foundation glosses under a CC BY 4.0 label with a public 24-hour cache. No scholar has yet reviewed the grammar templates or the 469 drafted iʿrāb entries.

## Decision

1. **The Learner unit is the Ayah Lesson** (see CONTEXT.md). The server picks one word to learn in the Learner's Focus Track and sends only Mushaf references (`chapter:verse:word`). It sends no Arabic text and no glosses of its own.
2. **Every letter, word and ayah a Learner sees is Quran Foundation's**: its Uthmani text drawn in the printed Mushaf's QCF V2 page glyphs (KFGQPC Uthmanic Hafs while a page font loads), its per-word recitation audio, and its word-by-word gloss, all read live through the content proxy. Nothing is transliterated, re-spelled or composed by the app. `imlaei_text` stays internal.
3. **A lesson checks meaning only.** Each check offers the marked word's Quran Foundation gloss with two other words' glosses; a check is skipped when any gloss is missing or two would read the same. Graded case, mood and iʿrāb wait for scholar-reviewed content. There is no "scholars differ" label: two taggers disagreeing is not a scholarly difference.
4. **One Review queue.** `POST /teacher/session/complete` takes a required `request_id` and one result per checked word (1 to 10, each an occurrence of the target lemma, no repeats), and gives the lemma one ts-fsrs rating: Good if every word was right, Again otherwise. A lesson with nothing checked sends nothing. `skill_progress` due counts and FIRe credit are removed. Words without a lemma (most attached pronouns) are neither taught nor counted, in coverage or in the i+1 choice.
5. **Unreviewed layers are labs.** The guest sample, Arabic Lab, offline pack, Ṣarf Forge, ayah syntax, Hausa cognates and the Ustādh tutor routes register only when `TEACHER_LABS=1`, which stays unset in production. The pack no longer carries glosses or `imlaei_text`, is `no-store`, and no longer claims a single licence, because `quran_words` rows do not record whether they came from the Quranic Arabic Corpus (GPL) or MAQAM (CC BY 4.0).
6. **The Learn tab keeps its lesson path.** Ayah Lessons appear beneath it and hide themselves if they cannot load.
7. **A lesson ends by reading the ayah back to the Malam** (the Hausa makaranta's fassara). The app first reads the ayah word by word, playing each word's recitation and showing its Quran Foundation gloss. The Learner then gives each word's meaning in Mushaf order from a tray of that ayah's own glosses. Glosses that read the same share one tile. A wrong tile is a slip: it is counted and never graded into Review, which keeps its one rating per lemma. Ayahs with fewer than two glossed words, only one distinct meaning, or more than 12 glossed words are not read back.
8. **The slate (lawḥ, allo).** An ayah read back is written on the Learner's slate (`learner_slate`, one row per Learner and ayah, RLS by `is_my_learner`, so siblings on one device never share one). From the next day the Learn feed offers the oldest unwashed ayah to read back from memory. A clean reading washes it; a slip keeps it. The slate is offered, never required, and blocks nothing. `POST /teacher/slate` takes a required `request_id` and replays idempotently.

## Consequences

- ADR 0007's offline morphology packs are paused until rows record their dataset and Quran Foundation's terms for offline glosses are confirmed.
- Hausa-only Learners see English glosses until a Hausa word-by-word source is chosen.
- Turning a lab on for Learners needs a named scholar's review of its content first, and its own ADR.
- `skill_progress` and FIRe tables remain in the database; dropping them is a later migration.
