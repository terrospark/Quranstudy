# Jariya in Expo, stage 2: Memorize, Family with parent controls, Account, Now playing

Status: approved in conversation, written for review · 2026-11-09

Builds on stage 1, documented in `2026-11-08-expo-rewrite-stage1-design.md`. Everything there still applies, including:
- the libraries;
- the Expo Go only rule;
- the tokens from `2026-11-08-ux-foundation-design.md`;
- contrast;
- no spinners;
- Quran text never animates, blurs or glows;
- every screen shows a retry card when the server can't be reached.

## 1. Why

Stage 1 gave the Expo app Today and the reader. Memorize and Family are still placeholders, and the account tools exist only in Flutter. The user also wants parents to guide their children:
- set their goals;
- move them up a learning path (alphabet → reading → memorization);
- later, quizzes and vocabulary.

## 2. Decisions

| Topic | Decision |
|---|---|
| Review | Focused session: one ayah at a time, full screen, recite then reveal, optional recitation check, then "I struggled" / "I remembered", ending with a Ripple summary |
| Family scope | Profiles, add a child, and parent controls per child: path stage, main goal, daily portion, memorization target, progress view, edit/remove |
| Memorization target | A juz or a surah range, with an optional weekly pace of new ayat. Stored on the server (new) |
| Now playing | Closing the reader keeps recitation playing. A glass mini player above the tab bar controls it. This replaces stage 1's "stop on close" |
| Remaining stages | 3 Learning: alphabet lessons, quizzes (letters, words, ayah recall) and vocabulary, all following the parent-set path. 4: child mode, onboarding and reminders, then retire Flutter |

## 3. Memorize tab

- **Header:** `LargeTitle` "Memorize" with the profile button.
- **Summary chips:** Memorized, Learning, and Due today, all from `/v1/learners/:id/hifz/summary` and `/hifz/due`.
- **Target card (when a target is set):**
  - shows the scope label ("Juz 30", or "Al-Mulk – An-Nas");
  - shows memorized and total ayat in scope, with a progress ring;
  - when a weekly pace is set, shows the pace state:
    - "On pace" when the ayat memorized in the last 7 days ≥ the pace;
    - otherwise "N behind this week".
- **No target:**
  - for a parent viewing a child, a card says "Set a memorization target" and links to the child page;
  - for an adult on their own profile, it links to the target sheet.
- **Quran sky:**
  - 114 stars laid out like the Flutter `quran_sky.dart`, keeping its geometry (port `hifz/domain/sky.dart`);
  - star brightness follows the memorized share for that surah;
  - stars twinkle gently only when motion is allowed and the tab is active;
  - tapping a star opens `/memorize/surah/[id]`.
- **Start review:** the primary button "Start review (N due)" opens `/review`. When nothing is due it is disabled, with "Nothing to review today".
- **Surah page (`/memorize/surah/[id]`):**
  - the surah's ayat as a grid of numbered cells, coloured by status (new = outline, learning = accent 40%, memorized = accent);
  - tapping a cell cycles new → learning → memorized, calls `POST /v1/learners/:id/hifz` with `{ items: [{ verse_key, juz }], status }` (match the Flutter repository body), and fires `haptics.tick`;
  - the change is optimistic, with rollback on error.

## 4. Review session (`/review`, full screen)

- **Data:** the due list from `/hifz/due`. Each ayah's text comes from `/v1/content/verses/:key` (cached per key).
- **Card:**
  - A glass card shows the surah name and ayah number, with the prompt "Recite from memory".
  - **Reveal** (`haptics.reveal`) cross-fades the hidden state into the Uthmani text (AmiriQuran, static) and the translation. Only the cover fades; the Quran text never animates.
  - **Play** is available after reveal. It plays the ayah through the player's single-clip path (`playWord`-style with the ayah audio URL), and does not touch a chapter session.
- **Answer:**
  - "I struggled" posts `result: 'hard'`; "I remembered" posts `result: 'good'`, both to `POST /hifz/:verse/review` with the local date.
  - `haptics.tick` fires, then the next card slides in (`springs.smooth`, or a fade under Reduce Motion).
