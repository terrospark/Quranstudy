# Jariya: crucial words, FSRS and a planned daily session

Date: 2026-11-17
Status: written for owner review

## 1. Why

Practice currently selects vocabulary quizzes from a fixed content-word list and advances words
with a short correct-answer ladder. Memorize uses a separate box schedule for ayat. Neither shows a
guided route through the words that cover the most Qur'an, and the daily session is a fixed set of
steps rather than a plan shaped around what the learner needs today.

This design connects those areas: one FSRS scheduler for individual word and ayah reviews, a
ranked, teachable route through crucial lemmas, and a deterministic daily planner that uses due
work and learner context. All decisions are rules-based; no LLM or generated Quran content is used.

## 2. Existing system and compatibility

- `public.word_progress` in `supabase/migrations/20261113000001_word_progress.sql` stores
  `state`, `due_on`, `streak` and an example. `server/src/progress/vocab.ts` selects vocabulary
  from `quran_words` using `VOCAB_POS = ['N', 'V', 'ADJ', 'PN']`; it applies the ladder in
  `server/src/progress/ladder.ts`.
- `public.ayah_progress` in `supabase/migrations/20261107000001_core_schema.sql` stores `box`,
  `next_review_on` and `last_reviewed_at`. `server/src/progress/revision.ts` applies the
  Leitner intervals `[1, 3, 7, 14, 30, 60]`.
- `public.quran_words` / `public.quran_roots` are imported reference data. Rows include location,
  lemma, root, part of speech, gloss and corpus segments. `server/src/roots/routes.ts` provides
  word/root data; translations and audio already come from the content API.
- `mobile/src/state/dailySession.ts` persists one local session per learner in `jariya.session`.
  `mobile/src/features/session/steps.ts` builds a fixed `read`, optional `review`, optional
  `root`, `reflect` list. `mobile/src/features/session/useSessionAction.ts` starts/resumes it and
  is used by `mobile/src/features/session/SessionButton.tsx` and
  `mobile/src/screens/today/TodaySwift.tsx`.
- Keep current account ownership/RLS, authenticated API conventions, learner-local date handling,
  retry behaviour and sign-out clearing. Existing Practice and Memorize entry points remain usable.
  The migration is additive: retain legacy columns and read compatibility until the FSRS clients
  are shipped and old app versions have aged out.

## 3. FSRS review model

### 3.1 Scheduler and stored state

Use FSRS-6 in the server as the single scheduling authority; pin an audited Node-compatible
implementation and its version in the implementation change. Use one fixed server-side parameter
set (no per-learner training in this release). Store the resulting scheduler card state for each
reviewable item, rather than re-deriving it on the phone.

Add these nullable fields to both `public.word_progress` and `public.ayah_progress`:

| Field | Type | Meaning |
|---|---|---|
| `stability` | `numeric(10,4)` | FSRS stability in days |
| `difficulty` | `numeric(8,4)` | FSRS difficulty |
| `fsrs_state` | `smallint` | FSRS card state: learning, review or relearning |
| `scheduled_days` | `int` | Last scheduled interval in whole days |
| `reps` | `int not null default 0` | Number of FSRS ratings |
| `lapses` | `int not null default 0` | Number of Again ratings from review |
| `last_rating` | `smallint` | Last rating: Again=1, Hard=2, Good=3, Easy=4 |
| `scheduler_version` | `smallint` | FSRS algorithm/parameter version used |

`word_progress.due_on` and `ayah_progress.next_review_on` remain the canonical local-calendar due
dates. `last_reviewed_at` remains the UTC event time on ayah rows; add the same field to
`word_progress`. Existing `state`, `streak`, `box`, `example` and memorization timestamps are not
removed in this migration. Keep `streak`/`box` populated during transition where current clients
need them; do not use them to calculate new intervals after FSRS is active.

Add `public.progress_review_events` to make retries idempotent: `id` UUID primary key,
`learner_id` foreign key, `item_type` (`word` or `ayah`), `item_key` text, `request_id` UUID,
`result` JSONB and `created_at`; enforce uniqueness on `(learner_id, request_id)` and add the same
learner-owner RLS protection as the progress tables. Every new mobile rating mutation sends a
stable `request_id` UUID and the server applies the rating and stores its result in the same
transaction. A replay returns the saved result without applying another rating. The updated
`/vocab/answer` client sends `request_id` too; older clients without one remain accepted during
rollout but cannot receive the same replay guarantee.

