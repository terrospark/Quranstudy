# 0023. Bundled adhkar: Ḥiṣn al-Muslim

Date: 2026-12-15. Status: accepted. Narrows the "no Quran in code" rule for one bundled book; the
rule itself stands.

## Context

The owner wants the whole of Ḥiṣn al-Muslim (Fortress of the Muslim) in the app: the morning and
evening adhkar on Today and every chapter of the book readable offline. The book is devotional
Arabic (supplications from the Sunnah), not Quran, but sixteen of its items quote the Quran. The
Quran rules forbid typing, pasting or bundling Quran Arabic, and the stored repeat counts of the
source disagree with the book's own words in about fifteen places.

## Decision

- Devotional Arabic that is not Quran may be bundled in the app as text. The book's Arabic,
  transliteration and English are built from a hisnmuslim.com snapshot into
  `mobile/src/features/adhkar/hisn.generated.ts` by `mobile/scripts/build-hisn.ts`. The snapshot is
  never committed; the build records its fetch date and hash.
- Quran inside the book is never bundled. It is stored only as a verse reference (surah, ayah range
  and, for part of an ayah, word positions) or as "read these surahs", and drawn from QF at run time
  like any other Quran in the app. The build checks every reference against the QF words served by
  the Jariya API and fails on any difference; the words are compared in memory and never written.
- Only the book's `﴿…﴾` spans count as Quran (owner, 2026-12-15). Quranic wording a supplication
  uses without the marks stays part of the supplication's text. A text part with `﴿` or `﴾` left in
  it fails the build.
- The book's words win over the stored counts: where the text states a count ("seven times",
  "thirty-three times"), that count is used (`mobile/scripts/hisn/count-overrides.json`, each with
  the source words it rests on). Where the words are ambiguous the stored count stays and the reason
  is written down (`count-reviewed.json`). The build fails on a stated count that is in neither file.
- No audio this round.

## Consequences

- The bundled Arabic must never look like Mushaf text: it uses the normal Arabic UI font, and the
  Quran parts render through `MushafAyah` like the rest of the app.
- Changing the source means rerunning `npm run gen:hisn -- <snapshotDir> --verify-quran <apiBase>`
  in `mobile/`; a mapping or count that no longer fits the source fails the build instead of
  shipping quietly.
- The source's English for Quran-only items is a translation of the Quran that is not QF's, so it is
  dropped; Quran parts take their translation and transliteration from QF.
