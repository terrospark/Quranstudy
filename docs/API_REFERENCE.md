# Jariya Server API Reference

Base URL (local): `http://localhost:3000` (or `3001`)  
Authentication: `Authorization: Bearer <supabase-jwt-or-child-device-token>`  
Error format: `{ "error": { "code": "<snake_case>", "message": "<human readable>" } }`

---

## 1. Health & Public Content

Public read endpoints (`/v1/content/*`, `/v1/search`, `/v1/roots/*`) use a dedicated higher rate-limit bucket (`5× RATE_LIMIT_PER_MINUTE`) and return `Cache-Control: public` headers where permitted by upstream terms (≤ 7 days for Quran Foundation content).

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | None | Liveness probe and service status |
| `GET` | `/v1/content/chapters` | None | List all 114 surahs with names, verse counts, and revelation places |
| `GET` | `/v1/content/verses` | None | Fetch verses by chapter or Mushaf page with Uthmani/IndoPak words, glyphs, and selected translation |
| `GET` | `/v1/content/translations` | None | List available Quran Foundation translations |
| `GET` | `/v1/content/reciters` | None | List combined reciters (Quran Foundation, AlQuranCloud, mp3quran.net) with attribution metadata |
| `GET` | `/v1/content/audio` | None | Fetch ayah-level or timed whole-surah audio URLs for a reciter and chapter |
| `GET` | `/v1/content/tafsir` | None | Fetch Quran Foundation tafsir for an ayah |
| `GET` | `/v1/search` | None | Search Quran translations via Quran Foundation search API |
| `GET` | `/v1/roots/:root` | None | Fetch Arabic root meaning and all Quranic occurrences grouped by form (Quranic Arabic Corpus) |
| `GET` | `/v1/reflections/today` | None | Curated daily reflection ayah |
| `GET` | `/v1/lessons` | None | Public Qaida lesson catalog |
| `GET` | `/v1/grammar/topics` | None | Public Grammar Topics and Rule Cards |
| `GET` | `/v1/quran-lessons/*` | None | Public Fātiḥah Journey / Ayah Lesson structure |

---

## 2. Accounts, Parental Consent & Learners

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/v1/me` | Bearer | Active Account, all accessible Learners, and consent status |
| `POST` | `/v1/account/setup` | Bearer (Adult) | Create initial Account + `self` Learner during onboarding |
| `POST` | `/v1/account/consent` | Bearer (Adult) | Initiate emailed parental consent under NDPA 2023 |
| `GET` | `/v1/consent/confirm` | Token query | Page opened from the consent email; shows a Confirm button (opening it changes nothing) |
| `POST` | `/v1/consent/confirm` | Token form field | The page's button: confirms parental consent |
| `DELETE` | `/v1/account/consent` | Bearer (Adult) | Withdraw parental consent (immediately deletes all child Learners) |
| `GET` | `/v1/account/export` | Bearer (Adult) | Export all Account and Learner data as JSON |
| `DELETE` | `/v1/account` | Bearer (Adult) | Permanently delete Account and all associated data |
| `POST` | `/v1/learners` | Bearer (Adult) | Add a child Learner (requires confirmed parental consent) |
| `PATCH` | `/v1/learners/:id` | Bearer (Adult) | Update Learner nickname, goal, Interface Language, or settings |
| `DELETE` | `/v1/learners/:id` | Bearer (Adult) | Delete a child Learner |

---

## 3. Progress, Daily Portion, Hifz, Practice & Review

All routes are scoped to a Learner owned by the authenticated Account (or the paired Child Device's Learner).

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/v1/learners/:id/daily-portion` | Bearer | Current Daily Portion status, Khatmah Target, streak, and 7-day history |
| `PUT` | `/v1/learners/:id/daily-portion/settings` | Bearer | Update Daily Portion amount (ayat/pages/minutes), Khatmah Target, or timezone |
| `POST` | `/v1/learners/:id/daily-portion/read` | Bearer | Record read ayat/pages and update Reading Position & Khatmah ring |
| `GET` | `/v1/learners/:id/bookmarks` | Bearer | List saved Bookmarks and groups |
| `POST` | `/v1/learners/:id/bookmarks` | Bearer | Create or update a Bookmark |
| `DELETE` | `/v1/learners/:id/bookmarks/:bookmarkId` | Bearer | Remove a Bookmark |
| `GET` | `/v1/learners/:id/hifz` | Bearer | Memorized/learning ayahs by surah and juz (Quran sky) |
| `POST` | `/v1/learners/:id/hifz` | Bearer | Mark ayat as learning or memorized |
| `GET` | `/v1/learners/:id/review` | Bearer | Unified Review queue (Hifz ayahs + vocabulary words + Grammar Items) |
| `POST` | `/v1/learners/:id/review` | Bearer | Submit a Review outcome (`remembered` / `struggled`) to reschedule next due date |
| `GET` | `/v1/learners/:id/vocab/*` | Bearer | Vocabulary mastery summary, quiz generation, and answer submission |
| `GET` | `/v1/learners/:id/quran-lessons/*` | Bearer | Ayah Lesson progress, Read-back completion, and personal Slate |
| `POST` | `/v1/batch` | Bearer | Batched read endpoint (counts as one rate-limit unit) |

---

## 4. Child Device Pairing & Quran Lock (Android)

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/v1/learners/:id/pairing` | Bearer (Parent) | Generate a one-time QR Pairing token for a Child Device |
| `POST` | `/v1/child/pair` | Pairing Token | Redeem QR token and issue a Child Device token |
| `DELETE` | `/v1/learners/:id/devices/:deviceId` | Bearer (Parent) | Immediately revoke a paired Child Device |
| `GET` | `/v1/learners/:id/quran-lock` | Bearer (Parent/Child) | Get Quran Lock state, Lock Start Time, Allowlist, and active Parent Override |
| `PUT` | `/v1/learners/:id/quran-lock` | Bearer (Parent) | Enable/disable Quran Lock, set Lock Start Time and Allowlist |
| `POST` | `/v1/learners/:id/quran-lock/override` | Bearer (Parent) | Grant a time-bounded, logged Parent Override |
| `POST` | `/v1/child/quran-lock/checkin` | Child Device | Periodic check-in (24h without check-in triggers Fail-open) |
| `POST` | `/v1/child/quran-lock/tamper` | Child Device | Report revoked safeguard (`usage_access_revoked`, `overlay_revoked`, `service_stopped`) |

---

## 5. Labs (Off in Production by Default)

Registered only when `TEACHER_LABS=1`:
- `/v1/teacher/*` — Classical Arabic Teacher Engine endpoints (ADR 0008 / 0009)
- `/v1/tutor/*` — Adult-only `Ustādh` grounded Q&A helper (never accessible to child Learners)
