# Jariya — Phase 1 Plan

> Status: **Approved 2026-11-07** with the recommended answers to the open questions (§8).
> **M1–M7 implemented** on branch `claude/awesome-bohr-8in0iu`. Decisions taken: legacy `content`
> scope by default (configurable); single Hafs-style font for the Mushaf view (Amiri Quran, OFL,
> until KFGQPC HAFS is bundled); audio streamed from QF's public audio CDN; all user data through
> the API with RLS enforced via the user's JWT claims; one forgiven missed day per 7 completed
> days; SMTP for consent email; teens are child profiles; Dockerfile for any host; bundle id
> `org.alameenfoundation.jariya`; English UI. Changes during build: content routes are public
> (no account needed to read); the server connects to Postgres directly (`DATABASE_URL`) and
> runs user queries as the `authenticated` role.
> Owner: Alameen Foundation · Jariya is a waqf: free forever, no ads, no paywalls, no data sold.

---

## 0. Sources and verification status

| Item | Source used for this plan | Status |
|---|---|---|
| Content API paths, headers, token flow | Official SDK `@quranjs/api@3.17.2` (Quran Foundation, MIT), read from its published source | Taken from the SDK. **Must be checked against https://api-docs.quran.foundation before M2.** That host is blocked by this build environment's network policy. |
| Developer Terms rules (7-day cache, no bundled DB, credits) | Your brief | Treated as fixed rules |
| Data protection (NDPA 2023, parental consent under 18) | Your brief | Final wording to be reviewed by counsel |

What the SDK confirms (to re-check against the docs):

- OAuth2 host `https://oauth2.quran.foundation`, endpoint `POST /oauth2/token`, client-credentials grant. Response contains `access_token` and `expires_in`.
- Content base `https://apis.quran.foundation/content/api/v4`. Every request sends the headers `x-auth-token: <access_token>` and `x-client-id: <client_id>`.
- **Scope change:** QF is splitting the `content` scope into granular read scopes (`content.quran.read`, `content.audio.read`, …). Older credentials keep `content`. **New backend clients are issued the granular scopes instead.** The SDK supports both (`contentScopeMode: "legacy" | "granular"`). See open question Q1.
- Endpoints we need (all under `/content/api/v4`):
  - `GET /chapters`, `GET /chapters/{id}`, `GET /chapters/{id}/info`, `GET /juzs`
  - `GET /verses/by_page/{page_number}`, `GET /verses/by_chapter/{chapter_number}`, `GET /verses/by_juz/{juz_number}`, `GET /verses/by_key/{verse_key}` (options `words`, `word_fields`, `translations`, `fields`, pagination)
  - `GET /resources/translations`, `GET /resources/recitations`, `GET /resources/chapter_reciters`, `GET /resources/languages`
  - `GET /recitations/{recitation_id}/by_ayah/{ayah_key}`, `GET /recitations/{recitation_id}/by_chapter/{chapter_number}`, `GET /chapter_recitations/{reciter_id}/{chapter_number}`
  - `GET /resources/sync` (Content Sync, reserved for offline mode later)
- Word objects carry `text_uthmani`, `translation`, `transliteration`, `audio_url`, `page_number`, `line_number`, `char_type_name`, `code_v1`/`code_v2` (glyph codes for the QPC Mushaf page fonts).

---

## 1. Architecture

```
┌──────────────────────────── Flutter app (/app) ────────────────────────────┐
│ go_router · Riverpod · flutter_secure_storage · just_audio · local notifs  │
│ Features: reader · audio · words · daily portion · hifz · qaida · child mode · info │
└───────────────┬───────────────────────────────────────────┬────────────────┘
                │ HTTPS, Supabase JWT                        │ Supabase Auth only
                ▼                                            ▼   (sign-up/in, email)
┌──────────── Jariya API (/server, Fastify + TS) ─────┐   ┌──────── Supabase ────────┐
│ /v1/content/*  → QF proxy (token cache, LRU cache)  │   │ Auth (email+password)     │
│ /v1/me, /v1/learners/*, /v1/daily-portion/*, /v1/hifz/* ...  │──▶│ Postgres + RLS everywhere │
│   user JWT forwarded → RLS applies                  │   └───────────────────────────┘
│ /v1/consent/*, account deletion → service role      │
└───────────────┬─────────────────────────────────────┘
                │ client-credentials (secret held only here)
                ▼
     Quran Foundation Content APIs (oauth2.quran.foundation, apis.quran.foundation)
```

