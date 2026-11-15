# Jariya

A free Quran learning app by **Alameen Foundation** (Nigeria). Jariya is a *waqf*: free
forever, with no ads, no paywalls, and no user data ever sold.

See [`docs/PLAN.md`](docs/PLAN.md) for the architecture, data model, API and milestones.

## Repository layout

| Path | What |
|---|---|
| `app/` | Flutter app (iOS + Android), Riverpod, go_router |
| `server/` | Jariya API: Node 22 + TypeScript + Fastify. Holds **all** secrets. |
| `supabase/` | Postgres migrations, row-level-security policies and pgTAP tests |
| `docs/` | Plan, privacy policy draft, credits |

## Prerequisites

- Node.js 22+
- Flutter (stable channel) with Android Studio and/or Xcode
- [Supabase CLI](https://supabase.com/docs/guides/cli) and Docker (for the local database)
- Quran Foundation API client credentials (from https://api-docs.quran.foundation)

## Setup

```bash
# 1. Database (local Supabase)
supabase start            # prints the local anon + service_role keys
supabase db reset         # applies supabase/migrations
./supabase/run-tests.sh postgresql://postgres:postgres@127.0.0.1:54322/postgres  # RLS tests

# 2. Server
cd server
cp .env.example .env      # fill in QF + Supabase values
npm install
npm run dev               # http://localhost:3000/health
npm test                  # unit tests; set TEST_DATABASE_URL to also run DB integration tests
npm run test:live         # optional: real Quran Foundation API (needs credentials)

# 3. App
cd ../app
cp .env.example .env      # public values only
flutter pub get
flutter run --dart-define-from-file=.env
flutter test
```

The Android emulator reaches your computer at `10.0.2.2`. The iOS simulator uses `localhost`.

## What's in Phase 1

| Feature | Where |
|---|---|
| Onboarding (age group, level, goal), parent accounts, emailed parental consent, child profiles | `app/lib/features/onboarding`, `features/account`, `server/src/account` |
| Quran reader (**Read** tab): verse-by-verse and Mushaf page views, translations, RTL Uthmani text | `app/lib/features/reader`, `server/src/content` |
| Recitation: reciter choice, repeat an ayah or range, loop, slow playback | `app/lib/features/audio` |
| Word-by-word: tap a word for meaning, transliteration and audio | `app/lib/features/reader/ui/word_sheet.dart` |
| **Today** tab: daily wird with gentle on-device reminders and forgiving streaks | `app/lib/features/wird`, `server/src/progress` |
| **Memorize** tab: Quran sky, memorization tracker with revision schedule, progress by surah and juz | `app/lib/features/hifz`, `server/src/progress` |
| Qaida lessons (placeholder content, audio slots) | `server/content/qaida.json`, `app/lib/features/lessons` |
| **Family** tab and child mode (audio first, stars and badges, parent gate) | `app/lib/features/kids` |
| Support Jariya, settings, data export/deletion, credits, privacy policy | `app/lib/features/info` |

## Configuration you must provide

- **Quran Foundation** client id/secret in `server/.env` (`QF_SCOPE_MODE=granular` if your
  credentials were issued with `content.*.read` scopes instead of `content`).
- **Supabase** project: run the migrations in `supabase/migrations`, then set `DATABASE_URL`,
  `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` on the server and the URL + anon key in the app.
- **SMTP** (`SMTP_URL`, `EMAIL_FROM`) for consent emails; in development emails are logged.
- `PUBLIC_BASE_URL`: the public URL of the server (used in consent links).
- **OpenRouter** (optional): `OPENROUTER_API_KEY` in `server/.env` turns on "Explain this word".
  Without it the server still starts and `/v1/words/*` answers 503 `explain_not_configured`.
  The feature needs the migration `supabase/migrations/20261115000001_word_explanations.sql`.
- `FOUNDATION_WEBSITE_URL` in the app `.env`.

## Placeholder content to replace

- `server/content/qaida.json`: lesson text and audio URLs (https only). Keep lesson ids stable.
- `app/assets/legal/privacy_policy.md` (mirrored in `docs/PRIVACY.md`): finalise with legal advice.
- Quran font: Amiri Quran (OFL) is bundled; KFGQPC Uthmanic Script HAFS can replace it
  (see `app/pubspec.yaml`).

## Rules we never break

- **Quran content** (text, translations, audio, word-by-word) comes only from the Quran
  Foundation Content APIs, through our server. The app never holds QF credentials.
- Cache Quran content for **at most 7 days**. Never bundle a Quran database in the app.
- **Never modify Quran text.** Never machine-translate anything Quranic.
- **No ad, analytics or tracking SDKs.** Collect the minimum: child profiles store only a
  nickname, age band and progress.
- **Never commit secrets.** Use `.env` files (git-ignored). CI runs gitleaks.

See [`CONTRIBUTING.md`](CONTRIBUTING.md).