The first FSRS rating for an existing row initializes a card using the pinned library's new-card
state, while preserving its current due date until that rating is saved. The migration must not
invent historical ratings. A first rating for a newly taught word or newly memorized ayah creates
the FSRS card and schedules the next review. In a single transaction, validate item ownership and
item existence, read the current card, calculate FSRS state using the supplied learner-local date,
and write the rating and next due date. Reject invalid ratings and unknown/non-memorized ayah
reviews; duplicate rapid submissions must not apply a rating twice.

### 3.2 API

All routes below are authenticated under `/v1/learners/:id`. `date` is optional `YYYY-MM-DD`,
validated with the current `resolveToday` policy; the returned due dates are calendar dates.

- `GET /vocab/due?date=YYYY-MM-DD&limit=50` returns due path words:

  ```json
  {
    "date": "2026-11-17",
    "due": [{
      "item_type": "word", "key": "lemma", "lemma": "…", "gloss": "…",
      "example": "2:255:3", "due_on": "2026-11-16",
      "stability": 3.2, "difficulty": 5.1
    }]
  }
  ```

- `POST /vocab/words/:lemma/review` body
  `{ "rating": "again|hard|good|easy", "date": "YYYY-MM-DD", "request_id": "uuid" }`. Returns
  `{ "item_type":"word", "key":"…", "rating":"good", "state":"learning|mastered",
  "stability":3.2, "difficulty":5.1, "due_on":"2026-11-20", "last_reviewed_at":"…",
  "scheduled_days":3, "reps":2, "lapses":0 }`.
- `GET /reviews/due?date=YYYY-MM-DD&limit=50` returns one combined list of due word and ayah
  items, sorted by oldest due date first, then stable item-type/key order. This is the planner's
  review queue; a response includes `item_type`, `key`, `due_on`, and the display reference needed
  to open the item.
- Change `POST /hifz/:verse/review` to accept the same four-value `rating`. Return the updated
  ayah card using the common response fields. For rollout, accept legacy `{ "result":"good" }` and
  `{ "result":"hard" }` as aliases for Good and Hard, respectively; new clients send `rating` and
  `request_id`.
- Keep `POST /vocab/answer` available for the existing quiz. Its boolean answer maps
  deterministically to Again (incorrect) or Good (correct), then calls the same FSRS service. It
  accepts `request_id` and returns the existing `lemma`, `state`, `streak`, `due_on` fields plus the
  card fields above.

Every route calls `ownLearner` before accessing learner data, and uses the existing row-level
security model. Public Quran word metadata remains service-read reference data. Do not expose
service-role access to mobile.

### 3.3 Mobile hooks and review interaction

Add FSRS-aware API types/parsers and hooks in `mobile/src/api/vocab.ts` and `mobile/src/api/hifz.ts`:
`useVocabDue`, `useCombinedReviewsDue`, `useReviewWord` and update `useReview`. Mutations invalidate
due, summary, words, hifz and active session-plan queries. Parse defensively like existing API
modules; surface retry on network failure and never advance the review card until save succeeds.

Review cards reveal the answer before showing the four rating actions Again, Hard, Good and Easy.
The existing quiz remains a quick answer flow and maps correctness as above. Memorize's existing
ayah review screen becomes a mixed review queue when opened from the daily session; outside a
session it may continue to offer ayah-only reviews. Keep card order snapshotted for an active
session so refetches cannot reshuffle it.

## 4. Crucial words learning path

### 4.1 Catalog and ranking

Extend the vocabulary catalog in `server/src/progress/vocab.ts` (or a small
`server/src/progress/wordPath.ts` module called by it) without changing the existing Practice
quiz's content-word pool. The path catalog includes every `quran_words` lemma with a usable gloss,
including particles omitted by `VOCAB_POS`; maintain an explicit corpus-POS allowlist for
particles and validate it against the imported corpus.

Build one deterministic, cacheable catalog row per lemma with:

- lemma, gloss, part of speech and root (null roots are singleton groups);
- occurrence count across `quran_words`;
- distinct-surah count (`surahSpread`);
- a stable example location, chosen as the earliest Quran-order occurrence with a gloss.

Order particle lemmas before content-word lemmas. Within each class, group by root; rank groups by
summed occurrence count descending, then the union of distinct surahs descending, then root
letters. Inside each group rank lemmas by occurrence count descending, then distinct-surah count
descending, then lemma in stable lexical order. Null-root lemmas rank as their own group.
Frequency is the coverage proxy: one token belongs to one lemma, so summing the selected lemmas'
occurrences gives their share of all `quran_words` rows. Use the exact current corpus denominator,
not a rounded or hard-coded UI count.

### 4.2 Stages and teaching