Main decisions:

1. **The app never calls Quran Foundation with credentials.** All content goes through `/v1/content/*`. The QF client secret, the Supabase service-role key and the email provider key exist only on the server.
2. **User data also goes through the API, not straight from the app to Supabase.** The server forwards the user's Supabase JWT, so Postgres RLS still decides who sees what. The service-role key is used only for consent confirmation and account deletion. This gives one versioned API surface, so the AI tutor, Daily Portion Lock and donations can be added later without app-side DB coupling. The app uses `supabase_flutter` only for Auth. (Q4)
3. **Caching, at most 7 days anywhere:**
   - Server: in-memory LRU keyed on the normalized upstream URL + params. TTL defaults to 24 h and is capped in code at 7 days (`CONTENT_CACHE_TTL_SECONDS`, with startup validation and a unit test). Redis can replace this later behind the same interface.
   - Server → app: `Cache-Control: public, max-age=<remaining TTL ≤ 604800>`.
   - App: HTTP response cache on disk with the same 7-day cap and a stored fetch timestamp. Entries are deleted when they expire. This is **not** a pre-built database. Nothing Quranic ships in the app binary except fonts and Mushaf assets.
   - QF access token: cached in memory until `expires_in − 60 s`. A single in-flight refresh is shared by all requests, and a token rejected with 401 is fetched again once.
4. **Quran text is passed through unmodified.** No normalization, trimming of diacritics or re-encoding. A server test asserts byte-equality between upstream and proxied text fields. Translations come only from QF translation resources. No machine translation anywhere in the codebase (enforced in review and noted in CONTRIBUTING).
5. **Audio:** QF's API returns audio file URLs on QF's public audio CDN. Playback streams those URLs with no credentials. See Q3 (proxying audio vs. streaming from the CDN).
6. **Seams for later features:** `ContentRepository` (app) and `ContentProvider` (server) interfaces leave room for Content Sync offline storage. A `features/tutor` module slot with a server route namespace `/v1/tutor/*` (not implemented) is reserved for the Quran MCP tutor. A `features/daily_portion_lock` slot sits behind a platform-channel interface. A `SupportService` abstraction lets in-app donations be added later. Feature flags live in a single `FeatureFlags` provider.

### Mobile stack
Flutter (stable), Riverpod (`flutter_riverpod` + codegen), go_router, `just_audio` (repeat, range loop, speed 0.5–1.0×), `flutter_local_notifications` (on-device reminders, no push service, no FCM), `flutter_secure_storage`, `dio` + cache interceptor, `very_good_analysis` lints. **No analytics, crash-reporting or ad SDKs.** (Crash reporting can be added later only if self-hosted, and only with your approval.)

### Arabic rendering
- `Directionality(textDirection: TextDirection.rtl)` for every Arabic widget. Locale `ar` for shaping.
- **Verse view:** `text_uthmani` rendered with the bundled *KFGQPC Uthmanic Script HAFS* font (QF / King Fahd Complex distribution).
- **Mushaf page view:** words grouped by `page_number` → `line_number` from the API, laid out line by line, justified, in the Madani 604-page layout. Default implementation: the Hafs font above. Optional upgrade: QPC V2 per-page glyph fonts (`code_v2`). These are very accurate, but 604 font files add tens of MB. See Q2.
- Credits for all fonts and Mushaf assets appear on the About/Credits screen.

### Monorepo layout
```
/app        Flutter app (lib/core, lib/features/<feature>/{data,domain,ui}, test/)
/server     Fastify + TS (src/{routes,plugins,qf,cache,db,services}, test/)
/supabase   SQL migrations + RLS policies + seed (dev only) + policy tests
/docs       PLAN.md, PRIVACY.md (draft), ARCHITECTURE notes, CREDITS.md
.github/workflows  ci-app.yml, ci-server.yml, ci-db.yml
```

---

## 2. Data model (Postgres / Supabase)

Principle: the **account** is the adult who logs in. A **learner** is whoever is learning. An adult has one `self` learner. A parent can have several `child` learners. Children and teens never have their own login, email or password, which keeps the data minimal.

