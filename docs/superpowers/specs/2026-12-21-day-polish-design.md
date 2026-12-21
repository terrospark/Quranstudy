# Day polish: memorize credit, child Settings, short sign-up, adhkar ring, plain copy

Date: 2026-12-21 · Branch `feat/day-polish` (off `integration/lock-and-portion-ways`, PR #57)

## Why

The founder tested Build 16 (child Quran Lock + Daily Portion ways) and asked for: memorizing
that always goes through the Memorize engine, a working Settings button on a child's device, a
shorter sign-up for new Learners, a way to add Hisnul Muslim to the day, a new bug audit, and
copy that does not read as machine-written. "Be creative" (2026-12-21).

## Analysis (what the code does today)

All paths are under `mobile/` unless noted.

1. **Child Settings does nothing on Today.** iOS Today is SwiftUI (`src/screens/today/TodaySwift.tsx:27-40,82`);
   its header button calls `router.navigate('/settings')` with no child check. `app/_layout.tsx:124-128`
   puts `settings`, `prayer-settings`, `customize` behind `<Stack.Protected guard={!isChild}>`
   with no `redirectTo`, so expo-router drops the navigation silently. Read works because it uses
   `src/ui/ProfileButton.tsx:33` (`child ? '/child-menu' : '/settings'`). Same bug:
   `src/ui/swift/SwiftScreen.tsx:105-112` (`ProfileToolbarButton`, used by `JourneySwift.tsx:480`,
   `ReadSwift.tsx:246`), `src/features/prayer/PrayerCardSwift.tsx:63`, `src/features/prayer/PrayerCard.tsx:47`.
2. **Memorize credit gaps.** All Daily Portion entry points go through
   `src/features/portion/openMemorizePortion.ts` → `/memorize/method?...&daily=1`, and only
   `DailyRunTicker` (`src/features/methods/DailyRun.tsx:30-70`) sends `way: 'memorize'`. No tick list
   bypasses the engine. But the engine runs without credit when started from the Memorize tab's
   weekday-plan row and centre tap (`src/features/methods/TodayNewAyat.tsx:71-76`,
   `src/screens/practice/MemorizeOrbits.tsx:233-236`, no `daily=1`) or from "Learn new ayat"
   (`TodayNewAyat.tsx:58`). The ticker also credits at the summary step before the test is saved
   (`MethodSession.tsx:306`).
3. **Sign-up is long and asks twice.** `app/welcome.tsx`: (who it's for) → Arabic level → Make it
   yours (`LookStep.tsx`: theme, mode, Arabic size) → portion (`PortionStep.tsx`: unit incl. Minutes,
   amount, 3 display switches; no Read/Memorize/Either) → Start. Then profile
   (`app/setup.tsx` → `src/features/family/CreateProfileForm.tsx`: name, goal of 4 cards, 18+) which
   pushes the full `/family/daily-goal` page (`src/features/portion/PortionPage.tsx`, up to 7
   decisions). About 4 screens and 6-10 decisions before the first ayah; portion chosen twice; goal
   "Memorise it" does not set the portion; `CreateProfileForm.tsx` copy is hard-coded English.
   `FirstRunReminders.tsx` then shows a reminders sheet; its lead (`firstRunLead`) says "Both
   reminders" over three switches.
4. **Hisnul Muslim** is already complete in the app (`app/adhkar/*`, `src/features/adhkar/*`, 132
   chapters), with a Today card (`AdhkarCard.tsx`, time-of-day suggestion in `logic.ts`) and an
   off-by-default once-a-day reminder (`adhkarOfDay.ts`). It is not part of the Daily Portion or
   either lock. Finishing a part shows `ClosingLeaf` in `app/adhkar/[id].tsx:473`.
5. **Copy.** English strings live in `shared/strings/en.json` (generated into
   `mobile/src/i18n/generated/catalog.ts`) plus hard-coded copy in some screens. Lines that read
   machine-written include: "Build your connection with the Quran, one day at a time.", "Continue
   your journey", "Your journey", "Sign in to continue your Qur'an journey.", "Small and steady is
   the point.", "One gentle reminder a day, at a different blessed moment each time.", "The first one
   will come at a moment of its own choosing.", "Your journey begins", "kept up gently", "see how
   Arabic meaning unlocks", long `askLead` / `portionGuestNote`.

## Goals

- Every Memorize engine run on ayat in today's memorize slice credits the Daily Portion, wherever
  it was started; credit lands when the Hifz test is saved, not before.
- Every Settings/profile button on a child's device opens the child menu; nothing on a child's
  device silently does nothing.
- A new Learner reaches the first ayah after 3 short screens and answers the Daily Portion once.
- A Learner can add "morning and evening adhkar" to their day; a parent can make it count towards a
  child's lock.
- English copy rewritten where it sounds generated; no new copy that does.
- A bug audit of the branch after the changes, with fixes.

## Non-goals / anti-goals

- No analytics, tracking or crash SDKs (CLAUDE.md). "Analysis" here means the findings above.
- No change to how Quran text or adhkar text is shown. Adhkar text stays as the book has it.
- Adhkar never blocks an adult's day or self-lock. It must not make the day feel harder to finish.
- Do not translate new copy by machine into ar/ha; new keys get English and are flagged for
  translators in the usual way.
- Flutter `app/` is not changed.

## Approaches considered

1. **Adhkar as its own optional ring on Today (chosen).** A separate, light step beside the Daily
   Portion; counts for a child's lock only when the parent turns it on. Keeps the Daily Portion's
   meaning (Quran) and ADR 0006 intact.
2. Adhkar as a third "way" of finishing the Daily Portion. Rejected: reading adhkar would finish a
   Quran portion.
3. Adhkar only as a sign-up choice that turns on the reminder. Rejected as too small: it adds nothing
   the reminders sheet does not already do.

Sign-up: (a) cut to 3 screens and move look settings to a later Today card (chosen); (b) keep the
welcome and only drop the second portion page. (a) answers "simplify" fully.

## Design

### A. Child device Settings
- `SettingsToolbarButton` (TodaySwift) and `ProfileToolbarButton` (SwiftScreen) check
  `useIsChildDevice()` and go to `/child-menu`, as `ProfileButton` does.
- Prayer card city row: not tappable on a child's device (shows the city, if any, as plain text).
- Add `redirectTo` is not used; each button is fixed at the source. A test per button.

### B. Memorize always credits through the engine
- One helper decides credit: a finished run credits the Daily Portion when any of its ayat are in
  today's memorize slice and not ticked; only those ayat are sent. `DailyRunTicker` becomes that
  helper's caller for every `MethodSession`, not only `daily=1` (weekday plan, centre tap, Learn new
  ayat).
- It sends after the test is saved (`submit.status === 'saved'`), not at summary mount.
- Runs entirely outside the slice send nothing and show no error (today they would 400).
- Server unchanged: `/daily-portion/done` already rejects keys outside the slice; the client filters
  first.
- Builder's calls: a partly-inside run sends only its in-slice, unticked keys (the server takes
  per-ayah ticks); one send per finished session, retried by the existing outbox; the slice comes
  from the cached Daily Portion query (`pageTickKeys` as `DailyRunTicker` does today).