Expose cumulative stages **First 50**, **First 150**, **First 300** and **First 500**. A stage's
coverage is the sum of occurrences for its cumulative ranked lemmas divided by all
`quran_words` rows, returned as a fraction and rendered as a percentage. Stage limits count lemmas;
root groups are a display grouping and may straddle a stage boundary.

Each path item is taught with:

1. its meaning/gloss and Arabic lemma;
2. a real Quran ayah containing the item, with a reference and translation from the existing
   content API;
3. word audio where the existing word-audio endpoint has a recording;
4. root and related forms when available from `server/src/roots/routes.ts`.

The learner explicitly marks the teaching item learned to start its FSRS card. This marks it
`learning` and immediately due for its first review; teaching alone does not manufacture a review
rating. Completing a stage means all items in that stage have been taught, not all mastered.
Stages unlock sequentially. Existing `word_progress` rows count as taught; no duplicate path
progress table is needed. Reuse `POST /learners/:id/vocab/words/:lemma/start` to mark an item taught;
extend its lemma validation to accept path-catalog particles and continue validating the supplied
example against `quran_words`. A word is “known” in the Reader only when its existing progress
state is `mastered`; `learning` remains distinguishable as in-progress, not known.

### 4.3 API and Reader display

- `GET /learners/:id/word-path?stage=50` returns
  `{ "stage":50, "stages":[{"count":50,"coverage":0.31},…],
  "items":[{"lemma":"…","root":"…","pos":"P","gloss":"…","occurrences":120,
  "surah_spread":48,"example":"2:1:1","verse_key":"2:1","state":"new|learning|mastered",
  "due_on":null,"group_key":"…"}] }`. Include the total catalog count and next cursor if a
  stage exceeds a page. A separate selected-item fetch may reuse existing word/root/content
  routes; do not duplicate Quran text or audio in learner progress rows.
- Extend or add `GET /learners/:id/vocab/known?chapter=2` returning mastered lemmas for that
  chapter. `mobile/src/api/vocab.ts` adds `useKnownWords`; `mobile/src/features/reader/ReaderScreen.tsx`
  passes the set to `mobile/src/features/reader/VerseTile.tsx`. Mark mastered words with a quiet,
  accessible, non-animated known indicator that does not recolor or obscure Quran text. The
  underlying lemma remains tappable and tajweed/recitation highlighting remains unchanged.

## 5. Rules-based daily session planner

### 5.1 Planner contract

Add a pure deterministic planner in `mobile/src/features/session/planner.ts`:

```ts
planSession(learner: PlannerLearner, date: string): DailySessionPlan
```

`PlannerLearner` is a snapshot containing the active learner profile (`kind`, `age_band`,
`child_mode`, level and goal), current due-review candidates, the next untaught word-path item,
available root/listen/challenge candidates, and compact persisted planner history. The date is a
validated learner-local `YYYY-MM-DD`. Identical input always yields an identical plan. The planner
uses no network request while selecting a shape and no model-generated content. Candidate content
must come from existing Quran, roots, word-path and audio APIs.

`DailySessionPlan` stores `date`, `shape`, ordered steps and stable content keys. Each step has a
kind, content reference, `todo|done|skipped` state and optional completion counts. The plan is a
snapshot: reopening Today or the app resumes that day's same plan and order. Due cards at the start
of a session are not replaced by a later refetch.

### 5.2 Selection rules

1. Put due reviews first on every shape, ordered oldest due date first with a stable tie-break.
   Reviews include both words and ayat. Review-heavy has the largest cap; light 2-minute has the
   smallest. Unserved due items remain due for the next plan and are never silently marked done.
2. Rotate the non-review session shape in this fixed cycle:
   `review-heavy → root → listen → challenge → light-2-minute → review-heavy`.
   If planner history exists, start after the learner's last planned shape; otherwise choose the
   initial shape using a stable hash of learner id and date. Never use random content ordering.
3. Shape content:
   - **review-heavy:** due queue first, then at most a short reading/reflection step;
   - **root:** due queue, then one root/related-form teaching item;
   - **listen:** due queue, then one word or ayah audio/listening task;
   - **challenge:** due queue, then one existing quiz/challenge task;
   - **light-2-minute:** a small due queue (if any) and at most one short item; no extra read or
     challenge task.
4. A skipped activity is recorded in planner history. If the same activity was skipped on the
   previous plan, do not select that activity again as the non-review step; use the next eligible
   shape in the rotation. A skipped review remains due, but the next plan uses the light cap for it
   rather than treating it as completed.