```sql
-- 1:1 with auth.users. Adults only (18+ attested at sign-up).
accounts (
  id uuid pk references auth.users on delete cascade,
  display_name text null,            -- optional
  locale text not null default 'en',
  role text not null check (role in ('learner','parent')),   -- parent = manages child profiles
  created_at timestamptz default now()
)

-- Parental consent record (NDPA 2023). One active consent per account covers its child profiles.
parental_consents (
  id uuid pk, account_id uuid fk accounts,
  policy_version text not null,       -- which privacy policy text was agreed to
  token_hash text not null,           -- sha256 of emailed one-time token; raw token never stored
  requested_at timestamptz, confirmed_at timestamptz null, revoked_at timestamptz null,
  expires_at timestamptz not null     -- token expiry (e.g. 48h)
)

learners (
  id uuid pk,
  account_id uuid fk accounts on delete cascade,
  kind text check (kind in ('self','child')),
  nickname text not null check (char_length(nickname) between 1 and 30),
  age_band text check (age_band in ('under_13','13_17','18_plus')),
  level text check (level in ('cannot_read','learning_letters','reads_slowly','reads_fluently','memorizing')),
  goal text check (goal in ('learn_to_read','understand','memorize','daily_reading','teach_child')),
  child_mode boolean not null default false,   -- default true for under_13
  avatar_key text null,                         -- picks a bundled illustration; no photos
  created_at timestamptz default now(),
  -- constraint: kind='child' ⇒ age_band <> '18_plus'; kind='self' ⇒ age_band='18_plus'
)

learner_settings (
  learner_id uuid pk fk learners on delete cascade,
  translation_id int null, reciter_id int null,        -- QF resource ids
  playback_rate numeric(3,2) default 1.0,
  arabic_font_scale numeric(3,2) default 1.0,
  reader_mode text default 'verse' check (reader_mode in ('verse','mushaf'))
)

daily_portion_settings (
  learner_id uuid pk fk learners on delete cascade,
  unit text check (unit in ('ayahs','pages','minutes','juz')),   -- reading unit; juz needs amount <= 30
  amount int check (amount between 1 and 604),
  reminder_time time null,            -- local time; reminder scheduled ON DEVICE
  timezone text not null,             -- IANA tz, used for day boundaries
  start_position text null,           -- e.g. '2:1' or 'p:22' (reading)
  ways text not null default 'read' check (ways in ('read','memorize','either')),  -- ADR 0028
  memorize_unit text null check (memorize_unit in ('ayahs','pages')),
  memorize_amount int null check (memorize_amount between 1 and 50),
  memorize_start_position text null,  -- '2:1' or 'p:22'
  memorize_position text null         -- where memorizing stands, 'surah:ayah'
)

daily_portion_days (                            -- one row per learner per local date with activity
  learner_id uuid fk learners on delete cascade,
  local_date date, amount_done int not null default 0, completed boolean not null default false,
  completed_by text null check (completed_by in ('read','memorize')),  -- the way that finished the day first; never changed
  memorize_done int not null default 0,
  memorize_from text null,            -- first key of the day's memorize slice
  primary key (learner_id, local_date)
)

daily_portion_ayah_done (             -- one row per ayah ticked, per way
  learner_id uuid, local_date date, verse_key text,
  way text not null default 'read' check (way in ('read','memorize')),
  primary key (learner_id, local_date, verse_key, way)
)

streaks (                              -- derived, recomputed from daily_portion_days on write
  learner_id uuid pk fk learners on delete cascade,
  current_length int, longest_length int,
  last_completed_date date null, grace_used_on date null
)

ayah_progress (
  learner_id uuid fk learners on delete cascade,
  verse_key text check (verse_key ~ '^\d{1,3}:\d{1,3}$'),
  chapter int not null, juz int not null,           -- denormalized for progress queries
  status text check (status in ('new','learning','memorized')),
  box smallint not null default 0,                  -- revision interval index
  next_review_on date null, last_reviewed_at timestamptz null,
  updated_at timestamptz default now(),
  primary key (learner_id, verse_key)
)

lesson_progress (                       -- Qaida lessons
  learner_id uuid fk learners on delete cascade,
  lesson_id text, completed_at timestamptz, stars smallint check (stars between 0 and 3),
  primary key (learner_id, lesson_id)
)

badges (learner_id uuid fk, badge_key text, awarded_at timestamptz, primary key (learner_id, badge_key))
```

