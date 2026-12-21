# Daily Portion: two ways to complete it (read or memorize), and a juz unit

Status: design, 2026-12-20. Founder asked for it the same day ("multiple ways of completion: memorize, or read, with a clear selection page; ayahs, pages or juz"). Amends ADR 0006.

## Intent

Today the Daily Portion can only be completed by reading, and only counted in ayahs, pages or minutes. A Learner whose main work is Hifz has to read a separate portion to keep the streak and to open Quran Lock. After this change a Learner chooses **how** the day is completed:

- **Read**: read today's ayat (as now).
- **Memorize**: memorize today's ayat.
- **Either**: both are offered each day; the first one finished completes the day. The other is extra.

Reading can be counted in **ayahs, pages or juz** (minutes stays as it is). Memorizing can be counted in **ayahs or pages**.

The server still decides that a day is done (ADR 0001, ADR 0006), so the streak, the done screen and Quran Lock follow whichever way was used, with no change to the lock.

## Non-goals

- Changing the Memorize tab's weekday plan (it stays on the phone, separate from the Daily Portion).
- Changing Review scheduling.
- A juz unit for memorizing. Half-juz and quarter-juz amounts.
- Minutes for memorizing.
- Banking extra work for tomorrow (ADR 0006 stays: tomorrow starts where the Learner stopped).

## Anti-goals

- A day that the phone alone declares done.
- Any Quran Arabic typed into code, strings or fixtures. Portions are verse keys only.
- Calling an ayah "memorized" because one session was finished. A finished session makes it **learning**; the Learner still marks it memorized in Memorize, and Review starts from there.

## Rules

1. `ways` is `read`, `memorize` or `either`. Default and every existing Learner: `read`.
2. Each way has its own unit, amount, start and position. Finishing the read slice moves the read position; finishing the memorize slice moves the memorize position. Neither moves the other.
3. Each way has its own slice for the day, fixed (anchored) the first time the Learner ticks an ayah in it that day, as the read slice is today.
4. The day is **completed** the moment every ayah of one enabled way's slice is ticked. `completed_by` records which way did it first and is never changed afterwards.
5. Streak and streak badges are given once, on that first completion.
6. Finishing the second way the same day is allowed: it moves that way's position and is shown as extra. It gives no second streak day.
7. A memorize tick also makes the ayah `learning` in the Hifz record if it was `new` or absent (never lowers `memorized`), and counts in `hifz_days`.
8. Juz (reading): the slice is `amount` whole juz starting with the juz that holds the start position, wrapping from juz 30 to juz 1. Amount 1–30.
9. Pages (memorizing): whole Mushaf pages, same rule as reading by pages.
10. One tap may tick many ayat (a whole page). Needed because a juz is far too many single taps.
11. Changing `ways` or a way's amount mid-day does not un-complete a completed day.
    An undo on `/daily-portion/log` (a negative reading amount) reopens the day only if memorizing did not also finish it; when it did, the day stays completed and `completed_by` becomes `memorize` (`daily_portion_days.memorize_finished`).
12. Quran Lock treats a portion as completable when `ways` includes memorize, or the read unit is ayahs, pages or juz.

## Server contract

All under `/v1/learners/:id`. Field names snake_case as today. Everything new is optional, so an old client keeps working.

### Database (one new migration)

`daily_portion_settings`:
- `unit` check gains `'juz'`.
- `ways text not null default 'read'` check in (`read`, `memorize`, `either`).
- `memorize_unit text` check in (`ayahs`, `pages`), nullable.
- `memorize_amount int` check 1–50, nullable.
- `memorize_start_position text`, `memorize_position text`, nullable.
- check: `ways = 'read'` or (`memorize_unit` and `memorize_amount` not null).

`daily_portion_days`:
- `completed_by text` check in (`read`, `memorize`), nullable. Backfill `'read'` where `completed`.
- `memorize_done int not null default 0`, `memorize_from text` nullable.

`daily_portion_ayah_done`:
- `way text not null default 'read'` check in (`read`, `memorize`); primary key becomes (learner_id, local_date, verse_key, way).

Same RLS and grants as the tables have now. SQL test in `supabase/tests/database/`.

### `PUT /daily-portion`

Body gains: `unit` may be `juz` (amount ≤ 30 then); `ways`; `memorize_unit`; `memorize_amount` (ayahs ≤ 50, pages ≤ 10); `memorize_start_position` (same pattern as `start_position`).
- `ways` of `memorize` or `either` with no memorize unit and amount (sent or already stored) → 400.
- Fields not sent keep their stored value.
- A changed `memorize_start_position` resets `memorize_position`, as `start_position` does for `position`.
- Default memorize start when none is given: `78:1`.

### `GET /daily-portion`

Answer gains:
- `settings.ways`, `settings.memorize_unit`, `settings.memorize_amount`, `settings.memorize_start_position`.
- `memorize`: `{ from, to, keys, total, done, remaining }` or `null` when `ways` is `read`.
- `portion` is `null` when `ways` is `memorize`.
- `today.completed_by`: `read`, `memorize` or `null`. `today.memorize_done`: number.

### `POST /daily-portion/done`

Body: `{ verse_key?, verse_keys? (1–300), way? ('read' default | 'memorize'), date?, request_id? }`. Exactly one of `verse_key` / `verse_keys`.
- Every key must be in that way's slice for the day, else 400 as today. A way that is not enabled → 400.
- Idempotent per key and per `request_id`, as today.
- Applies rules 4–7. Answers the same view as GET plus `new_badges`.

