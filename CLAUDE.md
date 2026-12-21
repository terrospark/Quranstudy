# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Jariya is a free Quran-learning app by Alameen Foundation (a *waqf*: no ads, no paywalls, no data sold). Read `docs/PLAN.md` for architecture, data model and API; `CONTEXT.md` is the domain glossary; `docs/adr/` records the binding decisions.

## Repository layout

| Path | What |
|---|---|
| `mobile/` | **Expo (React Native) client: the one that ships** (ADR 0005). New features are built here first. expo-router screens in `mobile/app/`, logic in `mobile/src/` (`api/`, `features/`, `state/`, `sync/`, `i18n/`, `theme/`), native modules in `mobile/modules/` (`quran-lock`, `jariya-recite`, `jariya-ui`) with config plugins in `mobile/plugins/` |
| `app/` | Flutter client (Riverpod, go_router). Kept, but behind Expo on features |
| `server/` | Jariya API: Node 22 + TypeScript (ESM) + Fastify. Holds **all** secrets |
| `supabase/` | Postgres migrations, RLS policies, SQL tests (`supabase/tests/database/*.test.sql`) |
| `shared/` | Single source of Interface Language strings (`shared/strings/*.json`, `protected-terms.json`) generated into both clients |
| `tools/recite/` | Python recitation pipeline (pytest) |

## Commands

```bash
# Server (cd server)
npm run dev                 # tsx watch, http://localhost:3000/health (mobile README uses port 3001)
npm run lint && npm run typecheck && npm test   # required before pushing
npx vitest run test/progress            # single dir/file
npx vitest run -t "name of test"        # single test by name
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres npm test  # also run DB integration tests (*.db.test.ts create throwaway DBs with migrations + RLS)
npm run test:live           # real Quran Foundation API, needs credentials

# Mobile (cd mobile)
npm start                   # Expo dev server on port 8082
npm run typecheck && npm run lint
npx jest path/to/file.test.ts           # single test file (jest-expo)
npm run ota:production      # EAS over-the-air update — outward-facing, confirm first

# Shared strings (cd shared)
npm run gen                 # regenerate client string catalogs (e.g. mobile/src/i18n/generated/catalog.ts)
npm run check && npm test   # CI fails if generated files are stale or a translation is invalid

# Flutter (cd app)
dart format lib test && flutter analyze && flutter test
flutter run --dart-define-from-file=.env

# Database
supabase start && supabase db reset
./supabase/run-tests.sh postgresql://postgres:postgres@127.0.0.1:54322/postgres
SHIM=1 ./supabase/run-tests.sh <plain-postgres-url>   # without Supabase: applies a shim + migrations first
```

The mobile Jest suite on main is not fully green; CI (`.github/workflows/ci-strings.yml`) only runs the i18n suites. Run the tests relevant to your change rather than expecting the whole suite to pass.

## Architecture