**RLS (enabled on every table, default deny):**
- `accounts`: `id = auth.uid()`.
- `learners` and all learner-scoped tables: `exists (select 1 from learners l where l.id = learner_id and l.account_id = auth.uid())`.
- Child learners can be inserted only if the account has a `parental_consents` row with `confirmed_at not null and revoked_at is null`. This is enforced in the RLS `with check` clause and in the API.
- `parental_consents`: owner may `select`. Insert and update happen only through the service role (server).
- Policy tests (pgTAP, or SQL tests run by the server test suite) prove that user A can't read or write user B's rows.

**Not stored:** real names of children, birthdates, photos, location, device identifiers, contacts, analytics events. Account deletion cascades everything (NDPA right to erasure). An export endpoint returns all of a user's rows as JSON (data-portability right).

### Domain rules (pure functions, unit-tested in Dart and TS)
- **Forgiving streak:** a day counts when `completed = true`. The streak continues when there is a gap of exactly one missed local day, which is the grace. Two consecutive missed days reset it. After a grace is used, another can be used only after the next 7 completed days, so it can't be used every other day. (Q5)
- **Revision schedule (Leitner-style):** intervals `[1, 3, 7, 14, 30, 60]` days. "Remembered well" → box+1. "Struggled" → box back to 1. Marking an ayah `memorized` puts it into the schedule. A "Due today" list is `next_review_on <= today`. Progress by surah and juz comes from counting statuses against verse counts taken from `/chapters` and `/juzs`.

---

## 3. API routes (Jariya server, `/v1`)

All responses are JSON. Errors use `{error:{code,message}}`. Input is validated with Zod/TypeBox schemas. Rate limiting uses `@fastify/rate-limit`. CORS is closed (mobile clients only). Logs contain no PII or bodies.

**Content (public, no account needed, rate-limited; cached ≤ 7 days)** — changed during M2 so people can read before signing up; no secrets are exposed since the server holds the QF credentials.
| Route | Upstream (QF Content v4) |
|---|---|
| `GET /v1/content/chapters?language=` | `/chapters` |
| `GET /v1/content/chapters/:id` | `/chapters/{id}` (+ `/chapters/{id}/info` when `?info=1`) |
| `GET /v1/content/juzs` | `/juzs` |
| `GET /v1/content/pages/:page/verses?translation=&words=` | `/verses/by_page/{page}` |
| `GET /v1/content/chapters/:id/verses?translation=&words=&page=&per_page=` | `/verses/by_chapter/{id}` |
| `GET /v1/content/juzs/:juz/verses?translations=&page=&per_page=` | `/verses/by_juz/{juz}` |
| `GET /v1/content/verses/:key?translations=` | `/verses/by_key/{key}` (response shape `{verse}`) |
| `GET /v1/content/translations?language=` | `/resources/translations` |
| `GET /v1/content/reciters` | `/resources/recitations` |
| `GET /v1/content/recitations/:id/chapters/:chapter` | `/recitations/{id}/by_chapter/{chapter}` (ayah-level audio files) |
| `GET /v1/content/recitations/:id/ayahs/:key` | `/recitations/{id}/by_ayah/{key}` |

The server sets the word fields it needs (Uthmani text, translation, transliteration, audio URL, page and line numbers) itself, so the app can't request arbitrary upstream data. Whitelisted query params are passed through. Unknown ones are rejected.

**Account and learners**
- `GET /v1/me` → account + learners
- `POST /v1/me` → create account row after Supabase sign-up (requires the 18+ attestation)
- `DELETE /v1/me` → delete everything (service role, cascades)
- `GET /v1/me/export` → all data as JSON
- `POST /v1/consent/request` → emails a one-time link to the account email (transactional email provider, Q6)
- `GET /v1/consent/confirm?token=` → marks consent confirmed (web landing page, no app needed)
- `POST /v1/consent/revoke` → revokes consent and deletes child profiles (asks for confirmation in the app)
- `GET/POST /v1/learners`, `PATCH/DELETE /v1/learners/:id`
- `GET/PUT /v1/learners/:id/settings`

