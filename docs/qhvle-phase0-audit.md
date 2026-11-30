# QHVLE — Phase 0 Repository Audit & Integration Report

**Status:** Phase 0 COMPLETE → **Phase 1 (Reading & habit engine) IMPLEMENTED, server + mobile API, cross-checked** → **Phase 2 (Vocabulary infrastructure + verified data import) IMPLEMENTED, cross-checked** → **Phase 3 (Learning & memory engine) IMPLEMENTED, server + mobile API** → **§22 algorithm versioning/config CLOSED** → **Phase 4 (Integrated personalisation) IMPLEMENTED, server + mobile API** → **Phase 5 (Journey dashboard & per-learner profile) IMPLEMENTED, server + mobile API + dual-render UI** → **Phase 6 (Testing & release candidate) — acceptance-criteria suite IMPLEMENTED; release gates documented** → **Offline sync (durable outbox) — Tier A + Tier B fully IMPLEMENTED, replay ledger + pending badge.** User approved proceeding (m01831), asked for agents (m01960), and provided the verified Quranic Arabic Corpus morphology file (m02244). See the phase sections below.

---

## Phase 5 — Journey dashboard & per-learner profile (implemented 2026-11-19)

Per the user's request (m03109) for a unique profile per learner with all their stats and progress, plus separate iOS/Android UI research, Phase 5 shipped an aggregate profile endpoint and the Journey dashboard. The spec's C (consistency, D/28) and G (goal completion, T/28) are shown **separately** (`:141-142`); missing data reads "Not yet assessed" (`:1409`); no guilt/streak-pressure language (spec §16).

### Server
- `server/src/progress/profile.ts` — pure `profileMetrics(input)` (readingFrequency, targetCompletion 0–1, avgReadingSeconds, recallAccuracy, contextualUnderstanding — all null-safe) + `stageCounts()` for the 6 stages.
- `server/src/progress/profileRoutes.ts` — `GET /v1/learners/:id/profile?date=`; one `db.asUser` transaction joins identity (learners+accounts+daily_portion_settings), reading, habit (`loadGoal`/`loadHabitDays`/`calculateHabitMetrics`), vocabulary (both stores), hifz, today's plan, §19 analytics, and active algorithm version. The service-only verified-lemma count is read via `db.asService` (outside the user tx). Tests: 5 pure + 3 PG/RLS (USER_B gets 404 on USER_A's profile).
- Registered in `server/src/progress/routes.ts`.

### Mobile
- `mobile/src/api/profile.ts` — tolerant `parseLearnerProfile` + `useLearnerProfile(learnerId, date?)`, types appended to `mobile/src/api/types.ts` (3 parser tests).
- New **Journey tab** (`'journey'` in `tabItems.ts`, glyph in `icons.tsx` + `native/Symbol.tsx`, route `app/(tabs)/journey.tsx`): `JourneySwift` (SwiftUI Gauge rings, SwiftCard tiles, ProgressView; iOS) and `JourneyNative` (ProgressRing, Card; Android/web). Copy keys in `mobile/src/copy.ts`. 2 render tests.

### Hafiz profile expansion (m03513)
The Journey dashboard was expanded into a full per-learner **Hafiz profile** — "details of everything about the user". Two read-only research agents inventoried all unused data sources and the reusable UI primitives (mobile reports of 2026-11-19). The profile endpoint now enriches its response with everything already in the DB (no new data invented):
- `streak` — forgiving streak via `computeStreak` (`GRACE_COOLDOWN_DAYS = 7`), one missed day pardoned.
- `activity` — 28-day daily window (ayahs, seconds, sessions, target met, rest day, daily portion completed).
- `hifzDetail` — per-surah and per-juz breakdown plus the memorisation target scoped through `juzOf`, with `pace_status` (`on_pace`/`behind`).
- `badges` / `lessons` — earned badge keys + lesson stars (server `lessons` catalog); UI reads only what the server exposes.
- `planHistory` — last 30 days of plans with activity completion counts.
- `reflection` — today's curated verse keys only (no Quranic text produced, spec `:1401`).
- Parser fixed to read the server's `estimated_duration_minutes` (snake_case, was silently null).
Both `JourneySwift` and `JourneyNative` now render identity (avatar/name/level/since), separate C/G rings, streak, 28-day activity dots, continue actions, analytics metrics, today's plan, Hifz detail + target/pace, the 6 vocabulary stages, 4 dimensions, achievements, reflection and recent plan history. Android uses hand-rolled collapsible sections (no RN accordion exists); iOS uses the existing `SwiftCard`/`Gauge` primitives. No avatar image component exists yet (`avatarKey` is parsed but never rendered) — the header uses the standard initial-in-circle.