5. Missed days do not create a backlog of missed session steps. FSRS due dates already represent
   overdue work: after one or more missed local dates, include the bounded due queue first and
   choose review-heavy once, then continue normal rotation. Never increase the day's new-item count
   just to catch up.
6. Adult (`self`, `18_plus`) pools may use all available word/root/listen/challenge items. Child
   profiles (`kind='child'`, under-18 age band or `child_mode`) use shorter caps, simpler
   vocabulary, concrete root/meaning tasks and audio-first options; omit adult-only text-heavy
   challenge variants. A missing eligible pool drops that non-review step rather than creating an
   empty screen.

Suggested initial caps to validate with the owner: adult normal review 8, review-heavy 12, light 3;
child normal 5, review-heavy 8, light 2; at most one new teaching/challenge item per plan. These
are policy defaults, not hard constraints on FSRS due dates.

### 5.3 Daily session integration

Replace fixed content selection, not the existing navigation/resume contract:

- Extend `StepKind` / persisted session types and actions in `mobile/src/state/dailySession.ts` to
  retain the chosen shape, content keys, review order and recent planner history. Preserve
  `sessionFor`, `start`, `complete`, `skip`, `clear`, learner isolation and local-midnight expiry.
- `mobile/src/features/session/useSessionAction.ts` requests due word/ayah data and profile/path
  candidates, calls `planSession` once when starting, snapshots the result and continues to route
  to the first pending step. It still uses `readStart` for a selected read step.
- Update `mobile/src/features/session/steps.ts`, `mobile/src/features/session/navigate.ts`,
  `mobile/src/features/session/SessionBar.tsx`, `mobile/src/features/session/SessionSummary.tsx`
  and the relevant route screens to support planned step kinds and counts. The review route accepts
  the snapshotted mixed queue. Existing `read`, `root` and `reflect` screens are reused where
  selected; add focused word-path, listening and challenge step surfaces only where an existing
  screen cannot render the selected item.
- Update both Today entry points:
  `mobile/src/features/session/SessionButton.tsx` and
  `mobile/src/screens/today/TodaySwift.tsx`. On session start, show a loading/retry state while
  required plan inputs are loading; do not silently create a partial plan on a transient error.
- Keep session state local and clear it on sign-out through `mobile/src/state/reset.ts`. Planner
  history is bounded to the last few plans and contains no Quran content, only dates, shape and
  skipped/completed kinds.

## 6. Exact files and tables to change when implementing

**Migration**

- Add `supabase/migrations/20261117000001_fsrs_word_path_planner.sql`.
- Alter `public.word_progress` and `public.ayah_progress` with the FSRS fields in §3.1, constraints
  and due indexes on `(learner_id, due_on)` / `(learner_id, next_review_on)` as needed. Create
  `public.progress_review_events` as specified in §3.1 with owner RLS and uniqueness for
  idempotency. Preserve existing progress primary keys, RLS policies and grants. No new path
  catalog table is required.

**Server**

- Change `server/src/progress/vocab.ts` for the path catalog, due and review routes, existing answer
  compatibility and mastered-lemma query.
- Change `server/src/progress/routes.ts` and `server/src/progress/revision.ts` for FSRS ayah
  reviews and legacy `result` compatibility; add a shared scheduler module such as
  `server/src/progress/fsrs.ts`.
- Add `server/src/progress/wordPath.ts` only if it keeps ranking/cache logic clearer than
  `vocab.ts`; reuse `quran_words`, `quran_roots`, `server/src/roots/routes.ts` and current content
  routes.
- Change/add tests in `server/test/progress/vocab.test.ts`,
  `server/test/progress/progress.test.ts`, and new `server/test/progress/fsrs.test.ts` /
  `server/test/progress/wordPath.test.ts`. Update server dependencies/lockfile only for the pinned
  FSRS library.

**Mobile**

- Change `mobile/src/api/vocab.ts` and `mobile/src/api/hifz.ts` for parsers, due hooks and rating
  mutations; add planner input/query hooks in `mobile/src/api/queries.ts` if learner profile
  selection belongs there.
- Change `mobile/src/state/dailySession.ts`,
  `mobile/src/features/session/useSessionAction.ts`,
  `mobile/src/features/session/steps.ts`,
  `mobile/src/features/session/navigate.ts`,
  `mobile/src/features/session/SessionBar.tsx`,
  `mobile/src/features/session/SessionSummary.tsx`,
  `mobile/src/features/session/SessionButton.tsx`,
  `mobile/src/screens/today/TodaySwift.tsx` and relevant session route files.
- Add `mobile/src/features/session/planner.ts`; add a word-path screen/hook under
  `mobile/src/features/practice/` and its Expo Router route; add a shared FSRS rating component for
  word and ayah review.
