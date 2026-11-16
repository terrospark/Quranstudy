# Round-up before launch

Date: 2026-11-16. Branch: feat/sand-redesign (PR #5). Owner asked (m01354) to finish the loose
ends and the next features before deploying. Three independent work packages (A, B, C) that touch
different files so they can be built in parallel.

## A. Tafsir languages and glossary (mobile/src/features/tafsir, server/src/content/tafsir.ts)
1. **Language choice** in the Tafsir reading-controls panel: English (default) · العربية · اردو.
   Persisted in the tafsir reading store. Each language keeps the Simple / Moderate / Detailed
   levels, mapped to Quran Foundation tafsir resources:
   - Arabic: Simple = 16 Tafsir Muyassar, Moderate = 91 Tafsir al-Sa'di, Detailed = 14 Ibn Kathir.
   - Urdu: look up the ids with GET /resources/tafsirs (server env, scope content.tafsirs.read);
     prefer Simple = a short Urdu tafsir if one exists, Moderate = Ma'arif al-Qur'an (Urdu),
     Detailed = Ibn Kathir (Urdu). If no short Urdu one exists, offer only Moderate and Detailed
     and hide Simple for Urdu.
   - Server: `GET /v1/content/tafsir/:level/:key?lang=en|ar|ur` (default en, unknown → 400).
     Cache key includes the language. The source title comes back as today.
   - Arabic and Urdu bodies render right-to-left: Arabic in the Quran-quote font only for Quran
     quotes and a readable Arabic text font for the commentary (use the existing Arabic UI font in
     mobile/src/theme; if none, AmiriQuran for both); Urdu in Noto Nastaliq Urdu (already bundled
     for IndoPak, see docs/CREDITS.md). Listen speaks with language 'ar' / 'ur' when the language
     is not English. The Arabic-quotes switch only applies to English.
   - The Translation | Tafsir tab under each ayah follows the chosen language.
2. **Glossary**: tap a key Islamic term in English tafsir text to see a one-line definition in a
   small popover. A static list in `mobile/src/features/tafsir/glossary.ts` of about 40 common
   terms (taqwa, ghayb, salah, zakah, sabr, shirk, tawhid, iman, kufr, nifaq, dhikr, du'a, hajj,
   umrah, sawm, ramadan, jihad, fitnah, hidayah, rahmah, akhirah, dunya, jannah, jahannam,
   tawbah, ihsan, sunnah, hadith, fiqh, ummah, qiblah, wudu, halal, haram, riba, sadaqah, ayah,
   surah, mushaf, tafsir), each with accepted spellings (e.g. "taqwa", "taqwā", "Taqwa") and a
   plain, neutral one-sentence definition that every major school would accept. Match whole
   words only, case-insensitive, outside Arabic runs; underline matched terms with a dotted
   underline. Each definition must be reviewed by a person before release (note this in the file).

## B. Word study (mobile/src/features/reader/WordSheet.tsx, practice word sheet, new screen)
1. **Word study screen** `/words/study?lemma=`: every occurrence of a lemma grouped by surah
   (section headers "2 · Al-Baqarah · 12"), each row shows the ayah key, the word in the Quran
   font and the ayah translation with the word's gloss bold if available; tap opens the reader at
   that ayah. Paged (FlashList). Server: extend `/v1/roots/lemma/:lemma` or add
   `/v1/roots/lemma/:lemma/occurrences?cursor=` returning { chapter, verse, location, word,
   translation? }.
   Open it from "See all N ›" in the word sheet's Same-word section (reader and practice).
2. **Add to practice**: a button in the reader word sheet, "Add to practice" / "In practice ✓".
   Server `POST /learners/:id/vocab/words/:lemma/start` sets state 'learning', due today, streak
   0, example = the tapped location, only if no row exists (idempotent; returns the state).
   The word sheet reads the current state from the vocab words endpoint or a new
   `GET /learners/:id/vocab/words/:lemma`. Invalidate vocab queries after adding.

## C. Loose ends
1. Tests for the tafsir top-bar button (ReaderHeader and ReaderHeaderSwift) and the ayah-menu
   Tafsir item (AyahActions): both open /reader/tafsir with the right key.
2. Word search: remove the exact-match-only rule in server/src/progress/vocab.ts so a search
   always returns every gloss and lemma match; an exact lemma match sorts first.
3. Dependencies: run `npx expo install --check` in mobile/, update every package it lists to the
   SDK-58 expected version with `npx expo install --fix`, then fix anything that breaks. No major
   upgrades beyond what Expo expects.
