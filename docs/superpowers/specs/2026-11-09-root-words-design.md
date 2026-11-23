# Jariya: root words

Status: written for review · 2026-11-09 · branch `feat/root-words` (built on `feat/river-polish`)

This builds on the stage 1, 2 and 2.5 specs. Every rule from those specs still applies:
- Expo Go only;
- the design tokens;
- contrast of 4.5:1 for text and 3:1 for UI;
- no spinners;
- Quran text never animates, blurs or glows;
- every screen has a retry card;
- Reduce Motion is respected;
- no "daily portion" in user-facing copy, and copy lives in `src/copy.ts`.

## 1. Why

Most Quran words come from a three-letter root. For example, ح م د (praise) gives *al-ḥamdu*, *Muḥammad* and *maḥmūd*. Seeing a word's root, and the other places that root appears, is one of the fastest ways to understand the Quran directly. The user asked for this feature and chose its scope:
- the root in the word sheet;
- a root page;
- a root of the day on Today.

## 2. Decisions

| Topic | Decision |
|---|---|
| Root data | Quranic Arabic Corpus morphology v0.4 (corpus.quran.com). The user downloads it, which means accepting its GNU GPL licence. It is imported once into our database. The file is never modified, committed or shipped inside the app. |
| Meanings | Built from the word-by-word English translations Jariya already uses from Quran Foundation. The same import fetches them once and stores them. There is no separate dictionary. |
| Credit | About & credits gains "Root and grammar data: Quranic Arabic Corpus (corpus.quran.com), © Kais Dukes, GNU GPL", with a link. This is required by the corpus terms. |
| Where roots show | The existing word sheet. Tapping a word already plays it and opens the sheet, so no new gesture is needed. |
| Later | Lane's Lexicon or another Arabic dictionary, roots in memorization, and root quizzes. |

## 3. Data import (server)

**Schema** (new migration `supabase/migrations/20261110000001_word_roots.sql`, read-only to clients; RLS on, no policies):
- `quran_roots(root text primary key /* Arabic letters, e.g. 'حمد' */, root_bw text /* Buckwalter, e.g. 'Hmd' */, occurrences int, forms int)`
- `quran_words(location text primary key /* 'chapter:verse:position' */, chapter int, verse int, position int, root text references quran_roots null, lemma text null, pos text /* corpus tag of the stem segment */, form_label text /* e.g. 'noun', 'verb (form II)', 'active participle' */, gloss text null /* QF English word translation */)`, with an index on `(root, chapter, verse, position)`.

**Script:** `server/scripts/import-roots.ts`, run with `npx tsx --env-file=.env scripts/import-roots.ts <path-to-corpus-file>`.
1. Parse the corpus file. Lines look like `(1:2:1:2)\tHamodu\tN\tSTEM|POS:N|LEM:Hamod|ROOT:Hmd|M|NOM`.
   - Group segments by word (`chapter:verse:word`).
   - Take the root, lemma and stem POS from the segment that has `ROOT:`.
   - Words without a root (particles, pronouns, names such as اللّه in some tagging) get `root null`.