- Change `mobile/src/features/reader/ReaderScreen.tsx`,
  `mobile/src/features/reader/VerseTile.tsx` and
  `mobile/src/features/reader/WordSheet.tsx` for known markers and path entry.
- Add/update tests in `mobile/src/api/__tests__/vocab.test.ts`,
  `mobile/src/api/__tests__/hifz.test.tsx`,
  `mobile/src/features/session/__tests__/session.test.ts`,
  `mobile/src/features/reader/__tests__/reader.test.tsx`,
  and new planner/path component tests. Keep React Native and SwiftUI Today surfaces in parity.

## 7. Build order

1. Owner confirms FSRS version/parameters, ranking rules, stage semantics and session caps.
2. Implement the server scheduler as a pure function with golden/determinism tests; add the
   additive migration and seed no fabricated review history.
3. Add server rating, due and path routes; test authorization, validation, date boundaries,
   concurrency/idempotency and legacy route compatibility.
4. Add mobile API parsers/hooks and a four-rating interaction; verify save failures do not advance
   cards.
5. Add ranked path stages and teaching flow, using the existing reader, roots, Quran text, audio and
   word progress APIs. Add the Reader known marker.
6. Implement/test `planSession`, persist plan snapshots and integrate the new steps into session
   navigation, Today and review.
7. Roll out in this order: database migration, server, mobile. Monitor old-client writes during
   the compatibility period, then remove the ladder/Leitner scheduling code in a separate change
   after the owner approves retirement.

## 8. Verification

**Server unit/integration tests**

- FSRS: fixed inputs produce stable card results; each rating is distinct; Again increments lapse
  correctly; due dates use the supplied local date; first rating initializes legacy and new cards;
  invalid rating/date/item fails without modifying progress.
- Vocab and hifz: due endpoint returns only due rows in stable order; rating endpoints persist all
  scheduler fields; owner isolation remains intact; old `correct` and `{result}` clients still
  work; repeated/concurrent request behaviour is safe.
- Word path: particles precede content words; same-root lemmas group; frequency, surah-spread and
  lexical tie-breaks are deterministic; exact stage counts and cumulative coverage are correct;
  null roots and absent glosses are handled; an example location contains the lemma.

**Mobile tests**

- API parsers tolerate malformed/partial payloads and preserve date/rating values; mutations
  invalidate the right caches and keep a failed rating retryable.
- Planner tests cover every shape, rotation and stable initial offset; due-first ordering and caps;
  skipped-activity adaptation; missed-day recovery without backlog growth; adult/child pool
  filtering; empty pools; same input yielding an identical plan.
- Daily session tests cover snapshot persistence, resume, skip/complete, local date rollover,
  sign-out clearing, mixed review order and route selection.
- Word path tests cover stage navigation, teaching/example/audio fallbacks, and existing words
  counting as taught. Reader tests cover mastered marker, no marker for new words, accessibility,
  and unchanged word/audio/tajweed interactions.
- Run server `npm test`, `npm run typecheck`, and `npm run build`; run mobile Jest and typecheck.
  Device-check the five session shapes in adult and child profiles, plus review offline/retry and
  Reader display in both React Native and SwiftUI paths.

## 9. Open questions for the owner

1. Confirm FSRS-6 and approve the pinned Node library/version and a fixed default parameter set.
   Should parameters be calibrated later, and should state remain server-only?
2. Confirm whether legacy vocabulary quiz correctness should map to Again/Good, or whether all
   Practice reviews must show the four explicit rating buttons.
3. Which corpus part-of-speech tags count as particles for the path, and should pronouns be in the
   particle-first group?
4. Confirm that stages count lemmas (not root families), may split a root group at stage
   boundaries, and unlock when items are taught rather than mastered.
5. Confirm denominator and display rounding for stage coverage (all 77,429 imported word rows vs
   only rows with a lemma/gloss), and whether root-group occurrence sums are the desired ranking.
6. Confirm “known” means `mastered` only in the Reader, or whether `learning` items should also
   receive a visible marker.
7. Approve adult/child daily caps (proposed adult 8/12/3, child 5/8/2) and the one-new-item limit.
8. Should the session planner/history sync across devices? This design stores bounded planner
   history with the current local session; cross-device adaptation would require a server history
   table and outcome endpoint.
9. Confirm whether missed-day recovery should use review-heavy after any missed date, as proposed,
   or after a longer gap, and whether a learner may opt out of any shape.
10. Confirm whether mixed word-and-ayah review should replace the current `/review` screen in all
    contexts or only when opened from Today.
