# Self-hosting Quran Foundation content: findings (2026-12-04)

## Headline
QF's **Content Sync** is the sanctioned offline route: a local copy on our backend or the device, re-synced at least
every 7 days when online. It covers quran_core, mushafs (page maps and word positions), translations, word-by-word,
tafsirs, recitations, chapter_recitations and articles. QF's terms also allow bundling its fonts in the app, as long as
we keep an active Developer Console account and credit QF. **ADR 0004 (no full offline pack) is out of date.**
- https://api-docs.quran.foundation/legal/developer-terms/
- https://api-docs.quran.foundation/docs/tutorials/content-sync/getting-started/

## What Jariya uses from QF today
- Login token: server/src/qf/tokenProvider.ts and scopes.ts (quran, tafsirs, translations, audio, metadata)
- Content: server/src/qf/contentClient.ts (content/api/v4), routes in server/src/content/routes.ts.
  Covers verses, words, layout, translations (Hausa 115), chapters, juzs, recitations, segments, and tafsirs 817/168/169/16/91/14.
- Search: server/src/search/index.ts uses @quranjs. When the search scope is refused it falls back to the
  **unauthenticated api.quran.com** search, which is likely not an approved endpoint. Remove it.
- Audio: verses.quran.com (QF content; don't rehost it). Fonts: QCF V2 p1–p604 in mobile/src/features/reader/qcfFont.ts.

## Licence verdicts by source
| Data | Source | Verdict |
|---|---|---|
| Arabic text | Tanzil | OK: CC BY 3.0, verbatim copy only, credit Tanzil and link to tanzil.net |
| Layout + QCF glyph codes | QUL / quran.com-images | Needs permission: licence unstated, depends on KFGQPC fonts |
| QCF / UthmanicHafs fonts | KFGQPC | Needs written permission to self-host; bundling them under QF's terms is the simple route |
| Hausa Gumi | QuranEnc (hausa_gummi) | OK: no changes, credit, show version, keep updated |
| Classical tafsir (Arabic) | QUL / QuranEnc | Unverified |
| Modern English tafsir, word-by-word | — | Avoid self-hosting; keep on QF |
| Audio | EveryAyah, mp3quran | Stream with credit; don't rehost |
| Morphology | Quranic Arabic Corpus | GPLv3: the app ships under the GPL |
| Search | Our own Postgres FTS / pg_trgm | OK |

## Quran.com apps listing
Content must come from approved QF endpoints, or other sources with verifiable rights. Verified listing doesn't need
Quran ID, but those apps can only be found by search. Vision-Aligned needs Quran ID. Leaving QF costs us visibility,
not eligibility.

## Recommendation
1. Keep QF, move to Content Sync for an offline pack, bundle the QCF V2 fonts, and replace ADR 0004.
2. Self-host search in Postgres and drop the api.quran.com fallback.
3. Self-host only where it adds value: Tanzil text as a fallback, QuranEnc Hausa versions, our own timings.
4. Don't self-host KFGQPC fonts or layouts, modern tafsirs, or audio without written permission.

Unverified: size estimates (about 150 MB without audio), QUL licences for individual resources, digital rights for the tafsirs, mp3quran terms.
