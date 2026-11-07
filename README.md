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
npm test

# 3. App
cd ../app
cp .env.example .env      # public values only
flutter pub get
flutter run --dart-define-from-file=.env
flutter test
```

The Android emulator reaches your computer at `10.0.2.2`. The iOS simulator uses `localhost`.

## Rules we never break

- **Quran content** (text, translations, audio, word-by-word) comes only from the Quran
  Foundation Content APIs, through our server. The app never holds QF credentials.
- Cache Quran content for **at most 7 days**. Never bundle a Quran database in the app.
- **Never modify Quran text.** Never machine-translate anything Quranic.
- **No ad, analytics or tracking SDKs.** Collect the minimum: child profiles store only a
  nickname, age band and progress.
- **Never commit secrets.** Use `.env` files (git-ignored). CI runs gitleaks.

See [`CONTRIBUTING.md`](CONTRIBUTING.md).