**Daily Portion and streaks**
- `GET/PUT /v1/learners/:id/daily-portion` (settings, plus today's read `portion` and `memorize` slices, `today.completed_by`; `unit` may be `juz`; `ways`, `memorize_unit`, `memorize_amount`, `memorize_start_position`, `include_adhkar`; `today.adhkar_morning` / `today.adhkar_evening` say which adhkar were ticked)
- `POST /v1/learners/:id/daily-portion/done` `{verse_key | verse_keys[≤300], way: 'read'|'memorize' (default read), date?, request_id?}` → ticks ayat of that way's slice for the day (400 if any key is outside the slice), recomputes the day and streak. Memorize ticks also set untracked/`new` ayat to `learning`, never `memorized`. The first way to finish sets `completed_by`; the other is extra (ADR 0028)
- `POST /v1/learners/:id/daily-portion/adhkar` `{slot: 'morning'|'evening', date?, request_id}` → ticks that slot on the day (the day may be at most one day ahead of the server's), never changes `completed` or `completed_by`, returns the day and the streak
- `POST /v1/learners/:id/daily-portion/log` `{local_date, amount}` → updates `daily_portion_days`, recomputes streak, returns streak
- `GET /v1/learners/:id/daily-portion/history?from=&to=`

**Memorization**
- `GET /v1/learners/:id/hifz?chapter=|juz=` → statuses
- `PUT /v1/learners/:id/hifz/:verse_key` `{status}`; `POST /v1/learners/:id/hifz/bulk` (mark a range)
- `GET /v1/learners/:id/hifz/due` → revision list for today
- `POST /v1/learners/:id/hifz/:verse_key/review` `{result: 'good'|'hard'}`
- `GET /v1/learners/:id/hifz/summary` → counts by surah and juz

**Lessons and badges**
- `GET /v1/lessons` → Qaida lesson catalog (static JSON from the server, placeholder content, audio slot URLs)
- `PUT /v1/learners/:id/lessons/:lesson_id` `{stars}`; `GET /v1/learners/:id/badges`

**Words, roots and explanations**
- `GET /v1/roots/word/:location` → a word's siblings, root and lemma facts
- `GET /v1/roots/:letters` → root search; `GET /v1/roots/of-the-day` → the day's root
- `GET /v1/words/:location/explanation` → the stored note for a word (404 if none)
- `POST /v1/words/:location/explanation` → the note, generated on a self-hosted model and cached
  for everyone; server-sent events when the client asks for them, so the text appears as it is
  written. Capped at 30 new notes per account per UTC day
- `POST /v1/words/:location/explanation/report` → report a note

**Ops:** `GET /health`, `GET /ready` (checks the QF token + DB).

---

## 4. App structure and screens

- **Onboarding:** welcome (waqf statement) → age group → *if under 18*: "Ask a parent to set this up" handoff → parent sign-up/sign-in → consent email sent → after confirmation, create child profile (nickname, age band, level, goal) → *if 18+*: sign-up → level → goal → daily portion suggestion.
- **Profile switcher:** a parent account picks a learner. Switching *out of* a child profile into the parent area needs a parent gate (a simple arithmetic or hold-to-confirm gate, not a password, as in Apple Kids guidance).
- **Reader:** surah list / juz list → verse view (Arabic + chosen translation, per-ayah actions) ⇄ Mushaf page view (swipe through pages, RTL page order). Settings sheet: translation, font size, reciter.
- **Audio:** play ayah / surah, repeat one ayah N× or ∞, loop range A–B, speed 0.5×–1.0×, highlight the current ayah.
- **Word-by-word:** tap a word → bottom sheet with Arabic, transliteration, meaning and a play-word button (word `audio_url`).
- **Daily Portion:** set portion and reminder time, today's progress, calendar heatmap, streak with grace indicator. Gentle notification copy (no guilt messaging).
- **Hifz:** per-surah grid of ayah chips (new / learning / memorized), due-today revision, progress rings by surah and juz.
- **Qaida:** lessons → letters, sounds (harakat), joining. Each item = glyph + placeholder audio slot + practice tap. Content comes from `lessons.json` placeholders that you will replace.
- **Child mode:** large buttons, icon-first navigation (Listen · Learn letters · My stars). Audio plays automatically. Stars and badges. No text input beyond what's needed, no links out, no social or chat features. Support/Settings/Privacy stay behind the parent gate.
- **Support Jariya:** explains the waqf and links to the foundation website in the external browser. No payment UI or SDK. In child mode it sits behind the parent gate.
- **Settings / About & Credits / Privacy policy** (plain language, placeholder text, versioned so consent records point to a version).

---

## 5. Security and privacy checklist
- Secrets only in server env (`.env.example` committed; `.env` git-ignored). gitleaks runs in CI.
- Supabase JWT verified on the server against the project's JWKS / JWT secret.
- RLS on every table, plus policy tests in CI.
- Minimal data as in §2. TLS everywhere. No third-party tracking. Logs without PII.
- Children: no login, no free text shared with anyone, no external links outside the parent gate.
- Privacy policy and consent text versioned. Data export and deletion available in-app.

---

## 6. Testing and CI
- **Server:** Vitest. Unit tests for the token cache (expiry, single-flight, 401 refresh), the cache TTL cap (rejects > 7 days), param whitelisting, text pass-through equality, streak and revision logic, consent token hashing/expiry. Route tests with `fastify.inject` and a mocked QF upstream (`undici` MockAgent). No live calls in CI. A separate opt-in `npm run test:live` hits QF prelive with real credentials.
- **DB:** migrations applied to a local Supabase (CLI) in CI, then RLS policy tests.
- **App:** `flutter analyze`, `dart format --set-exit-if-changed`, unit tests for Riverpod notifiers (streak, hifz scheduling, audio repeat state machine, onboarding flow branching), widget tests for RTL rendering and child mode, golden tests for the Mushaf line layout.
- **CI (GitHub Actions):** `ci-server` (lint, typecheck, test), `ci-app` (analyze, test), `ci-db` (supabase start, migrate, policy tests), gitleaks.

---

## 7. Milestones (each ends with something you can run)

| # | Deliverable | You can run |
|---|---|---|
| **M1** | Monorepo scaffold: Flutter app shell with go_router + Riverpod + theme + RTL test; Fastify server with `/health`; Supabase folder; ESLint/Prettier, very_good_analysis; Vitest + flutter_test; CI workflows; READMEs; `.env.example` | `flutter run`, `npm run dev`, `npm test`, CI green |
| **M2** | QF OAuth client (via `@quranjs/api` if it fits, otherwise a thin fetch client following the docs), token cache, LRU cache with 7-day cap, all `/v1/content/*` routes, rate limit, Supabase JWT auth guard, full tests with a mocked upstream | `curl localhost:3000/v1/content/chapters`, `npm test` |
| **M3** | Reader (surah/juz lists, verse view, Mushaf page view), translation picker, fonts bundled, audio player (reciter, repeat, range, speed), word-by-word sheet | Read and listen in the app against the local server |
| **M4** | Supabase schema + RLS + policy tests, onboarding flow, sign-up/in, parent account, consent email flow, child profiles, profile switcher + parent gate, delete/export | Create a parent, confirm consent, add 2 children |
| **M5** | Daily Portion settings + local reminders + logging + forgiving streaks; memorization tracker + revision schedule + surah/juz progress | Set a dailyPortion, log days, mark ayahs, see due reviews |
| **M6** | Qaida lesson shell (letters/sounds/joining, placeholder JSON + audio slots), stars/badges, child mode UI | Switch to a child profile and complete a lesson |
| **M7** | Support Jariya, Settings, About & Credits, Privacy policy screen + `docs/PRIVACY.md` draft, store-readiness pass (permissions audit, no tracking, Data Safety / Privacy Nutrition label notes) | Full app walkthrough |

After each milestone I'll post: what changed, how to run it, what's next.

---

## 8. Open questions (need your answer before or during the noted milestone)

- **Q1 (M2) — QF credentials and scope.** Were your QF credentials issued with the legacy `content` scope or the new granular `content.*.read` scopes? New backend clients now get granular scopes, and requesting `content` with them fails with `invalid_scope`. I'll make it a config flag (`QF_SCOPE_MODE=legacy|granular`, default `legacy` to match your brief). Also: should we start on QF **prelive** (test) or production credentials? I'll need the exact prelive hosts from the docs.
- **Q2 (M3) — Mushaf page rendering.** (a) *Recommended for launch:* a single Hafs font with the QF page/line layout, small app size. (b) QPC V2 per-page glyph fonts, closest to the printed Mushaf but adds roughly tens of MB. (c) Mushaf images. Pick one, or (a) now and (b) as a downloadable upgrade later.
- **Q3 (M3) — Audio delivery.** The API returns audio URLs on QF's public audio CDN. They are unauthenticated files, so no secrets are involved. Option A *(recommended)*: the app streams those CDN URLs directly. Option B: proxy audio through our server, which strictly honours "the app never talks to QF" but costs bandwidth. Which reading of the rule do you want?
- **Q4 (M4) — User-data path.** I recommend all user data go through the Fastify API, with RLS still enforced via the forwarded JWT, rather than the app calling Supabase directly. OK?
- **Q5 (M5) — Streak grace frequency.** Is "one grace per 7 completed days" right, or should a single missed day *always* be forgiven, as long as two days aren't missed in a row?
- **Q6 (M4) — Email provider for consent emails.** Supabase's built-in SMTP has strict rate limits. Do you have a transactional email provider (Resend, Postmark, SES, Mailgun) and a sending domain?
- **Q7 (M4) — Teens 13–17.** Plan: teens are child profiles under a parent, with no own login. Should a teen later be able to log in on their own device (still parent-consented)? This affects the data model, so it's better decided now.
- **Q8 — Hosting.** Where will the server run (Fly.io, Render, Railway, a VPS in Nigeria/EU)? This matters for NDPA cross-border transfer notes in the privacy policy, and for the Supabase project region.
- **Q9 — App identity.** Bundle id / package name (e.g. `org.alameenfoundation.jariya`), foundation website URL for Support Jariya, and the languages to support at launch (English only, or also Hausa/Yoruba/Arabic UI?).
- **Environment note:** this build session can't reach `api-docs.quran.foundation`. To follow your "read the docs first" rule for M2, please allow that host (and `oauth2.quran.foundation`, `apis.quran.foundation` for opt-in live tests) in the session's network settings, or confirm that the SDK-derived details above are acceptable.

---

## 9. Noor UI (2026-11)

A dark-only redesign ("Noor": charcoal surfaces, sky accent, Sora / Inter / Noto Kufi Arabic,
Amiri Quran for Quran text only) built on a shared widget kit in `app/lib/core/noor`.

**Shipped**
- Four-tab navigation: **Today · Read · Memorize · Family**.
- **Today:** time-of-day greeting band, the day's daily portion with a reading estimate, streak,
  and "Try again" fallback when Quran Foundation content is unreachable.
- **Reader:** ayah-focus reading with a pill bar and per-ayah **done taps** that advance the
  saved reading position; word grid follows the text-size setting.
- **Quran sky (Memorize):** the whole Quran as a sky of surahs showing memorization progress,
  next to the review list.
- **Family:** parent view of every profile, with each learner's progress.
- **Child home:** letter of the day, letter path and stars, with large child-mode targets.
- **Server:** saved reading position, the daily portion *done* route (day-boundary safe, idempotent key),
  and reflections. Quran text is still never stored server-side.
- Remaining screens (onboarding, profiles, consent, settings, support, about, lessons,
  memorize lists, child Listen / Stars) restyled with the kit; no copy or behaviour changes.
- Fonts bundled under the SIL OFL 1.1 (see `docs/CREDITS.md`).

**Deferred**
- **B1 Words deck:** a Words tab and "Add to my words".
- **B2 Word anatomy:** roots and lemmas shipped (imported from the Quranic Arabic Corpus, see
  `supabase/migrations/20261110000001_word_roots.sql`); finer word parts (prefixes, suffixes) are
  still open.
- **B3 Quran Lock:** built for Android (opt-in per Learner, Parent controls, tamper reports), but not hardened against bypass: a determined child can still revoke the permission, force-stop the app or uninstall it, and bypass prevention is deferred. The native Android code has not yet been compiled or tested on a device. On iPhone it is a Self-lock for every Learner (Screen Time, `.individual`), built in `mobile/modules/quran-lock/ios` and `mobile/targets/QuranLock*` behind `EXPO_PUBLIC_QURAN_LOCK`, not yet checked on a device; the Family Controls (Distribution) entitlement was granted on 2026-12-19. Design: `docs/adr/0026-quran-lock-self-lock-on-iphone.md`. A Parent can set `requireAdhkar` on the lock (`PUT /v1/learners/:id/quran-lock`): the child's `GET /v1/learners/:id/quran-lock/state` then carries `requireAdhkar` and `adhkarDone`, and the apps open only once the portion is done and the morning or evening adhkar is ticked. Design and rationale: `docs/adr/0001-quran-lock-enforcement.md`; Android spikes: `docs/quran-lock-android-spikes.md`.
- **B3b Quran Lock strict mode (Android, later):** optional setup where Jariya is device owner on a new phone, so the OS enforces the block (`setPackagesSuspended`). Needs a Play-policy check and a provisioning guide first. Not built until the standard Android lock ships.
- **B4 Letter tracing and in-reader search.**