2. Convert Buckwalter to Arabic letters with a full, unit-tested table (including `'`, `>`, `<`, `&`, `}`, `|`, `{`, `` ` ``, `*`, `$`, `v`, `H`, `x`, `S`, `D`, `T`, `Z`, `E`, `g`, `p`, `Y`).
3. Map POS and verb form to a plain-English `form_label`:
   - N → noun;
   - V → verb, plus (form II) through (form X) when present;
   - ACT_PCPL → active participle;
   - PASS_PCPL → passive participle;
   - ADJ → adjective;
   - PN → proper noun;
   - VN → verbal noun.
   Other tags fall back to "word".
4. Fetch QF word translations chapter by chapter (114 requests, through the existing `QfContentClient` with the existing scopes). Store `gloss` keyed by the QF word `location`. Corpus word numbering matches QF word positions; QF `char_type_name: 'end'` markers are skipped.
5. Upsert in one transaction, so it is safe to re-run. Then recompute `quran_roots.occurrences` (word count) and `forms` (distinct lemma count).
6. Print a summary: words, roots, words with no gloss match. The script fails if more than 0.5% of the corpus words have no QF match, because that means the numbering is out of step.

Never run `supabase db reset`; apply with `supabase migration up`. The corpus file stays outside git; `.gitignore` gains `*.corpus.txt` and `quranic-corpus-morphology*`.

## 4. API (server, public, cached)

These routes sit under `/v1/roots`. They are public like content, rate-limited, and send `cache-control: public, max-age=86400`.

| Route | Returns |
|---|---|
| `GET /v1/roots/word/:location` | `{ location, root: { letters, occurrences, forms, meaning: string[] } \| null, lemma, formLabel, gloss }`. `meaning` is up to 4 distinct glosses for the root, most frequent first, lower-cased and trimmed, with bracketed parts like "(be)" removed. |
| `GET /v1/roots/:letters` | `{ letters, occurrences, meaning, forms: [{ lemma, formLabel, gloss, count, occurrences: [{ location, verseKey }] }] }`. Forms are sorted by count, and occurrences in Quran order. |
| `GET /v1/roots/of-the-day?chapter=N&date=YYYY-MM-DD` | `{ letters, meaning, words: [{ location, gloss, textUthmani? }] (3) }`. This is a deterministic pick: among roots in chapter N with at least 3 occurrences in the whole Quran, hash(date + chapter) chooses one. Without a chapter, the whole Quran is used. |

- An unknown location or root returns 404 `not_found`.
- A word with no root returns 200 with `root: null`.
- Arabic letters in the URL path are URI-encoded.
- Validation uses zod, like the other routes.

## 5. App

**Word sheet** (`src/features/reader/WordSheet.tsx`, extended): below the word, its meaning and the Play button, a **Root** section shows:
- the root letters, large and spaced (ح م د), in the Arabic UI font, never animated;
- "Root meaning: praise · praised · the Praiseworthy";
- "This word: noun", using `formLabel`;
- "Appears 68 times in 16 forms";
- a **See all** button that opens `/root/[letters]`.

States:
- no root: "This word has no root (it's a particle or a name)";
- loading: Shimmer;
- error: ErrorCard with retry, inside the sheet. The word part still shows.

**Ayah actions** (`AyahActions.tsx`): a new **Words and roots** row opens `/reader/ayah-words?key=`. This is a sheet listing each word of the ayah: the Arabic word, its gloss, and its root letters, or "—". Tapping a row opens that word's sheet.

**Root page** (`app/root/[letters].tsx`, a full-screen card stack page with Back above the title):
- header: the root letters, the meaning line, and "68 times · 16 forms";
- one section per form: lemma (Arabic), form label, gloss and count;
- under each form, its ayat as rows: the verse key, and the ayah's Arabic text with the root word highlighted by a static background tint;
- tapping a row opens `/reader/[chapter]?verse=N`.

Lists use FlashList with section headers as items. Ayah text comes from the existing verse cache (`useVerse`), fetched per visible row, with Shimmer rows while loading. Big roots (1,000+ occurrences) must scroll smoothly.

**Root of the day** (Today, below the "Your stream" card, above the memorize summary):
- a card titled "Root of the day", with the letters, the meaning and three words (Arabic + gloss);
- tapping it opens the root page;
- the chapter comes from the reader's saved Continue position, or none;
- the date is the device's local date;
- if the request fails, the card is hidden. Today already has an ErrorCard for its main data, and a missing extra card should not alarm.

**Data:** `src/api/roots.ts` holds `useWordRoot(location)`, `useRoot(letters)` and `useRootOfTheDay(chapter, date)`, all with `staleTime: Infinity` (content-like). Query keys start with `['roots', …]`.

**Copy** in `src/copy.ts`: `rootMeaning`, `thisWord`, `appearsTimes(n, forms)`, `noRoot`, `seeAll`, `wordsAndRoots`, `rootOfTheDay`.

**Credits:** `docs/CREDITS.md` gains the corpus line. Regenerate `content.ts` with `scripts/gen-content.mjs`.

## 6. Error handling

- The server has not imported the data yet (empty tables): the routes return 503 `roots_unavailable`. The word sheet hides the Root section, and Today hides the card. Nothing breaks before the user runs the import.
- Network errors: the word sheet and root page show an ErrorCard with retry.

## 7. Testing

**Server (vitest)**
- Buckwalter conversion: every letter, and a few known roots (`Hmd` → حمد, `ktb` → كتب, `>mn` → أمن).
- Corpus line parsing: a prefix + stem + suffix word, a word with no root, and a verb form.
- Import against a 3-ayah fixture file with a fake QF client: rows, counts, re-run safety and the mismatch guard.
- Routes: word, root, unknown → 404, no root → `root: null`, and of-the-day determinism (same date + chapter gives the same root; another date gives possibly another, using a fixture with several roots). Also 503 when the tables are empty.

**Mobile (jest)**
- The word sheet shows the root, meaning, form and count; "See all" navigates; the no-root text; the root error keeps the word visible; the 503 hides the section.
- The ayah words sheet lists words with roots and opens a word.
- The root page: header, form sections, a row opening the reader, and the highlight being static.
- The Today card shows and opens the root page, and is hidden on error.
- The copy scan stays green, and the credits contain "Quranic Arabic Corpus".

**On device:** Al-Fatiha words, a big root (e.g. قول), the dark and light themes, and large text.

## 8. Setup the user does

1. Download the morphology file from corpus.quran.com/download. Entering your email there means accepting the licence.
2. Save it outside the repo, then tell Claude the path. Claude runs the migration and the import.

## 9. Out of scope

- Arabic dictionaries (Lane's), root quizzes, and roots in memorization.
- Tafsir, which is designed separately and waits on Quran Foundation access.
- Hosting for testers.
