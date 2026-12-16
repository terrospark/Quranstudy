# Hisnul Muslim (Fortress of the Muslim) on Today — design

Date: 2026-12-15 · Branch: `feat/hisnul-muslim` · Status: approved by the owner 2026-12-15 ("go ahead", both open questions answered (a))

## Intent

The owner wants the whole of *Ḥiṣn al-Muslim* (Sa'id al-Qahtani), every chapter, in Jariya, reached from a
small card on the Today tab that opens the book when tapped. My reading of why: give Learners a reason to open
Today every day, morning, evening and after salah, not only on study days, next to the prayer card that is
already there.

## Goals

- All 132 chapters / ~267 adhkar of the book: Arabic, transliteration, English meaning, each dhikr's repeat count.
- A mini card on Today: shows the chapter that fits the time of day, with today's progress; tap opens it.
- A book screen: every chapter, searchable, favourites on top.
- A chapter screen: one dhikr after another, with a tap counter.
- Works offline (the book's own text); Quran passages load like the reader's.

## Non-goals (this round)

- Audio (the dataset has ~400 MP3s, 186 MB: never bundled; a later round serves them from the server).
- Reminders / notifications for morning and evening adhkar (later round).
- Hausa meaning, hadith references (not in the source).
- Flutter client (`app/`), server changes, an OS home-screen widget. "Widget" means a card on the Today tab.

## Anti-goals (a failure even if it works)

- Any Quran Arabic or Quran translation taken from the dataset (breaks the never-broken Quran rule in `CLAUDE.md`).
- Today pushing "Start reading" below the fold.
- Guilt mechanics: no streaks, red badges or "you missed your adhkar" lines. Progress resets quietly.
- Anything sent to the server or any tracking. Progress and favourites stay on the device.
- Adding hundreds of asset files (EAS OTA is already blocked at 1,000 assets).

## Source

Owner's choice: <https://github.com/YousefAsalya/Islamic-Pro-azkar-API> (MIT), pinned to commit
`d793023e3b69c91674023f692425950c8ebbb64d`. Its own `fetch_ar.py` copies the text from hisnmuslim.com's API
(`/api/{ar,en}/husn_{lang}.json` index + `/api/{lang}/{chapterId}.json`), but drops that API's transliteration.

Decision (my call): **build from hisnmuslim.com's own files**, the original the repo copied. The Arabic, English and
repeat counts are the same text; only the original carries transliteration (`LANGUAGE_ARABIC_TRANSLATED_TEXT`,
filled for 226 of 266 items; the rest are Quran-only or narration items). Fields per item:
`ID, ARABIC_TEXT, LANGUAGE_ARABIC_TRANSLATED_TEXT, TRANSLATED_TEXT, REPEAT, AUDIO`. A fetched snapshot is the
build input (never committed; script records the fetch date and a hash). Parsing needs a BOM strip and control-
character strip (chapter 126's title contains a raw newline).

Shape: 132 chapters, 266-267 items. **Chapter ids are hisnmuslim/dataset ids, not the book's numbers**: the book's
number is the audio filename suffix (`_NNN`), usually id + 1 (id 27 is book chapter 28). This doc uses ids.

Rights: the owner states the content is free to use (2026-12-15). Credit al-Qahtani, hisnmuslim.com and the
dataset repo (MIT notice) in `docs/CREDITS.md` and the in-app credits.

Transliteration: shown under the Arabic in a lighter style. The source writes ʿayn as `AA` (`AAala`); the build
converts `AA` → `ʿ` (and nothing else; a fixture test pins examples). For `quran` parts the transliteration comes
from QF word-by-word transliteration (the same response as the Mushaf words), never from hisnmuslim's text, so
mixed items' transliteration is hand-split like their Arabic and English.

## Approaches considered

1. **Bundle the text in the app (picked).** One generated JSON module imported into the JS bundle (~300 KB, 0
   extra assets). Opens offline, no server work. Cost: a text fix needs an OTA.
2. Serve it from the server (`/v1/adhkar`, like reflections). Fixes without an OTA, but needs a connection the
   first time and new server routes, tests and deploy. Not worth it for a fixed book.
3. Download a pack on first open. Most moving parts for no gain over 1.

## Quran passages (the rule that shapes the data)

16 items contain Quran (marked `﴿…﴾` in `ar.json`): chapter 27 items 1, 2; 28: 1, 2, 3, 12; 1: 4; 21: 1;
25: 5, 6; 26: 1; 40: 3; 95: 1; 96: 1; 117: 1; 118: 1. Examples: Ayat al-Kursi (2:255), the three Quls,
2:285-286, 3:190-200, 43:13-14 inside the riding du'a.

- Each item becomes an ordered list of **parts**: `{ kind: 'text', ar, en }` or `{ kind: 'quran', chapter, from, to }`.
- A hand-written mapping file (checked in) splits those 16 items: the du'a words stay as `text` parts (Arabic and
  English split by hand to match), the Quran is replaced by a verse range. A `quran` part never carries text.
- `quran` parts render with `useVerseRange(chapter, from, to)` (`mobile/src/api/queries.ts`) + `MushafAyah`
  (`mobile/src/features/teacher/MushafAyah.tsx`), meaning from QF translation 20 as in the reader. Loading/error
  states, never fallback text. 7-day cache comes from the existing persisted query cache.
- **Fragments** (my call): several items quote part of an ayah (21:1 → end of 23:14; 117:1 → end of 2:201;
  118:1 → opening of 2:158; 95:1, 96:1 → second half of 43:13, then 43:14). A `quran` part may therefore carry
  word positions: `{ kind: 'quran', chapter, from, to, fromWord?, toWord? }`. Only the recited words are drawn,
  a contiguous run in Mushaf order (never reordered or split inside a word), from the same QF words. QF meaning
  exists only per whole ayah, so under a fragment the screen shows the whole ayah's QF meaning labelled
  "Meaning of the whole ayah (2:201)". The dataset's English for Quran is never shown.
- An item that only *names* surahs to read (28:12, "recite as-Sajdah and al-Mulk") gets a "Read" link to the
  reader instead of rendering whole surahs.
- A test fails the build if any `﴿` or any `text` part matches Quran (no `﴿` left, and every `quran` part's
  range is a valid ayah range).
- **Only the book's own `﴿…﴾` marks count as Quran** (owner, 2026-12-15, option a). Du'a phrases that are
  also Quranic wording but are not marked by the book (e.g. the du'a of Yunus, «حسبنا الله ونعم الوكيل»,
  «إنا لله وإنا إليه راجعون») are said as du'a and stay `text` parts, drawn in the du'a face below, never
  the Mushaf look. The ADR records this boundary.
- Write an ADR (next number, 0023): bundled devotional Arabic that is not Quran is allowed; Quran inside it is
  only ever a verse reference.

## The Arabic face

Owner (2026-12-15): "use real arabic font". Du'a Arabic is drawn in **Scheherazade New**, the traditional
naskh the app already bundles for lesson Arabic (`AR` and `arLine()` in `mobile/src/features/grammar/arabicFace.ts`):
full vowel marks, printed-book look, no new asset, and its line metrics already solved for the iOS clipping
gotcha (`AR_LINE = 2.35`). Not the system font and not Noto Kufi (that stays the interface face). It never
looks like Mushaf text: Quran parts are always `MushafAyah` (QCF V2 page font) inside their own framed panel
with a "Quran · 2:255" label, so the two can never be confused.

## Repeat counts

Owner (2026-12-15, option a): **the book's words win over the stored `REPEAT`.** 14 items say a number in their
text that the field contradicts (e.g. 27:9 "seven times" stored 1; 28:8 33/33/34 stored 33; 25:4 33+33+33+1;
25:5 the Quls three times after Fajr and Maghrib). A checked-in override file lists each one with the source
words that justify it; the build applies it and a test fails if an override's item or justification text is not
found. A count is either a number or **steps** (`[33, 33, 34]`): the counter fills one step, then the next,
showing "step 2 of 3"; no new Arabic or English labels are written for steps. Time-dependent counts (25:5: 1
normally, 3 after Fajr and Maghrib) take the after-salah slot into account. The list goes to the owner/a teacher
to check before release.

## Data pipeline

- A script (checked in, e.g. `mobile/scripts/build-hisn.ts`) reads the hisnmuslim.com snapshot (Arabic and
  English chapter files, from a path given on the command line; never committed), applies the Quran mapping and
  the count overrides, and writes
  `mobile/src/features/adhkar/hisn.generated.ts` (or `.json`). Output shape per chapter:
  `{ id, titleAr, titleEn, items: [{ id, count, parts }] }`. Strip the dataset's stray whitespace and the
  `((…))` wrapping quotes only where they wrap the whole item (builder's call; keep a test fixture of before/after).
- Chapter order follows the book's own numbering (dataset `filename` suffix `_NNN`), not the array order.

## What the Learner sees

### Today card (`AdhkarCard`, RN + `AdhkarSwift` for `TodaySwift`)

Placed directly under the portion hero (`PortionHero` / `GuestPortionHero`) in both `TodayNative`
(`mobile/app/(tabs)/today.tsx`) and `TodaySwift` (`mobile/src/screens/today/TodaySwift.tsx`). Shown to guests too.

```
┌ حصن المسلم · Fortress of the Muslim ───┐
│ ☀ Morning adhkar · 4 of 26           › │
└────────────────────────────────────────┘
```

Morning and evening (my call): chapter 27 is one combined chapter. In the `morning` slot hide the evening-only
item (27:23); in `evening` hide the morning-only items (27:20, 27:21). Items written in morning wording with the
book's bracketed evening line («[وإذا أمسى قال: …]») are shown as the book writes them in both slots; no new
wording or translation is written. The card's N is the slot's filtered item count.

Which chapter it suggests, from `usePrayerData()` (`mobile/src/features/prayer/usePrayerData.ts`):

1. Within 15 min after any of the five prayer times → "After salah" (chapter 25), slot = that prayer
   (`fajr`…`isha`), so it starts fresh after each salah.
2. Fajr until Dhuhr → "Morning adhkar" (chapter 27, slot `morning`).
3. Asr until Isha → "Evening adhkar" (chapter 27, slot `evening`).
4. Isha until Fajr → "Before sleep" (chapter 28).
5. Otherwise (Dhuhr to Asr) → the last chapter opened, else "132 chapters" with no count.

The suggestion logic is a pure function `(times, now, lastOpened) → suggestion` with unit tests. When every dhikr
in the suggested slot is done, the line says so plainly ("Morning adhkar done") with a check, no celebration.
Tap opens the suggested chapter; a long press or the title opens the book (builder's call on the exact gesture).

### Book screen (`/adhkar`)

Large title "Fortress of the Muslim"; search field (matches English and Arabic titles; Arabic matching ignores
diacritics, allowed since this is not Quran); Favourites section, then all chapters in book order. Each row:
English title, Arabic title, item count. RN screen (like other pushed routes).

### Chapter screen (`/adhkar/[id]`)

One dhikr per page, swipe or auto-advance:
- Arabic (Scheherazade New), transliteration, then English meaning; Quran parts drawn from the Mushaf as above.
- A setting on the screen hides/shows transliteration (persisted; default shown).
- A big tap target showing `count` progress (e.g. "2 / 3"); each tap `haptics.select()`; at the count,
  `haptics.success()` and move to the next dhikr. Count 1 still needs a tap ("Done").
- Header: chapter title, "n of N", star to favourite. Reset button for the chapter.
- Arabic interface: Arabic only (no English meaning). Hausa interface: English meaning (no Hausa source yet).
- Accessibility: counter is a button labelled with the remaining count; respects reduce motion.

## State (device only)

A small persisted zustand store under `mobile/src/features/adhkar/` (follow existing prefs stores):
`favourites: number[]`, `lastOpened: number | null`, `progress: Record<key, Record<itemId, taps>>` where `key`
is `YYYY-MM-DD:chapter[:slot]` (chapter 27: `morning`/`evening`; chapter 25: `fajr`…`isha`; others no slot). Entries older than today
are dropped on load. Not synced, never sent to the server.

## Strings

UI strings (card lines, screen titles, buttons, a11y labels) go in `shared/strings` (`en`), then `npm run gen`
(ADR 0003). Chapter titles and dhikr text are content, from the generated data, not strings.

## Tests (required: app state + logic)

- Data: 132 chapters, item total pinned to the snapshot, ar/en/translit aligned, `AA`→`ʿ` fixture, every count ≥ 1, no `﴿` anywhere, every `quran` part a valid range.
- Suggestion function: each window boundary, the 15-min after-salah rule, the fallback.
- Store: tap counting, slot keys, daily drop, favourites.
- Card + screens: render tests (jest-expo), guest included; Quran parts render `MushafAyah` (mocked query).
- `shared`: `npm run check && npm test` after adding strings.

## Left to the builder

Exact file names, the card's look within the existing Today card style, swipe vs list on the chapter screen,
the gesture that opens the whole book from the card, the whitespace cleaning rules. Owner asked for it to be
creative: the look gets a frontend-design pass (a printed-book feel for the chapter page, a counter that fills
like beads) within the existing theme tokens.

## After this round

Audio from the server (one file per dhikr, streamed and cached), morning/evening reminders via the existing
reminder system, Hausa meaning, hisnmuslim.com permission recorded in `docs/CREDITS.md`.
