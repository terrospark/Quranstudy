# Feature gaps: Jariya vs the apps on quran.com/apps (2026-12-04)

Sources: public store listings, websites and docs, plus the open-source Quran.com repos.
No closed-source app was decompiled. Jariya's side comes from reading the code, not from running the app.
Features can be re-implemented freely; code, art and wording can't be copied (see "Licences").

Sizes: S = days, M = 1–2 weeks, L = several weeks.

## Ranked gap list

| # | Feature | Who has it | Jariya today | Why it matters for Jariya | Size |
|---|---|---|---|---|---|
| 1 | **Hide-and-reveal hifz test**: hide words or ayahs in the mushaf; reveal by tap, timer or recitation; hint when stuck; next-ayah and fill-the-blank quizzes | Iqra, Muhaffidh, AlKetab, QuranArena, Mehrab | Recite reveals words only on Android 13+ (off on iOS); no tap-to-reveal mode | Core of memorisation; tap mode works on every device and in Expo Go | M |
| 2 | **Daily portion and review reminders** | Tasmi, Iqra and most others | Prayer-time notifications only | Cheap, and the biggest driver of habit; ties into the prayer-time reminder idea | S |
| 3 | **Guided memorisation methods**: 3x3, Kuttab (5 ayahs, 3 repeats each, then chain), 6446 with a resume counter; weekday plans | Tasmi, AlKetab | FSRS review and hifz target, no guided "learn new" flow | Children need a step-by-step method, not just a review queue | M |
| 4 | **Quran ID sign-in and sync** (bookmarks, collections, notes, reading sessions, goals, streaks) | Tasmi, AlKetab, Iqra, Tazkiya, Quran Link, QuranPortal | Supabase OTP; bookmarks local only; no Quran ID | Fixes cross-device bookmarks; **required** for a browsable listing (see below) | L |
| 5 | **Offline audio download** per surah or reciter | Quran Audio, Iqra, Quran Android | Caches only what has played | Data is costly for many Hausa-speaking families | M |
| 6 | **Teacher and class mode**: assignments (new, revision, old review), pass/fail, mistakes tapped onto words, history, daily or weekly summary for parents | QuranPortal, QuranLingo (schools) | Family built but hidden; no teacher role | Maktab and tsangaya use is a natural fit; extends Family; covers the "parent weekly summary" idea | L |
| 7 | **Reflect, question, act cards**: one reflection, one question, one small action, space to answer | Altadabbur, Maani (Daily Ayah) | reflections.json is placeholder | A format for the already-approved real reflections content | S–M + content |
| 8 | **Personal notes** on an ayah or word, optionally posted to QuranReflect | AlKetab, Quran iOS, Quran.com web, Qurannotate | None | Study depth; syncs through Quran ID `note` scope | M |
| 9 | **Search** (approved plan) | All readers | Built but hidden | QF search API needs **manual production approval**: request it early | M |
| 10 | **Add to my words** (approved plan) | Quran Link, QuranLingo | Planned | — | S–M |
| 11 | **Second Hausa translation** (Gumi, QF id 32) | — | Only id 115 | Quick win for the core audience | S |
| 12 | **Gentle progress visuals**: 114-cell "Quran in my heart" map, weekday plan view | Mehrab, Tasmi | Quran sky and Khatmah ring exist | Extend what exists; keep it non-competitive for children | S |
| 13 | **Recitation strictness and teacher mode**: stop at a mistake, play the correct word, wait | AlKetab, Mehrab | Recite is partial, dev build only | Big value, but blocked on dev build and iOS recognition | L |
| 14 | **Share an ayah as a video** | Quran Audio, Quran.com MediaMaker | Image share card only | Nice to have | M |
| 15 | **Audio tafsir in Hausa**, synced to the text | ReadTafsir (Arabic) | None | Unique to Jariya, but needs recorded content | L + content |

Not recommended now:
- AI chat or tafsir: QF rules forbid rewriting Quran, translation or tafsir text, and it is risky with children.
- Live tutor calls and multiplayer: these need a service and moderation.
- Family leaderboards: QF rules discourage rankings that pressure users.

## Getting listed on quran.com/apps
- Register at dev-console.quran.foundation, request production scopes, then fill in the Connected Apps tab.
  - Listing: title up to 40 characters, description up to 160, icon at least 512px.
  - Run "Check readiness", then submit. QF acknowledges within 5 business days and reviews in about 3 weeks.
- Levels:
  - **Integrated:** not listed.
  - **Verified:** appears in search only.
  - **Vision-Aligned:** browsable; requires Quran ID.
  - **Transformational:** high visibility; Quran ID must be the only sign-in.
  - Featured is an editorial choice.
- Rules:
  - Attribute QF and each translation.
  - Offline content must re-sync at least every 7 days.
  - No hasanat counters, and no streaks or badges that imply spiritual rank.
  - Label AI output and give real citations.
- Quran ID is OAuth2 Authorization Code with PKCE. Scopes: `bookmark collection note reading_session preference goal streak offline_access`.
- Open question: what Quran ID means for child profiles and consent.

## Licences (open-source Quran.com apps)
- **quran_android (GPL-3):** ideas only. Copying its code would force Jariya to be GPL-3.
- **quran-ios (Apache-2.0):** code reusable with notices kept. Its modules (AdvancedAudioOptions, Notes, WordPointer, QuranPages) are good reference designs.
- **quran.com-frontend-next (archived; "MIT" in package.json, but no LICENSE file):** treat as reference only unless QF confirms. Has reading goals, streaks, learning plans with quizzes, collections, and notes posted to QuranReflect.
- **Content** (mushaf images, translations, audio) has its own terms, separate from the code licences.
