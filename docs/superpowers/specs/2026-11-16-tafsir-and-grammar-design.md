# Tafsir per ayah and fuller word grammar

Date: 2026-11-16. Branch: feat/sand-redesign. Approved by the owner on 2026-11-16.

## 1. Tafsir

### Source
Quran Foundation Content API, through the Jariya server. The client-credentials token needs the
`content.tafsirs.read` scope added to `scopeFor('granular')` in `server/src/qf/scopes.ts`.

| Level | Resource id | Tafsir |
|---|---|---|
| Simple | 817 | Tazkirul Quran (Wahiduddin Khan) |
| Moderate | 168 | Ma'arif al-Qur'an (Mufti Muhammad Shafi) |
| Detailed | 169 | Tafsir Ibn Kathir (abridged) |

English only for now. Arabic (Muyassar 16, Sa'di 91, Ibn Kathir 14) is a later option.

### Server
`GET /v1/content/tafsir/:level/:verseKey` (`level` = simple | moderate | detailed) calls
`/tafsirs/{id}/by_ayah/{key}` and returns
`{ level, resourceId, source, verseKey, covers: string[] /* sorted ayah keys */, html }`.
The HTML is sanitised server-side to a small allowlist (p, br, b/strong, i/em, h1–h4, span with
lang/class for Arabic, sup, ol/ul/li, blockquote); everything else is dropped to text.
Cached like other content routes (tafsir text does not change; long TTL).

### Mobile
- **Tafsir sheet** `/reader/tafsir?key=2:3&level=simple` (spec 2026-11-11 §6.3): large sheet, title
  "Tafsir", previous/next ayah, segmented Simple / Moderate / Detailed, source name, ayah reference
  ("Ayah 2:3", or "Ayahs 2:2–5" when the passage covers several), body in the reading serif, Arabic
  runs in the Quran font, right to left. Previous/next steps past the whole covered range.
- **Top bar icon**: a new `tafsir` icon button in `ReaderHeader` opens the sheet for the ayah
  currently on screen (the followed / topmost visible ayah).
- **Tab under each ayah**: each ayah tile shows a small `Translation | Tafsir` tab. Tafsir shows the
  Simple tafsir inline (loaded on demand) with "Read more ›" opening the sheet at Moderate. A passage
  shown for a group is shown once, on its first ayah; later ayahs in the group say
  "Explained with ayah 2:2 ›". The tab choice is per ayah and not persisted.
- **Ayah menu**: a "Tafsir" item in `AyahActions` opens the sheet.
- Text is shown unchanged with its source named. No model, no summary.

## 2. Word grammar

All from the Quranic Arabic Corpus file already imported (`server/src/roots/corpus.ts`).

- **Grammar line** in the word sheet: part of speech, verb form, aspect, person/gender/number, mood,
  voice, case, state — e.g. "Verb · Form II · imperfect · 3rd person masculine plural · indicative".
  Parsed from the corpus feature tags (see quran-mcp `lib/morphology/pos_tag_parser.py` for the
  tag vocabulary; Jariya writes its own parser).
- **Related by lemma**: other occurrences of the same lemma, beside the existing related-by-root list.
- **Verb paradigm**: for verbs, a table of every attested form of that lemma in the Qur'an
  (aspect × person/gender/number), each cell with its count and tappable to its occurrences.