### Verification
- Server (from `server/`, with TEST_DATABASE_URL): 48 files / 363 tests pass. Mobile: 161 suites / 1482 tests pass; tsc clean; ESLint clean on touched files (the one `import/first` warning in `profile.test.ts` is the repo's standard `jest.mock`-before-import pattern).

---

## Phase 4 — Integrated personalisation (implemented 2026-11-19)

Per spec execution rule :1390 ("keep algorithm logic separate from UI components"), this phase is **logic/API only** — "connect progress analytics" (`:1109`) means the plan + underlying habit/vocab metrics are exposed via GET endpoints; the journey dashboard itself is Phase 5.

### New files (server)
- `server/src/progress/contextualAyahs.ts` — pure `selectContextualAyahs(occurrences, opts)` implementing the four-tier `contextual_priority` (`:363-367`): due → recent → several studied → high frequency, with deterministic tie-breaks. Returns only verse keys + lemmas — **no Quranic text is produced** (`:804-805`, `:1401`).
- `server/src/progress/dailyPlan.ts` — pure `generateDailyPlan(input)`: runs §8 steps 1-8, enforces §9 activity order (reading → reviews → new vocab → context, reading never dependent on vocab), applies workload caps, gates on the three §22 personalisation flags, and derives an estimated duration from the documented `TIME_POLICY` (never a fabricated sample).
- `server/src/progress/planRoutes.ts` — `GET /plans/today` (auto-generates idempotently on app open, `:371`), `POST /plans/generate` (`force` overrides), `PATCH /plans/activities/:id` (`completed`/`skipped`, `:1003`), `GET /plans/history`. One plan per learner per **local** day via `UNIQUE (learner_id, plan_date)` + `pg_advisory_xact_lock` inside the same `db.asUser` write transaction (`:1392`, `:777/:802`); `algorithm_version` comes from the active config (`:768`).
- `supabase/migrations/20261123000001_daily_learning_plans.sql` — `daily_learning_plans` + `plan_activities` with checks, unique constraints, indexes, RLS via `public.is_my_learner(learner_id)` and grants. Applied to local Supabase :54322.

### Modified
- Exported `loadHabitDays`/`lastQualifyingDateAllTime`/`loadGoal` from `habitRoutes.ts` for reuse by the plan aggregator (single source of truth for reading behaviour).
- Registered `planRoutes` in `server/src/progress/routes.ts`.

### Mobile
- `mobile/src/api/dailyPlan.ts` — tolerant `parseDailyPlan`, `PLAN_KEYS`, `useTodayPlan`, `useGeneratePlan`, `useUpdatePlanActivity`, `usePlanHistory`; invalidates plan/habit/review caches on writes. No dashboard UI (Phase 5).

### Decisions (documented, per blueprint)
- "Connect analytics" = GET endpoints only; Phase 5 owns UI.
- Activity `reference_id` = verse key / lemma; client hydrates text via content API `GET /verses/:key`.
- Redundant `learner_id` on `plan_activities` for a direct RLS check (deliberate deviation from the spec's column list).
- "Due contextual" = `context_understanding in ('exposed','recognised')` or low `context_score` — policy, not a Quranic fact.
- Flags: adaptive goals off → keep current target (reading still emitted); backlog off → skip backlog cap; context off → omit context activity.

### Cross-check & verification
- Test files: `server/test/progress/{dailyPlan,contextualAyahs,planRoutes}.test.ts` (13 + 5 + 8 tests), `mobile/src/api/__tests__/dailyPlan.test.ts` (3 parser tests).
- Fixes found by tests: the advisory lock originally lived in a separate service transaction and didn't guard the write → moved into the same `asUser` transaction; test fixtures with only 2 candidates and adaptive-goal shifts were corrected.
- Independent cross-check agent (10 findings) — resolved:
  - **P1:** due reviews deduped across the two unreconciled stores (`union` not `union all`).
  - **P2:** stored study-time budget is now a real preference (`20261123000003_study_time_preference.sql` + account settings) wired into the trimming path; the previously dead "available study time" input is live.
  - **P2:** the two unused §8.1 inputs are now consumed — learner `level` caps the reading target for early readers, and `daily_portion_settings.position` biases contextual ayah selection toward the current Mushaf reading.
  - **P2:** plan date now comes from the stored timezone (`localToday`), with the client date advisory only (`:796`).
  - **P2:** `plan_activities` rows are bound to their plan's owner by a DB trigger (`20261123000002_plan_activity_owner.sql`), closing a cross-learner insert hole.
  - **P2:** `due` and `known` are computed independently from real due dates, reviving the due-first new-word branch.
  - **P3:** one `context_practice` activity per ayah with its verse key; no phantom activities for empty/flag-disabled sections; within-tier context order uses matched-lemma count + reading proximity; `plan_status` advances to `completed` when all activities are done.
- Server tsc clean; full server suite (**46 files / 355 tests**) passes with `TEST_DATABASE_URL` set. Mobile tsc clean; full mobile suite (159 suites / 1477 tests) passes.

## §22 — Versioned algorithm configuration (CLOSED 2026-11-19)

The last cross-check finding (hardcoded rules / `SCHEDULER_VERSION = 1`) is resolved. Spec §22 (algo.txt:1208-1240) and execution rule :1393 ("Version algorithm configurations") now have a single, active, DB-backed config document.

- **Migration `20261122000001_algorithm_versions.sql`** — one-row-active `algorithm_versions` table with a partial unique index, service-role-only RLS reference data, seeded `1.0.0` defaults matching the spec example. Activation is atomic (`activateAlgorithmVersion` deactivates all then activates one).
- **`server/src/progress/algorithmConfig.ts`** (pure, zod-validated) — one document with `habit`/`vocabulary`/`retention`/`personalisation` groups; `parseAlgorithmConfig` falls back **wholesale** to defaults for any malformed value (never a half-applied version). Rule helpers `habitRules`, `workloadRules`, `backlogBands`, `schedulerVersionNumber` derive the typed subsets.
- **`algorithmConfigStore.ts`** — process-local cache loaded at startup from the active DB row; `getActiveAlgorithmConfig()` is read by consumers.
- **Consumers rewired:** `habit.ts` window/adjustment days and max-increase % now come from `HabitRules` (defaults preserve all existing tests); `workload.ts` backlog bands scale with `maximum_reviews`; `wordReview.ts`/`vocabRecordsRoutes.ts` write `currentSchedulerVersion()` from the config's explicit `scheduler_schema_version`; `habitRoutes.ts` stamps recommendations with the active `algorithm_version` instead of a literal. New `GET /v1/algorithm-version` exposes the active config read-only for clients.
- **Mobile** `mobile/src/api/reviewQueue.ts` gained `parseAlgorithmVersion`/`useAlgorithmVersion` (stable Infinity cache).
- **Verification:** server tsc clean, **42 files / 326 tests pass**; new `algorithmConfig.test.ts` (4 pure) + `algorithmConfigStore.test.ts` (3 PG) prove a staged v2 activation switches the active row and changes outputs; mobile tsc clean, 158 suites / 1473 tests pass.

---

## Phase 3 — Learning & memory engine (implemented 2026-11-19)

Pure logic + DB + API; no UI. The server is the sole authority for due dates; the client never supplies an interval (spec :904-905). All exercise content comes from injected verified data; audio/context generators stub explicitly rather than invent (spec :1400-1409).

**Migration `20261121000001_learning_engine.sql`** — additive: FSRS state columns on `user_vocab_records` (stability/difficulty/fsrs_state/scheduled_days/reps/lapses/last_rating/scheduler_version/last_reviewed_on), a due index `(learner_id, next_review_at)`, and configurable workload columns on `learner_settings` (`max_vocab_reviews` 30, `max_new_words` 10, `min_new_words` 0). Applied to local Supabase.

**Pure modules** — `workload.ts` (`calculateNewWordLimit`: due >30 → 0, >20 → 2, >10 → 3, else preferred, clamped to min/max — spec :331-343), `exercises.ts` (`generateExercise` for the 6 types from verified data only; `listen_identify`/`word_in_ayah` stub when audio/ayah text is absent; root identification never assumes same-root ⇒ same-meaning), `reviewScheduling.ts` (`applyReview` ties `scheduleWordReview()` FSRS intervals + four-dimension update + stage advance; server-computed next date). Unit tests: 5 + 6 + 4.

**Routes** — `POST /vocab/records/:lemma/exercise` now persists FSRS state + `next_review_at` + `scheduler_version` in one transaction, returns `due_on`/`nextIntervals`, keeps `request_id` idempotency (spec :800, :904-905). New `GET /reviews/due` merges the word and vocabulary queues oldest-due-first with a stable `(source, lemma)` tie-break, capped by `dueQueueCap`. New-word caps in `vocab.ts`/`wordPath.ts` are now backlog-aware via `calculateNewWordLimit` (:329-345); account settings expose the three workload limits (:328).

**Mobile API (`mobile/src/api/reviewQueue.ts`)** — `useDueReviews`, `useWorkloadSettings` + tolerant parsers (3 tests). Verified: server tsc clean, 41 files / 322 tests pass (TEST_DATABASE_URL set); mobile tsc clean, 158 suites / 1473 tests pass.

---

## Phase 2 — Vocabulary infrastructure + verified data (implemented 2026-11-19)

Pure logic + DB + API; no UI. All linguistic facts come from the verified Quranic Arabic Corpus (v0.4, © Kais Dukes, GNU GPL) + QF glosses; nothing is invented (spec :197-198, :1248-1249, :1400-1409).

**Data-independent containers (migration `20261120000001_vocabulary_infrastructure.sql`)**
- `quran_lemmas` — service-role-only, RLS default-deny; data columns nullable with a provenance CHECK (a row cannot be marked `verified` without dataset source, version and canonical text). `vocab_lemma_frequency` view derives counts from `quran_words` (no new data).
- `user_vocab_records` (6-stage CHECK, 4 knowledge dimensions), `contextual_assessments` (`independently_recalled` defaults false — exposure ≠ recall), `vocab_exercise_events` (6 exercise types, `request_id` idempotency) — all learner-owned with `is_my_learner` RLS and indexes.

**Pure logic (`server/src/progress/learningStages.ts`)** — `LEARNING_STAGES` (unseen → introduced → learning → developing → established → mastered), `availableExercises` (recognition/meaning first, contextual later), `advanceStage` (mastery needs 8+ correct reviews, never from one answer), `applyExposure` (never changes stage), `selectNextWords` (verified frequency rank desc, lemma asc tie-break, due-first, daily cap). 14 unit tests.

**Routes (`server/src/progress/vocabRecordsRoutes.ts`)** — `GET/POST /vocab/records`, `GET /vocab/records/:lemma`, `POST .../exercise` (request_id idempotency), `POST .../exposure`, `GET .../verified` (returns real verified data, 503 only for lemmas absent from the corpus). 6 PG+RLS integration tests.

**Verified data import** — `server/src/vocab/importLemmas.ts` + `server/scripts/import-lemmas.ts`. Derives per-lemma facts from existing `quran_words`, cross-checks every occurrence count against the corpus file (aborts on any mismatch), assigns frequency ranks (occ desc, lemma asc), writes with explicit provenance. Ran on local Supabase: **4,817 verified lemmas**, 77,429 words cross-checked; top ranks مِن (3067), ٱللَّه (2699), مَا (2560). The corpus file is never committed (`.gitignore`) and is credited in the app's About & credits.

**Mobile API (`mobile/src/api/vocabRecords.ts`)** — React Query hooks `useVocabRecords`, `useVocabRecord`, `useVerifiedLemma`, `useIntroduceVocab`, `useVocabExercise`, `useVocabExposure`, plus tolerant parsers (6 tests). Exercise answers get a `request_id` via the existing `createReviewRequestId()` helper. All stage rules stay server-side (spec §14). Verified stub is cached indefinitely with `retry:false` (503 for lemmas absent from the corpus).

**Cross-check pass (independent review, 8 findings):** exercise-type gating is now enforced server-side against `availableExercises()` (:253-254); mastery requires breadth across the recognition/context/retention dimensions, not a high correct-answer count alone (:231, :284-300); importer is deterministic (`order by lemma, chapter, verse, position`), keeps a single QF gloss as canonical meaning only when ALL occurrences agree (else `null` + divergent set in `morphology`), records ALL roots/poses/glosses so homonyms are never silently merged, and normalizes search text via a documented function (:180, :184, :1192, :1408); exercise answers now lock the record row (`for update`) and are serialized per (learner, lemma), with request replay scoped to the answered lemma; contextual recall without revealing now yields `recognised` (:347-359). §22 versioning now CLOSED (see section above); verified canonical data still returns 503 for lemmas genuinely absent from the corpus (correct per :1409).

**Verification:** server tsc clean; full server suite (37 files / 304 tests) passes with `TEST_DATABASE_URL` set; mobile tsc clean; full mobile suite (157 suites / 1470 tests) passes. Remaining: importer unit test optional; Phase 3 (FSRS scheduling / 6 exercise types) is next.

---

## Phase 1 — Reading & habit engine (implemented 2026-11-19)

Pure logic + DB + API; no UI changes. Server-authoritative, timezone-aware, idempotent.

**New files**
- `server/src/progress/habit.ts` — pure rules: `calculateHabitMetrics` (C=D/28×100, G=T/28×100, 7-day counts, 3-of-7 North Star, inactivity), `adaptReadingGoal` (all 4 weekly bands + every safeguard: fixed goal, +10% cap, max target, rest days, proposals never auto-applied), `inactivityRecovery` (4 bands, never deletes progress), `increaseAmount`.
- `server/src/progress/habitRoutes.ts` — `GET /habits/dashboard`, `GET /habits/consistency`, `GET /habits/goal`, `PATCH /habits/goal`, `POST /habits/recalculate`, `POST /reading/sessions` (idempotent by `request_id`). Aggregates `habit_daily_summaries` + legacy `daily_portion_days`/`reading_time` into one HabitDay per local date; a day qualifies only on real ayah progress, never time alone.
- `supabase/migrations/20261119000001_habit_engine.sql` — `reading_sessions` (with `UNIQUE(learner_id,request_id)`), `habit_daily_summaries` (per-day aggregate), `habit_goal_recommendations` (proposals), goal columns on `daily_portion_settings` (`fixed_goal`, `max_daily_target`, `last_adjusted_on`, `goal_adjustment_algo_version`), all with RLS via `is_my_learner`.
- `server/test/progress/habit.test.ts` (20 pure tests), `server/test/progress/habitRoutes.test.ts` (8 PG+RLS integration tests).
- `mobile/src/api/habits.ts` — React Query hooks `useHabitDashboard`, `useHabitConsistency`, `useHabitGoal`, `useSetHabitGoal`, `useRecalculateHabitGoal`, `useLogReadingSession`, plus tolerant parsers. Habit types appended to `mobile/src/api/types.ts`; 6 parser tests in `mobile/src/api/__tests__/habits.test.ts`.

**Modified:** `server/src/progress/routes.ts` (import + `habitRoutes` registration).

**Cross-check pass (independent review):** 7 of 8 findings fixed — stale goal proposals re-validated against current fixed/max settings on accept; all-time last-active query drives inactivity recovery beyond the 28-day window; removed the client `date` override on session logging (day derives only from `started_at`); rest days can no longer inflate into an increase band; `target_completed` needs a real goal; legacy session counts no longer use the ayah count; migration columns use `if not exists`. §22 runtime algorithm config/versioning is now CLOSED (see dedicated section above).

**Documented decisions (spec ambiguities resolved):** qualifying = ayah progress (time is supporting only); one canonical goal in `daily_portion_settings`; adjustments are proposals only; small-goal raises hit the +10% cap and become "maintain"; sessions derive their local day from `started_at` so backfills are correct.

**Verification:** server `npx tsc --noEmit` clean; full server suite **281/281 pass** (35 files) against local Supabase on :54322; migration applied locally. Mobile: `npx tsc --noEmit` clean; full suite **156 suites / 1464 tests pass** (including the 6 new habit parser tests).
**Spec source:** `/home/erowmajor/Downloads/algo/Gmail - Algorithm.pdf` (30 pp., "Quran Habit & Vocabulary Learning Engine", v1.0, 18 Nov 2026). Extracted text: `/tmp/opencode/algo.txt`.
**Scope:** Read-only audit of `/home/erowmajor/Documents/Jariya/Quranstudy` (server, mobile, supabase migrations, docs).

---

## 1. Repository audit

### Stack
| Layer | Technology | Evidence |
|---|---|---|
| Mobile | Managed Expo SDK 58, React Native 0.88.1, expo-router, TypeScript, Zustand + React Query, `@expo/ui ~58.0.28` (native SwiftUI chrome on iOS) | `mobile/package.json`, `mobile/app/_layout.tsx` |
| Server | Fastify 5, TypeScript, ESM, Node ≥22, raw `pg`, `ts-fsrs 5.2.3` (exact pin), zod, `jose` | `server/package.json`, `server/src/index.ts:9-49` |
| DB | PostgreSQL (Supabase-hosted), 16 migrations with RLS default-deny | `supabase/migrations/20261107…20261118` |
| Auth | Supabase Auth (JWT/JWKS verified server-side) | `server/src/auth/verifier.ts:23-52` |
| Quran data | Quran Foundation content proxy + Quranic Arabic Corpus (morphology) + QF glosses, one-time imported | `server/src/roots/importRoots.ts`, `server/src/content/routes.ts` |
| Local storage | AsyncStorage only (Zustand `persist`); no MMKV/SQLite | `mobile/package.json`, `mobile/src/state/*` |

### Backend routing (`server/src/app.ts:35-157`)
- Public: `/v1/content` (`:91-105`), `/v1/roots` (`:107-115`), lessons/reflections (`:117-123`).
- Authenticated `/v1` (`:130`): `accountRoutes` (`:131`), `progressRoutes` (`:132-135`), `lessonProgressRoutes` (`:136`).
- Progress hub `server/src/progress/routes.ts:65-623` sub-registers `readingRoutes`, `vocabRoutes`, `wordPathRoutes`.
- Shared helpers: `parseInput()` zod (`http.ts:12-24`), `requireAuth()` (`http.ts:27-48`), `currentUser()`, `ownLearner()` (`progress/routes.ts:70-74`), `resolveToday()` (±2-day client tolerance, `:106-115`).

### Mobile architecture — thin client
Almost all learning state is **server-authoritative**; mobile holds only UI/session ephemera in AsyncStorage. Reading time is POSTed to the server (`mobile/src/api/reading.ts:16-25`); word SRS scheduling comes from server `nextIntervals` (`mobile/src/api/vocab.ts:190-200`). 18 Zustand stores exist; reset on sign-out via `state/reset.ts:10-19`.

---

## 2. Existing architecture diagram

```
┌──────────────────────────────── mobile ────────────────────────────────┐
│ expo-router screens (RN + SwiftUI chrome via @expo/ui on iOS)          │
│  reader/[chapter] ─ MushafPager/mushafLayout (engine-owned layout)     │
│  practice/{word-path,quiz,words} · review · session · family · today   │
│  hooks: React Query (/v1/...) + Zustand persist (AsyncStorage)         │
│  reading timer (foreground seconds) · UUID request_id for reviews      │
└───────────────────────────────┬────────────────────────────────────────┘
                                │ HTTPS Bearer JWT
┌───────────────────────────────▼────────────────────────────────────────┐
│ server (Fastify)                                                        │
│  /v1/content ──► QF content proxy ──► api.quran.com (7-day LRU cache)    │
│  /v1/roots ─────► quran_words / quran_roots (imported corpus)           │
│  /v1 [auth] ───► progressRoutes                                         │
│       readingRoutes · vocabRoutes · wordPathRoutes · lessonProgress     │
│  progress/fsrs.ts (ts-fsrs 5.2.3) · wordReview.ts (advisory lock+idem)  │
└───────────────────────────────┬────────────────────────────────────────┘
                                │ pg (Db.asUser sets RLS claims)
┌───────────────────────────────▼────────────────────────────────────────┐
│ PostgreSQL (Supabase) — RLS default deny                                │
│  accounts · learners · learner_settings                                 │
│  word_progress (FSRS cols) · progress_review_events (idempotency)       │
│  ayah_progress (Leitner box) · daily_portion_* · streaks · reading_time          │
│  quran_words · quran_roots · memorization_targets                       │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Feature compatibility assessment (spec module → app)

| Spec module | App today | Verdict |
|---|---|---|
| **1. Quran Reading Engine** | Reading timer, ayat-read, points, Daily Portion portion, reading stats, session recovery, position persistence | **Mostly exists.** Gaps: per-surah/page time, offline queue, reading→vocab bridge. |
| **2. Habit Formation Engine** | Single server-side Daily Portion goal + streak with grace; history/week endpoints; adaptive target **absent** | **Partial.** Need habit model, adaptive goals, inactivity recovery, 28-day analytics. |
| **3. Vocabulary Learning Engine** | `quran_words`/`quran_roots` (lemma/root/POS/gloss/morphology), frequency derived in SQL, Word Path stages `[50,150,300,500]`, per-user `word_progress` | **Strong.** Core data + frequency-first ranking exist. Need 6-stage model, 4 knowledge dimensions, more exercise types. |
| **4. Memory & Retention Engine** | Real FSRS-6 (`ts-fsrs 5.2.3`), 4 ratings (Again/Hard/Good/Easy), idempotent server-side scheduling, `nextIntervals` previews | **Strong for words.** Gaps: FSRS for ayahs (still Leitner), unified due queue, per-review log, elapsed_days/learning_steps persistence, parameter versioning. |
| **5. Contextual Learning Engine** | Word→ayah occurrences, word study, root screens, learned-words API | **Partial.** Need learned-word recognition during reading + contextual exposure tracking. |
| **6. Personalisation Engine** | No on-device logic; `new_words_per_day` setting; hifz `paceStatus` only | **Absent.** Must build daily plan generator + adaptive workload. |

**Key reusable assets:** FSRS-6 scheduler; idempotency pattern (`request_id` + UNIQUE constraint + advisory lock); RLS `asUser`/`asService` split; verified Corpus+QF linguistic data; Mushaf reading engine; SwiftUI/RN dual renderers.

---

## 4. Database integration proposal

**Reuse as-is:** `accounts`, `learners`, `learner_settings`, `word_progress`, `progress_review_events`, `quran_words`, `quran_roots`, `daily_portion_*`, `streaks`, `reading_time`, `ayah_progress`.

**New tables needed (keyed by existing `learner_id`, inherit `is_my_learner()` RLS):**
- `habit_definitions` / `habit_completions` — habit model + check-offs (spec §2 has no analogue today).
- `learning_plans` / `learning_plan_activities` — daily plan + activity status.
- `word_knowledge_dimensions` — four independent states (recognition / meaning / context / retention) per lemma (spec §6.3).
- `review_events` — full per-rating history (today only a JSONB snapshot per request).
- `algorithm_config` — versioned config (spec §22) rather than hardcoded rules.

**Schema changes to existing tables:**
- Add FSRS columns + `scheduler_version` to `ayah_progress` (currently `box`/`next_review_on` only).
- Persist `elapsed_days` and `learning_steps` in `word_progress` (today reconstructed as `0`, `fsrs.ts:89-91`).
- Add explicit `frequency_rank` cache column / `lemma_stats` table (frequency currently recomputed in SQL per query).
- Add `contextual_exposures` rows when a learned word appears in read passages.

**New API routes (authenticated `/v1`):** habit/planner routes, `GET /reviews/due` (unified word+ayah), 4-rating hifz review, plan generation/completion, analytics. Follow `progressRoutes` patterns and the `request_id` idempotency contract. All personal endpoints must use `currentUser` + `ownLearner`.

---

## 5. Data requirements report

**Verified sources already in repo:**
- **Quranic Arabic Corpus** (`corpus.quran.com/download`) → root/lemma/POS/form/segments — imported by `server/scripts/import-roots.ts`; corpus file is not committed.
- **Quran Foundation** (`api.quran.com`) → `text_uthmani`, translations, audio, `verse_key`, `location`, `line_number`, `page_number` (`content/routes.ts:41-46`).
- Frequency is **derived** from `quran_words` (`count(*) over partition by lemma` in `vocab.ts:16-25`; `array_agg(distinct chapter)` in `wordPath.ts:121-140`) — i.e. verified occurrence counts, not invented.

**Hard constraint (spec §24):** never generate/paraphrase/reconstruct Quranic scripture with generative AI; meanings must trace to reliable linguistic sources; distinguish word form / lemma / root; mark missing or uncertain info explicitly.

**Gaps to resolve before Phase 2:**
- No separate multilingual gloss table, no stored frequency-ranking table (cacheable), no tafsir/morphology DB join (tafsir proxied).
- Need documented provenance for every vocabulary meaning and a validation procedure for the frequency data. **Acquiring/verifying an additional lexical dataset is a real dependency** — the spec forbids me inventing it.

---

## 6. Implementation sequence (per spec §20, §24)

- **Phase 1 — Reading & habit engine:** reading session tracking (per-surah/page), daily goals, 7-/28-day analytics, adaptive goals with safeguards (≤10% increase, respect fixed goals), inactivity recovery. Deliverable: working habit tracker. *(~3–5 days est.)*
- **Phase 2 — Vocabulary infrastructure:** import verified linguistic data, stored frequency ranking, word-occurrence mapping, Mushaf link, user vocabulary records, 6-stage/4-dimension model. *(~4–7 days)*
- **Phase 3 — FSRS & exercises:** FSRS for ayahs, 4-rating hifz, unified due queue, exercise types, backlog management, per-review log. *(~4–7 days)*
- **Phase 4 — Integrated personalisation:** daily plan generator, contextual reinforcement, adaptive workload, analytics. *(~4–6 days)*
- **Phase 5 — Journey dashboard & UX:** "My Quran Journey" dashboard, onboarding, routes in both RN + SwiftUI, gentle notifications. *(UI work)*
- **Phase 6 — Testing & release:** acceptance criteria, data integrity, offline sync, performance, controlled pilot. *(~3–5 days)*

Algorithm logic must stay out of UI components; all rules versioned/configurable; tests after each phase. Phase 0 audit (~1–2 days) is this document.

### Phase 6 — Testing & release candidate (2026-11-19)

Per spec §21 (algo.txt:1162–1184) a coverage agent mapped all 12 acceptance criteria. Criteria 1–4 and 6–8 were already covered end-to-end by `habitRoutes.test.ts`, `vocab.test.ts` and `vocabRecordsRoutes.test.ts`; the five pure-logy-only gaps were closed with a new integration suite:

`server/test/progress/acceptance.test.ts` (6 Postgres+RLS tests, `describe.skipIf(!TEST_DATABASE_URL)`):
- **#5** struggling learner → `reduce_10` proposal applied only on explicit `PATCH /habits/goal {accept_adjustment:true}`; goal 20→18; fresh recalc then proposes from the NEW amount (16). Also the 0-activity `restart` band (20→10) with no data deletion.
- **#9** repeating the same `(learner, lemma, location)` exposure increments `exposure_count` to 2 (asserted via `asService` on `contextual_assessments`), while a different location is tracked separately; exposure never changes learning stage.
- **#10** 31 past-due `word_progress` lemmas (seeded via `asService`) drive `plan.vocabulary.new_words` from the default 5 down to 0, with `due_reviews` capped at 30.
- **#11** changing the stored timezone to `Pacific/Kiritimati` (UTC+14) attributes a 12:00Z session to the next local day; the UTC day shows nothing.
- **#12** two concurrent devices posting the same `request_id` yield exactly one 201 + one 200 replayed, one DB row, and a single counted session.

One assertion was corrected during implementation: after accepting a proposal a fresh recalculation legitimately re-proposes from the new amount — that is the expected "consume, don't reapply from the old base" behavior.

**Release gates documented (manual, cannot be automated here):** controlled pilot with a small learner cohort; offline-sync durability test on real devices (no local DB/queue exists yet); device verification of the Mushaf reader. All remain human/in-environment checks before a production release candidate is signed off.

Verification: server `npx vitest run` from `server/` with `TEST_DATABASE_URL` set → 49 files / 369 tests pass.

---

## 7. Risks & dependencies

1. **Verified vocabulary data** — the largest dependency. Corpus + QF glosses exist, but additional meanings/provenance must be sourced, not generated. Blocks Phase 2 if unresolved.
2. **Offline sync** — no local DB/queue today. Durability for reviews/progress is a genuine new subsystem; must integrate `resetSignedOutState` for shared-family-phone privacy.
3. **FSRS fidelity** — `elapsed_days`/`learning_steps` reconstructed as 0; no parameter training; mastery is an ad-hoc `stability>=21` threshold. Needs a deliberate decision on how far to take it.
4. **Ayah FSRS vs Leitner** — migrating hifz from box-based to FSRS must preserve existing learner `ayah_progress` data (migration risk).
5. **Dual renderers** — every new screen likely needs RN + SwiftUI variants; more surface area.
6. **Mushaf protection** — spec says do not modify Mushaf rendering without necessity. The reading↔vocab bridge must hook into reading events, not relayout the page engine.
7. **Server-authoritative vs offline** — decide early whether QHVLE stays server-authoritative (consistent with app) or adds local SRS state; the spec leans server-side with offline queue.

---

## Bottom line

The app is an unusually strong fit: a real FSRS-6 word scheduler, verified word/root data, RLS-secured Postgres, and an idempotency pattern are already in place. QHVLE is an **integration-and-completion** project, not a greenfield build. I can execute it phase-by-phase with test gates.

**Phase 0 is complete and stopped for your review, exactly as the spec requires.** No source files were changed. Tell me when you've reviewed this report and whether to proceed to Phase 1.

---

## Offline sync — durable outbox (implemented 2026-11-19)

User chose "Design offline sync first" (m04291) and approved with "do your thing" (m04305). Three read-only research agents (architecture, server idempotency, mobile persistence) informed the design. Verdict: a **hand-rolled durable outbox in AsyncStorage** is the single source of truth for offline writes; React Query stays UI/optimistic state only (TanStack persisted mutations are a state snapshot that can't resume after reload without `setMutationDefaults`, throttle can drop the newest write, and one cache blob isn't per-learner).

### Design decisions
- **Endpoint tiering** — Tier A (already replay-safe): `/reading/sessions`, `/vocab/records/:lemma/exercise`, `/vocab/words/:lemma/review`, `/vocab/answer` (now always sends `request_id`). Tier B (now replay-safe via generic ledger — see below): `/daily-portion/log`, `/reading/time`, `/vocab/.../exposure`, `/hifz/:verse/review`, `/plans/activities/:id`, `/daily-portion/done`. Tier C (never queue, online-only): `/plans/generate?force` (deletes activities), goal/settings/family/account writes, and local-only highlights/bookmarks/notes.
- **Clock** — server authoritative; `occurred_at_utc` is display/ordering only. `/reading/sessions` passes the exact `startedAt`. Date-sensitive buffered writes limited to 48h, matching the server's ±2-day `resolveToday` window.
- **Drain** — sequential FIFO per account (order matters: introduce → review); server UNIQUE + advisory locks are the final replay net. Backoff 30s→1m→2m…cap 30m. 401 pauses the drain (never send under a rejected token); retryable = offline/5xx; 4xx = permanent fail. Trigger on AppState active + app root mount; no NetInfo dependency needed.
- **Privacy** — queue keyed `jariya.outbox:<userId>`; `resetSignedOutState()` wipes all outbox keys on sign-out/hard-401/account deletion. Per-account keys prevent cross-account replay.

### Implemented (server — Tier B)
- Migration `20261124000001_offline_replay_events.sql`: generic `offline_replay_events` ledger (learner_id, request_id, endpoint, result jsonb, UNIQUE(learner_id,request_id), RLS via is_my_learner).
- `server/src/progress/replay.ts`: `withReplay({q,learnerId,requestId,endpoint,mutate})` — advisory lock on `offline-replay:<learner>:<request>`, pre-SELECT returns stored result on replay, else mutate + insert ledger (ON CONFLICT DO NOTHING, re-read on race). `request_id` undefined → direct mutate (back-compat). Wrapped 6 additive endpoints: `/reading/time`, `/daily-portion/log`, `/hifz/:verse/review`, `/daily-portion/done`, `/vocab/.../exposure`, `PATCH /plans/activities/:id`. `offlineReplay.test.ts` (6 PG/RLS tests).

### Implemented (mobile)
- `src/sync/id.ts` shared `createRequestId()`; `outbox.ts` (enqueue/due/inflight/done/retry/failed/recover/wipe + pub/sub, 8 unit tests); `drain.ts` (drain engine + AppState trigger, 4 unit tests); `identity.ts`, `queue.ts` (`writeOrQueue`), `useOutboxDrain.ts` hook (mounted in `app/_layout.tsx`).
- Tier A hooks offline-safe: `useLogReadingSession`, `useReviewWord`, `useVocabExercise`, `useAnswerWord`. Tier B hooks now also enqueue: `useLogReadingTime` (reading_time), `useMarkDone` (daily_portion_done), `useVocabExposure` (vocab_exposure), `useReview` (hifz_review), `useUpdatePlanActivity` (plan_activity). On `ApiError(0,'offline')` they enqueue + return a local optimistic result. Also fixed two pre-existing double-stringify bugs in `dailyPlan.ts`.
- Pending-changes badge: `usePendingSyncCount.ts` + `SyncBadge.tsx` (RN chip) shown on native Journey header; Swift Journey shows a `PendingSyncNotice` card. Both subscribe only — the root `useOutboxDrain` owns the drain.

### Verification
Mobile tsc clean + ESLint clean; `npx jest` → 163 suites / 1494 tests pass. Server tsc clean; server vitest (from `server/`, TEST_DATABASE_URL set) → 50 files / 375 tests pass. Metro dev bundle carries the outbox code; phone `.103` connected. **Device verification still pending** (controlled pilot + offline durability on a real device are human/in-environment release gates).

### Not yet done (future work)
- Bounded `occurred_at` support for `/vocab/records/:lemma/exercise` FSRS due dates.
- Server-side auth refresh (hard-401 currently pauses the drain rather than refreshing).