### Others

- `GET /daily-portion/history`: each day gains `completed_by`.
- `QuranMeta` gains juz lookups (`juzOf(key)`, `juzKeys(juz)`), loaded from Quran Foundation through the content client and cache like the page lookups. No juz table is typed into the code.
- Goal adaptation (`adaptReadingGoal`) leaves a juz goal alone.
- Account export includes the new columns.
- Quran Lock (`server/src/quranLock/routes.ts`): the "completable goal" test follows rule 12. Nothing else in the lock changes.

## App

### Types

`DailyPortionUnit` gains `"juz"`. New `PortionWays = "read" | "memorize" | "either"`. `DailyPortionSettings` gains `ways`, `memorizeUnit`, `memorizeAmount`. `DailyPortionState` gains `memorize: DailyPortionSlice | null`. `DailyPortionToday` gains `completedBy`. Unknown values from the server fall back to `read` / `null`.

### Page 1: "Your Daily Portion" (`/portion`)

The one place a portion is chosen. `/family/daily-goal` shows the same page, so every existing link still works.

1. **How will you complete your day?** Three large choices, one line each:
   - Read — "Read today's ayat."
   - Memorize — "Memorize today's ayat."
   - Either — "Read or memorize. The first one you finish completes your day."
2. **Reading** (shown for Read and Either): unit Ayahs · Pages · Juz, a stepper, where to start, and a pace line: "At this pace you finish the whole Quran in about 7 months."
3. **Memorizing** (shown for Memorize and Either): unit Ayahs · Pages, a stepper, the surah to start from, and a pace line: "At this pace you memorize the whole Quran in about 5 years."
4. A plain summary just above Save: "Each day: read 2 pages, or memorize 3 ayat. The first one you finish completes your day."
5. Reminder time stays as it is.

Pace is a pure function with tests: 6,236 ayat, 604 pages, 30 juz; shown in days under 60 days, months under 24 months, else years.

Stepper limits: read ayahs 300, pages 40, juz 30; memorize ayahs 30, pages 5.

### Page 2: "Today" chooser (`/portion/today`)

Shown from Today's main button when `ways` is `either`. Two cards, Read and Memorize, each with the range (surah name and ayah numbers from existing helpers), a progress ring, and one button ("Start reading" / "Continue reading" / "Start memorizing" / "Continue memorizing"). A finished card shows a tick; the other card then says "Extra for today". A link at the bottom: "Change my Daily Portion".

With one way only, Today's main button goes straight to the reader or to the memorize session, as now.

### Today hero (both `PortionHero` and `PortionHeroSwift`)

- `read`: as now.
- `memorize`: amount and range of the memorize slice; button "Start memorizing" / "Continue memorizing".
- `either`: both amounts on one card ("Read 2 pages · or memorize 3 ayat"), the nearer-to-done way first; button "Choose how" → Page 2. After completion: "Done by reading" or "Done by memorizing".

### Reading by pages or juz: one tap per page

In the reader, when the ayat in view belong to today's read slice and the unit is pages or juz, a "Mark this page read" button ticks every ayah of today's slice on that Mushaf page in one request (`verse_keys`). Single-ayah ticks stay.

### Memorizing today's slice

- The memorize button opens the existing method session (`/memorize/method`) on the first unticked ayat of today's memorize slice, same surah only per run, with a marker that this run belongs to the Daily Portion.
- When a run ends (after its test step), the app sends the run's ayat as memorize ticks (`way: 'memorize'`), through the outbox so it works offline.
- More ayat left in the slice → the summary offers "Next ayat" and the count ("3 of 5 today").
- The Memorize tab shows a "Today's Daily Portion" row above the weekday-plan rows when `ways` includes memorize.

### Done and unlock

- `/done` says which way completed the day and offers the other way as extra.
- The optimistic unlock of Quran Lock (`unlockForToday`, `markSelfLockDone`) fires when either way's `remaining` reaches 0.
- Onboarding's portion step gains the Juz unit. The way is chosen later on Page 1 (onboarding stays short).

### Strings

All new words in `shared/strings/{en,ar,ha}.json`, generated. Arabic and Hausa need a native check before release.

## Docs

- ADR `docs/adr/0028-daily-portion-ways.md` (0026 and 0027 are taken on the Quran Lock branches): amends ADR 0006 — "reading alone completes" becomes "one chosen way alone completes".
- `CONTEXT.md`: Daily Portion gains **Way** (Read, Memorize, Either); unit list gains juz.
- `docs/PLAN.md` API section.

## Order of work

1. Server: migration, juz lookups, rules, routes, tests. Fixes the contract above.
2. App data layer: types, parsing, mutations (bulk tick, memorize tick), pace function, unlock hooks, tests.
3. App pages: Page 1, Page 2, both heroes, done screen, onboarding juz, strings.
4. Reader page tick; memorize session hook-up; Memorize tab row.
5. Docs.

## Limits

- A method session covers at most 3, 5 or 1 ayat per run, so a large memorize amount takes several runs.
- A Learner on an old app version sees only the read portion; with `ways = memorize` set from another phone they see no portion until they update.
- Reading a whole juz still means one tap per page (about 20).