- **Clients talk only to the Jariya API**, never to Quran Foundation and (beyond Auth) not directly to Supabase. Supabase is used client-side for Auth only; the client sends the user's Supabase JWT to the server (`mobile/src/api/client.ts`), and the server forwards it to Postgres so **RLS decides access**. The service-role key is used only for consent confirmation and account deletion.
- **Server** (`server/src/app.ts` → `buildApp(deps)`): one folder per domain (`content`, `progress`, `account`, `child`, `quranLock`, `roots`, `grammar`, `vocab`, `search`, `lessons`, `quranLessons`, `reflections`, `batch`…), each exposing route plugins registered in `app.ts`. Dependencies are injected through `AppDeps`; a `null` dep (no QF credentials, no DB) makes those routes unavailable rather than crashing, which is how tests build partial apps. Tests live in `server/test/<domain>/` with helpers in `server/test/helpers/` (`testDb.ts`, `fakeFetch.ts`, `userDataApp.ts`).
- **Content proxy** (`/v1/content/*`): QF client-credentials token cached in memory; in-memory LRU response cache with TTL capped in code at 7 days (`CONTENT_CACHE_TTL_SECONDS`). A test asserts proxied Quran text is byte-identical to upstream.
- **Offline** (ADR 0004): no bundled/downloadable Quran database. The mobile query cache is persisted on device with fetch timestamps and anything older than 7 days is discarded; upcoming Daily Portions are prefetched (Wi-Fi by default).
- **Review** is scheduled by the server in two ways: Hifz ayat in Leitner boxes (`server/src/progress/revision.ts`, intervals 1/3/7/14/30/60 days), Practice items (words, Grammar Items, vocab records) with ts-fsrs in one queue (ADR 0002). Daily Portion completion is decided by the server: one chosen way (read, memorize or either) completes it (ADR 0006, amended by ADR 0028).
- **Strings and tokens** (ADR 0003): never hand-copy strings or hex values into a client; add them to `shared/` and regenerate. Protected terms (Khatmah, Hifz, ayah, surah…) come from a fixed per-language list.
- **Quran Lock** (ADR 0001): Android native module `mobile/modules/quran-lock` + `server/src/quranLock/`; fail-open after 24 h without check-in (`FAIL_OPEN_AFTER_MS`).
- Word roots/morphology come from the Quranic Arabic Corpus, loaded into the DB with `server/scripts/import-roots.ts` (data file kept outside the repo, never committed). Root features stay hidden until it is loaded.

Use the vocabulary in `CONTEXT.md` (Learner not "user", Daily Portion, Review, Reading Position vs Bookmark, Selected ayah vs Ayah in view, etc.) in code, copy and commit messages.

## Rules that are never broken

- Quran text, translations and word-by-word data come **only** from Quran Foundation via the server. Never modify, normalise, trim diacritics from, auto-correct or machine-translate Quran text or translations; display exactly what QF returns.
- **Every Arabic letter, word or ayah a Learner sees as Quran is drawn from the real Mushaf**: QF `text_uthmani` + `code_v2` rendered in the QCF V2 page font (`MushafAyah` in `mobile/src/features/teacher/MushafAyah.tsx`, or the reader's `MushafLines`/`MushafPager`), fetched through the server by verse key and word position. Never type, paste, copy from a tafsir/corpus, or generate Quran Arabic in code, strings, fixtures, grammar items or prompts; store only references (`verseKey`, word `position`). `imlaei_text` and QAC Buckwalter are internal only. Words are laid out right to left in Mushaf order (`{...quranLtr, flexDirection: 'row-reverse'}`), never reordered, split or styled per letter outside the QCF glyph. If the QCF page font is missing, the only fallback is the same QF `text_uthmani` in the bundled `UthmanicHafs` font; if the data is missing, show a loading/error state, never other text. Arabic that is not Quran (grammar terms, Arabic UI strings) uses the normal Arabic UI font and must never look like Mushaf text; a teaching example uses a real ayah, not an invented sentence — except the Arabic Ladder chapters (ADR 0015), which teach the language in plain sentences labelled "not from the Quran".
- Cache Quran content at most 7 days anywhere. Never bundle a Quran database in an app binary.
- No ad, analytics, tracking, crash-reporting or social-login SDKs without an explicit foundation decision. Child profiles store only nickname, age band and progress.
- Secrets live only in git-ignored `.env` files on the server; clients get public values only. CI runs gitleaks.
- Every change needs tests for server logic and app state.

## Working conventions

- Commits use conventional style with a scope, e.g. `fix(reader): …`, `feat(mobile): …`; work lands on `main` through PRs.
- Several git worktrees of this repo sit alongside it (`../Quranstudy-wt-*`, `.claude/worktrees/*`) on their own feature branches; check `git worktree list` before assuming which branch holds a feature.
- Deploying the API, OTA updates and TestFlight/App Store builds are covered by the `jariya-release` skill; session resume/handoff by the `jariya` skill.