### C. Sign-up in three screens
1. "How well do you read Arabic?" (existing 3 cards).
2. "What should your day be?": Read / Memorize / Both, each with a preset amount (Read: 1 page,
   Memorize: 3 ayat, Both: both) and a "Change" link to the full portion page; one switch "Add
   morning and evening adhkar".
3. Start (existing recap + first step).
- "Who is this for?" stays when the family flag is on.
- Look settings (theme, mode, Arabic size, display switches) move to a one-time "Make it yours" card
  on Today shown after the first finished day; dismissable. New sign-ups only (flag set by the new
  welcome), per device, never on a child's device.
- Profile: name + 18+ only; goal question removed (the welcome answered it). The goal is still
  stored and read elsewhere (session steps, `TargetThread`, profile API), so it is derived:
  Memorize/Both → `memorize`, Read → `daily_reading`, Arabic level Beginner → `learn_to_read`.
- Memorize start for a new Learner: the portion page's existing default start; an existing
  account's server settings win over a pending welcome choice (as today). After the profile the
  pending welcome choice is saved; the full portion page is not pushed again.
- `CreateProfileForm.tsx` copy moves into `shared/strings/en.json`.
- The pending portion saves ways (read/memorize/either) and the adhkar choice, not only unit/amount.

### D. Adhkar ring
- A Learner setting `include_adhkar` (default off), on `daily_portion_settings` (server migration).
- When on, Today shows a small adhkar step under the portion: "Morning adhkar" from Fajr until
  Dhuhr, "Evening adhkar" from Asr until Isha (same windows as `logic.ts`), ticked when the part is
  finished (`ClosingLeaf` reached for chapter 27 morning/evening slot). Done state per slot per day.
- Server records it: `POST /v1/learners/:id/daily-portion/adhkar {slot, date}` → `adhkar_morning` /
  `adhkar_evening` booleans on `daily_portion_days`.
- Child lock: parent toggle "Adhkar counts too" on the child's Quran Lock page
  (`quran_lock_settings.require_adhkar boolean not null default false`). When on, the server's lock
  state (`server/src/quranLock/state.ts`) treats the day as complete only when the portion is
  complete AND the morning OR the evening adhkar is done that day (decided by the founder
  2026-12-21: either one counts; the server needs no prayer times).
- Source of truth: the server row. The client calls the adhkar route when `ClosingLeaf` is reached
  for chapter 27 morning/evening (through the offline outbox, idempotent upsert); the local
  progress map stays for display only. The child's device uses the same Learner routes it already
  uses for `/daily-portion/done`.
- One migration for all of D: `daily_portion_settings.include_adhkar`,
  `daily_portion_days.adhkar_morning` / `adhkar_evening`, `quran_lock_settings.require_adhkar`;
  server-only writes as in the neighbouring migrations.
- Adult self-lock: unchanged.
- Turned on from: sign-up switch, portion page, Settings > Reminders sits beside the existing
  once-a-day reminder.

### E. Copy pass
- Rewrite English values across all of `shared/strings/en.json` (the Analysis list is examples, not
  the whole list) and hard-coded English in `mobile/` screens touched by this work: short, concrete, no "journey", "gentle", "blessed moment", "unlock",
  "seamless", em-dash asides, or cheerleading. Keys keep their names. Regenerate with
  `cd shared && npm run gen`; update `src/__tests__/copy.golden.test.ts` snapshot.
- ar/ha values for rewritten keys are left as they are.

### F. Bug audit
- After A-E, a review pass across the branch diff against `main` (server, mobile, lock: PR #57 plus
  this work), with fixes and tests. Stops when the confirmed findings are fixed; unconfirmed ones
  are listed for the founder.

## Constraints

- Every change has tests (server vitest incl. DB tests; mobile jest for state/logic).
- Strings only via `shared/` and `npm run gen`. Protected terms unchanged.
- Migrations additive, new timestamp after `20261220000003`.
- Child lock decisions stay on the server (RLS + `server/src/quranLock/state.ts`).

## Left to the builder

- Exact preset amounts, layout of the welcome "day" screen, where the "Make it yours" card sits.
- Wording of rewritten copy, within the rules above.