- **Progress:** "3 of 12", shown at the top.
- **Close:** with confirmation if mid-session. Answers already given are kept.
- **Summary:**
  - a Ripple with one ring per remembered ayah (max 7), plus "You remembered N of M";
  - "Done" returns to Memorize and refetches the summary and due list.
- **Errors:**
  - A failed review post keeps the card, shows an inline retry, and fires `haptics.warn`.
  - A verse that fails to load shows a retry inside the card.

## 5. Family tab and parent controls

**Family tab**
- One glass card per learner from `/v1/me`, showing:
  - the nickname and avatar initial;
  - the path stage chip;
  - "N-day streak" and "N stars";
  - the target progress line, when a target is set.
- The active learner shows a check.
- Tapping a card makes it active, with `haptics.select`, and the app follows it: Today, Read and Memorize all use `useActiveLearnerId`.
- Each child card has a chevron that opens `/family/[id]`. The adult's own card opens their own goals page, which is the same screen.
- "Add a child" opens a sheet with these fields:
  - nickname (1–30 characters);
  - age band (under 13 / 13–17);
  - path stage;
  - main goal.

  It calls `POST /v1/learners` with `kind: 'child'`. When the server requires parental consent (`/v1/consent` status not `granted`), the sheet first calls `POST /v1/consent/request` and shows "We've emailed you a link to confirm. Open it, then come back." with a "Check again" button that re-reads `/v1/consent`. The child is created once consent is granted. Match the Flutter `profiles_screen.dart` and `consent_panel.dart` flow and copy.
- "Learn to read" is shown as a "Coming in the next update" card (stage 3).

**Child page (`/family/[id]`)**
- **Header:** the nickname, and an "Edit" button that edits the nickname and age band through `PATCH /v1/learners/:id`.
- **Path:** a vertical stepper with five stages, mapped from the server `level`:

  | Level | Shown as |
  |---|---|
  | `cannot_read` | Starting out |
  | `learning_letters` | Learning letters |
  | `reads_slowly` | Reading slowly |
  | `reads_fluently` | Reading fluently |
  | `memorizing` | Memorizing |

  Tapping another stage asks "Move [name] to [stage]?" and then sends `PATCH { level }`. The current stage is accented.
- **Main goal:** a segmented control (Learn to read / Understand / Memorize / Daily reading) that sends `PATCH { goal }`.
- **Daily portion:** a unit (ayat / pages / minutes) and an amount stepper, sent with `PUT /v1/learners/:id/daily-portion` using the same body as Flutter's `DailyPortionSetupSheet`.
- **Memorization target:**
  - the current target, or "Not set";
  - a sheet to choose either "A juz" (1–30) or "Surahs" (from–to pickers, from ≤ to), plus an optional weekly pace (1–50 new ayat a week, or off);
  - saved with `PUT /v1/learners/:id/hifz/target`, and cleared with `DELETE`.
- **Progress:**
  - the last 14 days of daily portion as 14 dots (done / missed / grace), from `/daily-portion/history`;
  - the current and longest streak;
  - the memorized count against the target.
- **Remove child:** asks the parent to confirm by typing the child's nickname, then calls `DELETE /v1/learners/:id`.
- **Permissions:** only the account owner sees the controls. The server already enforces account ownership.

## 6. Account (in Settings)

Settings gains an "Account" section below the appearance controls:
- **Profiles:** goes to the Family tab.
- **Download my data:** `GET /v1/me/export`. The JSON is saved to the cache directory with `expo-file-system` and shared with `expo-sharing` (both in Expo Go).
- **Withdraw parental consent:** shown when consent is granted. It confirms first, calls `POST /v1/consent/revoke`, and states that child profiles and their progress are deleted, using Flutter's copy.
- **Delete my account:** the user types `DELETE` to confirm. It calls `DELETE /v1/me`, then runs the sign-out reset.
- **Privacy policy and About & credits:** static screens ported from `app/lib/features/info/`. The text comes from `docs/PRIVACY.md` and `docs/CREDITS.md`, bundled at build time as TS strings.

## 7. Now playing

