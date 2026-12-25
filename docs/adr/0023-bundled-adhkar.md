# 0023. Bundled adhkar: Ḥiṣn al-Muslim

Date: 2026-12-15. Status: accepted. Narrows the "no Quran in code" rule for one bundled book; the
rule itself stands.

## Context

The owner wants the whole of Ḥiṣn al-Muslim (Fortress of the Muslim) in the app: the morning and
evening adhkar on Today and every chapter of the book readable offline. The book is devotional
Arabic (supplications from the Sunnah), not Quran, but sixteen of its items quote the Quran. The
Quran rules forbid typing, pasting or bundling Quran Arabic, and the stored repeat counts of the
source disagree with the book's own words in 21 items: 14 take the book's stated count
(`count-overrides.json`) and 7 keep the stored count after review (`count-reviewed.json`).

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
- One exception to the rule above: the basmala the book writes before each surah it recites
  (al-Ikhlas, al-Falaq and an-Nas in items 25:5, 27:2 and 28:1, nine in all) is Quran wording, so it
  is never kept as text (ruling R17, 2026-12-16). `quran-map.json` writes it as a `{ "kind": "basmala" }`
  part, which carries no Arabic and must come right before the first ayah of a surah. The app draws
  it exactly as the reader draws a surah's basmala (`useMushafBasmala` in
  `mobile/src/features/reader/useMushafBasmala.ts`: 1:1's four glyphs in the page 1 QCF font,
  fetched like every page font; until it is on the phone, the reader's own stand-in in the
  `UthmanicHafs` face), inside the frame of the surah it opens, so it reads as Mushaf, not du'a. The
  build fails on any text part that holds the basmala, and a test checks the bundle for it. The
  ta'awwudh before Ayat al-Kursi (27:1) is not Quran wording and stays text.
- The book's words win over the stored counts: where the text states a count ("seven times",
  "thirty-three times"), that count is used (`mobile/scripts/hisn/count-overrides.json`, each with
  the source words it rests on). Where the words are ambiguous the stored count stays and the reason
  is written down (`count-reviewed.json`). The build fails on a stated count that is in neither file.
- The book's words also decide when an item is shown (`mobile/scripts/hisn/item-slots.json`, each
  with the Arabic it rests on). In the morning and evening chapter, three items are for the morning
  only and one for the evening only. In the after-salah chapter, the ten tahlils are for Fajr and
  Maghrib and the last du'a is for Fajr. Opened with no time of day, a chapter shows every item.
- A transliteration the source got wrong is not shown (`translit-dropped.json`, with the reason):
  35:4 holds the English of 35:3, and 27:3 transliterates the evening wording under the morning
  Arabic. The build fails if the source's field changes, so the entry gets rechecked.
- The source writes ʿayn as `AA`. The build writes `ʿ`, and gives a Companion's name its capital
  back (ʿAishah, ʿUmar, Al-ʿAs).
- A few words in the source's English are respelled to match the rest of the app (`fixEnglish`):
  Surah, the prayers' names (Dhuhr, Asr, Isha), Ayat al-Kursi and Allah. The transliteration is
  the du'a's sounds and is never respelled, nor are words to be said aloud inside the English.
- In 25:5 the note on how often to recite the three surahs is moved above them. The source gives
  that note in English only, so it is the one text part with no Arabic.
- No audio this round.

## Consequences

- The bundled Arabic must never look like Mushaf text: it uses the normal Arabic UI font, and the
  Quran parts render through `MushafAyah` like the rest of the app.
- Changing the source means rerunning `npm run gen:hisn -- <snapshotDir> --verify-quran <apiBase>`
  in `mobile/`; a mapping or count that no longer fits the source fails the build instead of
  shipping quietly.
- The source's English for Quran-only items is a translation of the Quran that is not QF's, so it is
  dropped; Quran parts take their translation and transliteration from QF.

## Update 2026-12-21

The reading screen (`mobile/app/adhkar/[id].tsx`) changed in how a chapter is opened and finished;
nothing about the bundled text or its sources did.

- **Chapter 27 opened without a slot** (from the book, or any link that names none) no longer
  shows the whole chapter. It opens on the half the clock says, from the day's own prayer times
  (`slotByClock` in `logic.ts`: evening from Asr until the next Fajr, morning from Fajr to Asr; with
  no times, evening from 15:00 until 04:00), with a Morning | Evening | All choice under the header.
  Morning and Evening are the same pages and the same progress key as the slot route parameter
  (`progressKey(day, 27, 'morning' | 'evening')`), so they count with the Today card. All is the
  whole chapter under `progressKey(day, 27, null)`, as the book's own list counts it; it is asked for
  with `slot=all`. The choice is written to the URL (`router.setParams`).
- **A closing leaf** ends every chapter once all of its visible adhkar are done: a page after the
  last dhikr that names what was finished, with "Back to Today", "Open the book" and "Read again".
  It shows no score or streak; reading alone completes the chapter (ADR 0006).
- **Counters**: a long press takes one count back (and "Start again" can be undone for five
  seconds); a dhikr said once has a compact bar instead of the ring. Counts do not change, and the
  counts stay on the device as before.

## Update 2026-12-24

The book has its own two Arabic faces (owner, 2026-12-24), in place of the Arabic UI font named under
Consequences (`mobile/src/features/adhkar/bookFace.ts`):

- **Title**: Reem Kufi Bold, a carved Kufi, for the words "حصن المسلم" only.
- **Adhkar and chapter names**: Noto Naskh Arabic Medium.

The rule itself is unchanged: bundled Arabic must never look like Mushaf text. Scheherazade New, used
before, is also a face the reader offers for its Naskh and Modern spelling Quran scripts, so this
change moves the adhkar further from Quran text. The ayat the book quotes are still fetched by verse
reference and drawn from the Mushaf, never in either face. The bundled text did not change.