- **Close behaviour:** closing the reader no longer stops the chapter. Remove stage 1's unmount `stop()`, but keep the position save.
- **Mini player (`<NowPlaying />`):**
  - shown above the tab bar, and above the tucked pill, whenever `usePlayer` has a `chapter` and the reader for that chapter isn't the focused screen;
  - a glass pill, 56 pt tall;
  - shows the surah name, "Ayah N", play/pause and stop (×);
  - tapping the body pushes `/reader/[chapter]?verse=[n]`;
  - stop calls `usePlayer.stop()`;
  - slides in with `springs.snappy`, or fades under Reduce Motion;
  - hidden on full-screen routes other than the tabs.
- **Sign-out:** the existing reset already stops the player.

## 8. Server addition: memorization target

- **Migration:** add `memorization_targets`:
  - `learner_id uuid primary key references learners on delete cascade`
  - `scope text check (scope in ('juz','surahs'))`
  - `juz int null check (juz between 1 and 30)`
  - `from_chapter int null` and `to_chapter int null`, both `check (between 1 and 114)` and `from ≤ to`
  - `weekly_pace int null check (weekly_pace between 1 and 50)`
  - `updated_at timestamptz default now()`
  - a constraint that `juz` is set iff `scope = 'juz'`, and the chapters iff `scope = 'surahs'`
  - RLS on, following the existing learner-scoped tables' policy pattern in `20261107000001_core_schema.sql`.
- **`GET /v1/learners/:id/hifz/target`** returns `{ target: null }` or the following, where `pace_status` is `'on_pace' | 'behind' | null`:

  ```
  { target: { scope, juz, from_chapter, to_chapter, weekly_pace }, progress: { total, memorized, this_week, pace_status } }
  ```

  - `total` is the ayat in scope (from `quranMeta.ts`).
  - `memorized` is `ayah_progress` with status memorized in scope.
  - `this_week` is ayat in scope that became memorized in the last 7 days. It uses `ayah_progress.updated_at`; check the column exists, otherwise use the closest timestamp and document it.
- **`PUT /v1/learners/:id/hifz/target`** takes a strict zod body and returns the GET shape.
- **`DELETE /v1/learners/:id/hifz/target`** returns 204.
- **Access:** the same learner ownership checks as the other `/learners/:id` routes.
- **Tests:** vitest in `server/test/progress/`, following the existing route tests' helpers. They cover validation, ownership, the progress maths, and the pace status.

## 9. Mobile structure additions

```
app/(tabs)/memorize.tsx  app/(tabs)/family.tsx       (replace placeholders)
app/memorize/surah/[id].tsx  app/review.tsx  app/family/[id].tsx
app/family/add.tsx (formSheet)  app/family/target.tsx (formSheet)
app/account/privacy.tsx  app/account/about.tsx
src/features/memorize/  src/features/review/  src/features/family/  src/features/account/
src/ui/NowPlaying.tsx  src/api/{hifz,family,account}.ts (hooks + parsers)
```

These follow the stage 1 rules:
- route tests in `mobile/__tests__/app/`, never under `app/`;
- signed-in routes inside `Stack.Protected`;
- learner ids from `useActiveLearnerId`, or the `[id]` param on child pages.

## 10. Testing

- **Unit tests:**
  - sky star brightness;
  - target label formatting;
  - pace status;
  - stage ↔ level mapping;
  - daily portion history dots;
  - review session state machine (reveal, answer, advance, summary, close mid-session);
  - mini player visibility rules.
- **Component and route tests:**
  - surah cell cycling with rollback;
  - review posts `good`/`hard` and reaches the summary;
  - add child, both with consent granted and with the consent-required flow;
  - moving a stage asks for confirmation, then sends a PATCH;
  - target sheet validation (from ≤ to, juz 1–30);
  - remove child requires typing the name;
  - export shares a file;
  - delete account resets the app;
  - closing the reader keeps playing and shows the mini player, which can stop playback and reopen the reader.
- **Server:** vitest for the target routes and migration (Section 8).
- **On device:** the user checks the whole stage in Expo Go: review session, family controls, mini player, both themes and both modes.

## 11. Out of scope

- Alphabet lessons, quizzes and vocabulary (stage 3).
- Child mode, onboarding, reminders and notifications (stage 4).
- iPad wide layouts (stage 4).
- Background or lock-screen audio.
- Deployment.
