# Daily Portion and Review Reminders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gentle local reminders for the Daily Portion and for due Review items, at a set time or a few minutes after a chosen prayer. A reminder is skipped when the portion is already read or nothing is due.

**Architecture:** Everything runs on the device. The app already fetches what the reminders need: the Daily Portion state, Hifz due and FSRS due. No server change. A pure planner (`plan.ts`) turns prefs, prayer times, portion state and due counts into dated reminders. A thin scheduler (`notifications.ts`, the same pattern as `features/prayer/notifications.ts`) cancels only its own notifications and schedules the plan. A root hook (`useReminderSync`) runs it again on every change and every foreground. Settings live in a per-Learner zustand store and appear as a new section in Settings (React Native and SwiftUI), driven by one shared view-model hook.

**Tech:** Expo ~58, RN, TypeScript, expo-router, expo-notifications ~58.1, @tanstack/react-query, zustand + AsyncStorage persist, `@expo/ui/swift-ui`, jest (jest-expo). Strings: `shared/strings/{en,ar,ha}.json` → `npm --prefix shared run gen` → `mobile/src/i18n/generated/catalog`.

---

## Open questions (product: answer before or during execution; the plan uses the default in brackets)

1. **Which due count?** CONTEXT.md says Review is one queue across Hifz and Practice with one due count. But `/review` (`mobile/app/review.tsx`) only reviews Hifz (`useHifzDue`), and FSRS items (words, vocab, grammar) come from `GET /reviews/due`. [Default: the reminder shows **Hifz due + FSRS due** as one number. Tapping it opens `/review` when any Hifz is due, otherwise `/practice/word-path`.]
2. **Children.** A Child Device cannot reach Settings (`ProfileButton` opens `child-menu`), and Family is hidden in the MVP (`mobile/src/features/mvp.ts`). [Default: **no reminders on a Child Device** in v1. Prefs are keyed by Learner, so nothing is scheduled for a child. The likely follow-up: a Parent sets the child's reminder from `family/daily-goal`, which already saves `reminder_time` on the server (`daily_portion_settings.reminder_time`, currently unused), and the Child Device schedules from that. That waits until Family is back.]
3. **Guests** have no Daily Portion and no Review (no account). [Default: the section shows one line, "Sign in to get Daily Portion reminders", and nothing is scheduled.]
4. **Catch-up nudge wording.** ADR 0006: reading alone completes the portion, and missed days are not banked ("tomorrow starts where the Learner stopped and asks for the same amount"). So the nudge never mentions missed days or a bigger amount. It only says the place is saved. [Default: when a portion reminder fires two or more days after the app was last opened, its body is "Your place is saved. A few ayat whenever you're ready." Confirm this fits Quran Foundation tone, or drop the catch-up variant and always send the normal body.]
5. **Default anchors.** [Default: Daily Portion 15 min after Fajr, Review 15 min after Isha. Both are **off** until the Learner turns them on, as with prayer alerts.]
6. **Hausa and Arabic copy** below is a first draft (languages.json has `ha` as `reviewed: false`). Get it reviewed by a native speaker before release.

## Decisions (made here; reasons inline)

- **Look ahead 7 days for the portion and 2 days for Review.** Expo Go has no background fetch, so a reminder cannot check at fire time whether the portion is done. The app re-plans on every open and foreground, and whenever the portion or due queries change. Reading today cancels today's reminder at once. Review counts are fetched for today and tomorrow only, because a count further out would be a guess. If the app is not opened for 2 days, Review reminders stop, while portion reminders carry on (gently) for a week and then go quiet. That is how "no pressure" behaves.
- **"After a prayer" is the first option.** It reuses `buildPrayerSchedule`'s inputs (method, Asr school, high-latitude rule, adjustments, city or device location) through a new `prayerDays()` in `features/prayer/schedule.ts`, so the time matches the prayer card. It works when prayer alerts are off.
- **One permission prompt.** New `mobile/src/notifications/permission.ts` shares one in-flight request between prayer and reminders. Background sync never prompts (`ask: false`). Only turning a reminder on asks. Prayer keeps its current behaviour (it asks during sync after the user turned alerts on) but goes through the shared helper, so the two never prompt together.
- **Our notifications are tagged** `data.jariyaReminder === true`. The prayer scheduler only cancels `data.prayerTimes === true` (tested in `prayer.test.ts`, "another-feature"), so the two never cancel each other.
- **Tone:** titles name the activity, bodies invite and never count missed days, streaks or rank. No "don't forget" or "you missed".
- **Expo Go:** local scheduled notifications (`SchedulableTriggerInputTypes.DATE`) work in Expo Go on iOS and Android. Only remote push is unavailable there, and it is not used. Notifications don't show while the app is in the foreground (no `setNotificationHandler` is set today). That is fine, because the Learner is already in the app.

## Baseline

Before Task 1, run `cd mobile && npx jest 2>&1 | tail -5` and `npm run typecheck`, and record the failing suites. Earlier plans noted unrelated failures (player, prayer wall, reader, …). Do not fix those, and do not add new ones. Run new tests by path.

## File structure

| File | Responsibility |
|---|---|
| Create `mobile/src/notifications/permission.ts` | `ensureNotificationPermission({ ask })`: one shared, de-duplicated permission check or prompt |
| Modify `mobile/src/features/prayer/notifications.ts` | use the helper; use `prayerScheduleSettings()` |
| Modify `mobile/src/features/prayer/schedule.ts` | export `prayerScheduleSettings()` and `prayerDays()`; `buildPrayerSchedule` uses `prayerDays` |
| Create `mobile/src/features/reminders/prefs.ts` | per-Learner persisted prefs (`jariya.reminders`), validation, defaults |
| Create `mobile/src/features/reminders/plan.ts` | pure: `fireAt()`, `planReminders()` |
| Create `mobile/src/features/reminders/content.ts` | pure: planned reminder → notification content + tap route |
| Create `mobile/src/api/reminderDue.ts` | `fetchDueCount()`, `useReminderDueCounts()` (today and tomorrow) |
| Create `mobile/src/features/reminders/notifications.ts` | `rescheduleReminders()`: queue, cancel ours, schedule the plan |
| Create `mobile/src/features/reminders/useReminderSync.ts` | root hook: gathers inputs, re-plans; `useReminderTaps()` routes taps |
| Create `mobile/src/features/reminders/useReminderSettings.ts` | view model shared by both settings renderers |
| Create `mobile/src/features/settings/ReminderSettings.tsx` | RN section |
| Create `mobile/src/features/settings/swift/ReminderSettingsSwift.tsx` | SwiftUI section |
| Modify `mobile/app/settings.tsx`, `mobile/src/screens/settings/SettingsSwift.tsx`, `mobile/app/_layout.tsx` | mount |
| Modify `shared/strings/{en,ar,ha}.json`, `mobile/src/copy.ts`, `mobile/src/test-utils/copyFixtures.ts` | strings |
| Modify `CONTEXT.md` | glossary: **Reminder** |

Tests sit in `__tests__/` next to the code, named `<unit>.test.ts(x)`, the same as `features/prayer/__tests__/prayer.test.ts`. Mock `expo-notifications` per test file, as prayer.test.ts does at lines 39–48. There are no server tests: the server is unchanged (vitest suites under `server/test/progress/` stay untouched).

---

### Task 1: Shared notification permission

**Files:**
- Create: `mobile/src/notifications/permission.ts`
- Modify: `mobile/src/features/prayer/notifications.ts` (lines 24–29)
- Test: `mobile/src/notifications/__tests__/permission.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import * as Notifications from 'expo-notifications';
import { ensureNotificationPermission, resetPermissionForTests } from '../permission';

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
}));
const get = Notifications.getPermissionsAsync as jest.Mock;
const request = Notifications.requestPermissionsAsync as jest.Mock;

beforeEach(() => { jest.clearAllMocks(); resetPermissionForTests(); });

it('returns true without asking when already granted', async () => {
  get.mockResolvedValue({ granted: true });
  await expect(ensureNotificationPermission({ ask: true })).resolves.toBe(true);
  expect(request).not.toHaveBeenCalled();
});

it('never prompts when ask is false', async () => {
  get.mockResolvedValue({ granted: false, canAskAgain: true });
  await expect(ensureNotificationPermission({ ask: false })).resolves.toBe(false);
  expect(request).not.toHaveBeenCalled();
});

it('two callers at once share one system prompt', async () => {
  get.mockResolvedValue({ granted: false, canAskAgain: true });
  request.mockResolvedValue({ granted: true });
  const [a, b] = await Promise.all([
    ensureNotificationPermission({ ask: true }),
    ensureNotificationPermission({ ask: true }),
  ]);
  expect([a, b]).toEqual([true, true]);
  expect(request).toHaveBeenCalledTimes(1);
});

it('does not prompt when the system will not ask again', async () => {
  get.mockResolvedValue({ granted: false, canAskAgain: false });
  await expect(ensureNotificationPermission({ ask: true })).resolves.toBe(false);
  expect(request).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Run, expect FAIL** (module missing): `cd mobile && npx jest src/notifications/__tests__/permission.test.ts`

- [ ] **Step 3: Implement**

```ts
import * as Notifications from 'expo-notifications';

let inFlight: Promise<boolean> | null = null;

/**
 * Whether Jariya may show notifications. Only `ask: true` (a person just turned something on) can
 * show the system prompt, and callers at the same moment share one prompt.
 */
export async function ensureNotificationPermission({ ask }: { ask: boolean }): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!ask || current.canAskAgain === false) return false;
  inFlight ??= Notifications.requestPermissionsAsync()
    .then((p) => p.granted)
    .finally(() => { inFlight = null; });
  return inFlight;
}

export function resetPermissionForTests() { inFlight = null; }
```

In `features/prayer/notifications.ts`, replace the two `getPermissionsAsync`/`requestPermissionsAsync` lines with `const granted = await ensureNotificationPermission({ ask: true });` and `if (!granted) { settings.setNotificationsEnabled(false); return; }`. This keeps today's behaviour (prayer only reaches this line when alerts are on).

- [ ] **Step 4: Run, expect PASS:** the new test plus `npx jest src/features/prayer/__tests__/prayer.test.ts` (unchanged, still green; its mock returns `{ granted: true }`).
- [ ] **Step 5: Commit** `feat(notifications): share one permission prompt between features`

---

### Task 2: Prayer times by day, reusable

**Files:**
- Modify: `mobile/src/features/prayer/schedule.ts`, `mobile/src/features/prayer/notifications.ts`
- Test: `mobile/src/features/prayer/__tests__/prayerDays.test.ts`

Interface:

```ts
export type PrayerDay = { date: string /* YYYY-MM-DD in the city's zone */; times: Record<PrayerName, Date> /* instants */ };
/** Each day's five prayer instants from `now`'s day, unfiltered (past prayers included). */
export function prayerDays(settings: Omit<PrayerScheduleSettings, 'advanceMinutes' | 'enabledPrayers'>, now?: Date, days?: number): PrayerDay[];
/** The schedule inputs the prayer card uses, from stored settings and the device location. */
export function prayerScheduleSettings(settings: PrayerSettings, currentLocation: PrayerLocation | null): PrayerScheduleSettings;
```

- [ ] **Step 1: Write failing tests**. (a) `prayerDays(s, new Date('2026-12-04T03:00:00Z'), 2)` for `cityId: DEFAULT_CITY_ID` (`'london'`) returns 2 entries. `date` is `'2026-12-04'` then `'2026-12-05'`, every time is a `Date`, and Fajr < Dhuhr < Asr < Maghrib < Isha. (b) For the same inputs, `buildPrayerSchedule` with all prayers enabled and `advanceMinutes: 0` has `prayerAt` values equal to the `prayerDays` times that are after `now` (a regression guard). (c) `prayerScheduleSettings` with `useDeviceLocation: true` and a location returns `city.id === 'current-location'`, and with `useDeviceLocation: false` returns `cityById(cityId)`. Build fixtures like `prayer.test.ts`'s `settings` object.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** Move the loop body of `buildPrayerSchedule` (the `dateForOffset` + `calculatePrayerTimes` + `wallTimeToInstant` part) into `prayerDays`. `buildPrayerSchedule` becomes `prayerDays(...).flatMap(day => PRAYER_NAMES.filter(enabled).map(...))` with the same `fireAt > now` filter and sort. Move the `city` ternary and the object literal from `applyPrayerNotificationSchedule` into `prayerScheduleSettings`, then call it there.
- [ ] **Step 4: Run the new test plus `prayer.test.ts`, `wall.test.ts`, `PrayerCard.test.tsx`. Expect PASS** (apart from failures already in the baseline).
- [ ] **Step 5: Commit** `refactor(prayer): expose prayer times by day for reminders`

---

### Task 3: Reminder prefs store

**Files:**
- Create: `mobile/src/features/reminders/prefs.ts`
- Test: `mobile/src/features/reminders/__tests__/prefs.test.ts`

Interface:

```ts
export type ReminderKind = 'portion' | 'review';
export const AFTER_PRAYER_MINUTES = [0, 15, 30, 60] as const;
export type ReminderAnchor =
  | { kind: 'prayer'; prayer: PrayerName; after: (typeof AFTER_PRAYER_MINUTES)[number] }
  | { kind: 'time'; time: string /* 'HH:MM' 24h, minutes a multiple of 15 */ };
export type ReminderPref = { enabled: boolean; anchor: ReminderAnchor };
export type LearnerReminders = Record<ReminderKind, ReminderPref>;
export const DEFAULT_REMINDERS: LearnerReminders = {
  portion: { enabled: false, anchor: { kind: 'prayer', prayer: 'Fajr', after: 15 } },
  review: { enabled: false, anchor: { kind: 'prayer', prayer: 'Isha', after: 15 } },
};
export interface ReminderPrefsState {
  byLearner: Record<string, LearnerReminders>;
  setEnabled(learnerId: string, kind: ReminderKind, on: boolean): void;
  setAnchor(learnerId: string, kind: ReminderKind, anchor: ReminderAnchor): void;
}
export const useReminderPrefs: UseBoundStore<…>;          // persist name 'jariya.reminders'
export function remindersFor(state: Pick<ReminderPrefsState, 'byLearner'>, learnerId: string | null): LearnerReminders;
export function isAnchor(v: unknown): v is ReminderAnchor;
export function shiftTime(time: string, minutes: number): string; // wraps at 24h, e.g. ('23:45', 15) → '00:00'
```

- [ ] **Step 1: Write failing tests:** `remindersFor({byLearner:{}}, 'a')` equals `DEFAULT_REMINDERS` (both off). `setEnabled('a','portion',true)` leaves learner `b` on the defaults. `setAnchor` with an invalid anchor (`{kind:'time', time:'25:00'}`, `{kind:'prayer', prayer:'Lunch'}`, `after: 7`) is ignored. A persisted state with garbage in `byLearner.a.review` merges back to the default for `review` and keeps a valid `portion`. Use the AsyncStorage jest mock as in `studyPrefs.test.ts`. `shiftTime('06:00', -15) === '05:45'`, `shiftTime('23:45', 15) === '00:00'`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement** in the style of `settings/studyPrefs.ts` and `i18n/store.ts` (`byLearner`): zustand `persist`, `createJSONStorage(() => AsyncStorage)`, a `merge` that runs `isAnchor`/boolean checks per Learner and per kind and falls back to `DEFAULT_REMINDERS`. `isAnchor` checks `PRAYER_NAMES.includes`, `AFTER_PRAYER_MINUTES.includes`, and `/^([01]\d|2[0-3]):(00|15|30|45)$/` (the same `HH:MM` shape the server's `reminder_time` uses, so question 2 can sync later).
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(reminders): per-learner reminder prefs`

---

### Task 4: The planner (pure)

**Files:**
- Create: `mobile/src/features/reminders/plan.ts`
- Test: `mobile/src/features/reminders/__tests__/plan.test.ts`

Interface:

```ts
export type PlanInput = {
  now: Date;
  prefs: LearnerReminders;
  /** From prayerDays(…, now, 7); index 0 is today. */
  prayerDays: PrayerDay[];
  /** null while unknown: nothing is planned for today until the portion state has loaded. */
  portionDoneToday: boolean | null;
  /** Due Review items today and tomorrow; null = unknown → no review reminder that day. */
  due: { today: DueCount | null; tomorrow: DueCount | null };
  /** The Learner has a Daily Portion set (state.settings != null). */
  hasPortion: boolean;
};
export type PlannedReminder =
  | { kind: 'portion'; fireAt: Date; catchUp: boolean }
  | { kind: 'review'; fireAt: Date; due: number; hifzFirst: boolean };
export const PORTION_DAYS = 7;
export const REVIEW_DAYS = 2;
/** The instant an anchor falls on for one day; device-local wall time for 'time'. */
export function fireAt(anchor: ReminderAnchor, day: PrayerDay): Date;
export function planReminders(input: PlanInput): PlannedReminder[]; // sorted by fireAt
```

`export type DueCount = { total: number; hifz: number }` is defined in `plan.ts`, and `api/reminderDue.ts` (Task 7) imports it. `hifzFirst = due.hifz > 0`.

- [ ] **Step 1: Write failing tests** (build `PrayerDay`s by hand, with times at fixed instants on `2026-12-04`, `-05`, …, and `now = 2026-12-04T07:00` local):
  1. Portion on, after Fajr +15, Fajr at 05:30, `portionDoneToday: false` → 7 reminders, the first at 05:45 **tomorrow** (today's 05:45 has passed), `catchUp` false for day offsets 0–1 and true for offsets ≥ 2.
  2. Same, but Isha +15 at 19:15 today → first reminder today at 19:15, `catchUp: false`.
  3. `portionDoneToday: true` → no reminder today, tomorrow's is still there.
  4. `portionDoneToday: null` → no reminder today (unknown is not "not done").
  5. `hasPortion: false` → no portion reminders.
  6. `anchor: {kind:'time', time:'21:30'}` → `fireAt` is local 21:30 on each day (`new Date(y, m, d, 21, 30)`).
  7. Review on, `due.today = {total: 12, hifz: 3}`, `tomorrow = {total: 0, hifz: 0}` → exactly one review reminder, today, `due: 12`, `hifzFirst: true`.
  8. `due.today = null` → no review reminder today.
  9. Both kinds off → `[]`.
  10. The output is sorted by `fireAt`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.** `fireAt`: for prayer, `new Date(day.times[prayer].getTime() + after*60_000)`. For time, split `day.date` into y/m/d and `new Date(y, m-1, d, hh, mm)`. Portion loop: `offset` 0…`PORTION_DAYS-1` over `prayerDays`. Skip when `at <= now`, and when offset 0 and `portionDoneToday !== false`. `catchUp = offset >= 2`. Review loop: offset 0…1 with `due.today`/`due.tomorrow`. Skip when null, `total <= 0`, or `at <= now`.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(reminders): plan portion and review reminders`

---

### Task 5: Strings

**Files:**
- Modify: `shared/strings/en.json`, `shared/strings/ar.json`, `shared/strings/ha.json` (append next to the `prayerReminder*` keys around line 575), `mobile/src/copy.ts` (`shaped`), `mobile/src/test-utils/copyFixtures.ts`
- Generated: `mobile/src/i18n/generated/*` (via `npm --prefix shared run gen`)
- Test: existing `mobile/src/i18n/__tests__/translations.test.ts`, `mobile/src/__tests__/copy.golden.test.ts`, `shared` `npm test`

Keys (en, then ar, then ha draft):

| key | en | ar | ha |
|---|---|---|---|
| `settingsReminders` | Reminders | التذكيرات | Tunatarwa |
| `reminderPortion` | Daily Portion reminder | تذكير الورد اليومي | Tunatarwar karatun yau da kullum |
| `reminderReview` | Review reminder | تذكير المراجعة | Tunatarwar bita |
| `reminderHint` | Off by default · scheduled on this device | متوقف افتراضيًا · يُجدوَل على هذا الجهاز | A kashe ta asali · ana tsara ta a wannan na'ura |
| `reminderWhen` | When | متى | Yaushe |
| `reminderAtTime` | At a set time | في وقت محدد | A lokacin da aka zaɓa |
| `reminderAfterPrayer` | `{minutes, plural, =0 {At {prayer}} other {# min after {prayer}}}` | `{minutes, plural, =0 {عند {prayer}} other {بعد {prayer} بـ# د}}` | `{minutes, plural, =0 {A lokacin {prayer}} other {Minti # bayan {prayer}}}` |
| `reminderEarlier` | 15 minutes earlier | قبل ١٥ دقيقة | Minti 15 da wuri |
| `reminderLater` | 15 minutes later | بعد ١٥ دقيقة | Minti 15 daga baya |
| `reminderPermissionOff` | Notifications are off for Jariya. You can turn them on in Settings. | الإشعارات متوقفة لجارية. يمكنك تشغيلها من الإعدادات. | An kashe sanarwa don Jariya. Za ka iya kunna su a Saituna. |
| `reminderOpenSettings` | Open Settings | افتح الإعدادات | Buɗe Saituna |
| `reminderGuest` | Sign in to get Daily Portion reminders | سجّل الدخول لتصلك تذكيرات الورد اليومي | Shiga don samun tunatarwar karatun yau da kullum |
| `reminderPortionTitle` | Your Daily Portion | وردك اليومي | Karatun ka na yau |
| `reminderPortionBody` | A few quiet minutes with the Quran, whenever suits you. | دقائق هادئة مع القرآن، متى ما ناسبك. | Mintuna kaɗan cikin natsuwa tare da Alƙur'ani, a lokacin da ya dace da kai. |
| `reminderPortionCatchUp` | Your place is saved. A few ayat whenever you're ready. | موضعك محفوظ. آيات قليلة متى كنت مستعدًا. | An adana inda ka tsaya. Ayoyi kaɗan a duk lokacin da ka shirya. |
| `reminderReviewTitle` | Review | المراجعة | Bita |
| `reminderReviewBody` | `{n, plural, one {1 item is ready to review.} other {# items are ready to review.}}` | `{n, plural, one {عنصر واحد جاهز للمراجعة.} two {عنصران جاهزان للمراجعة.} few {# عناصر جاهزة للمراجعة.} many {# عنصرًا جاهزًا للمراجعة.} other {# عنصر جاهز للمراجعة.}}` | `{n, plural, one {Abu 1 ya shirya don bita.} other {Abubuwa # sun shirya don bita.}}` |

Tone check: none of these mention missed days, streaks, guilt, rank or reward. Keep it that way in review.

- [ ] **Step 1: Write the failing test.** Add to `copyFixtures.ts`: `reminderAfterPrayer: [[0, 'Fajr'], [15, 'Isha']]`, `reminderReviewBody: [[1], [12]]`. `npm run typecheck` now fails, because the fixture keys are not on `copy` yet.
- [ ] **Step 2: Add the keys** to all three JSON files, then `npm --prefix shared run gen` and `npm --prefix shared run check`. Add to `shaped` in `copy.ts`:

```ts
  reminderAfterPrayer: (minutes: number, prayer: string) => t("reminderAfterPrayer", { minutes, prayer }),
  reminderReviewBody: (n: number) => t("reminderReviewBody", { n }),
```

(The plain keys need no entry: `copy.reminderPortionTitle` etc. are served via `plainKeys`.)
- [ ] **Step 3: Run** `cd mobile && npx jest src/__tests__/copy.golden.test.ts -u` **only to add the new entries**. Then `git diff mobile/src/__tests__/__snapshots__` must show **only added lines**. If an existing line changed, stop and fix it. Then `npx jest src/i18n src/__tests__/copy.golden.test.ts` and `npm --prefix shared test`. Expect PASS (translations.test.ts requires ar/ha to differ from English for at least 92% of strings).
- [ ] **Step 4: Commit** `feat(strings): reminder copy in en, ar, ha`

---

### Task 6: Notification content (pure)

**Files:**
- Create: `mobile/src/features/reminders/content.ts`
- Test: `mobile/src/features/reminders/__tests__/content.test.ts`

```ts
export type ReminderData = { jariyaReminder: true; kind: ReminderKind; learnerId: string; route: '/today' | '/review' | '/practice/word-path' };
export function reminderContent(r: PlannedReminder, learnerId: string): { title: string; body: string; sound: 'default'; data: ReminderData };
export function isReminderData(v: unknown): v is ReminderData;
```

- [ ] **Step 1: Failing tests** (English, `useInterfaceLanguage.setState({ account: 'en' })` as in translations.test.ts): a portion reminder → title "Your Daily Portion", the normal body, route `/today`. `catchUp: true` → the catch-up body. A review reminder `{due: 12, hifzFirst: true}` → body "12 items are ready to review.", route `/review`. With `hifzFirst: false` → route `/practice/word-path`. `data.jariyaReminder === true`. `isReminderData({prayerTimes:true})` is false. Tone guard: no rendered body for any input matches `/miss|streak|don't forget|behind|late/i`.
- [ ] **Step 2: FAIL → Step 3: implement with `copy.*` → Step 4: PASS.**
- [ ] **Step 5: Commit** `feat(reminders): notification wording`

---

### Task 7: Due counts for today and tomorrow

**Files:**
- Create: `mobile/src/api/reminderDue.ts`
- Test: `mobile/src/api/__tests__/reminderDue.test.tsx`

```ts
/** Hifz due + FSRS due (words, vocab records, grammar) on `date`. Hifz caps at 200 and FSRS at 100 server-side. */
export async function fetchDueCount(learnerId: string, date: string, signal?: AbortSignal): Promise<DueCount>;
/** Today's and tomorrow's counts. Query keys start with 'hifz-due' and 'reviews-due' so existing invalidations refresh them. */
export function useReminderDueCounts(learnerId: string | null, enabled: boolean): { today: DueCount | null; tomorrow: DueCount | null };
```

Calls: `GET /v1/learners/:id/hifz/due?date=D` → `body.due.length`. `GET /v1/learners/:id/reviews/due?date=D&limit=100&include=grammar_item` → `parseDueQueue(json).length` (from `api/reviewQueue.ts`). Query key: `['reviews-due', learnerId, 'reminder', date]` (one query that makes both calls; `useGeneratePlan` already invalidates `['reviews-due', learnerId]`). Also `invalidateQueries({queryKey: ['reviews-due', learnerId]})` where `ReviewSession` invalidates `dueKey`: add one line next to `dueKey` in `mobile/src/features/review/ReviewSession.tsx` `useLeave`. Tomorrow = `localDate(new Date(now + 86_400_000))` from `api/dates.ts`.

- [ ] **Step 1: Failing tests:** `jest.mock('../client', () => ({ api: jest.fn() }))`. With hifz returning 3 rows and reviews returning 9 rows, the total is `{ total: 12, hifz: 3 }`. Both URLs carry the date. The hook with `enabled: false` makes no calls. The hook returns `null` for a day whose request failed (it never throws).
- [ ] **Step 2: FAIL → Step 3: implement (`useQueries`, `staleTime: LIVE_STALE_MS`) → Step 4: PASS**, plus `npx jest src/features/review` (no new failures).
- [ ] **Step 5: Commit** `feat(api): due counts for reminders`

---

### Task 8: Scheduler

**Files:**
- Create: `mobile/src/features/reminders/notifications.ts`
- Test: `mobile/src/features/reminders/__tests__/notifications.test.ts`

```ts
export type ReminderSchedule = { learnerId: string; plan: PlannedReminder[] } | null; // null = clear ours
export function rescheduleReminders(next: ReminderSchedule): Promise<void>; // serialised like reschedulePrayerNotifications
```

- [ ] **Step 1: Failing tests** (mock `expo-notifications` as in prayer.test.ts lines 39–48, adding `canAskAgain`). `getAllScheduledNotificationsAsync` returns `[{identifier:'r1', content:{data:{jariyaReminder:true}}}, {identifier:'p1', content:{data:{prayerTimes:true}}}]`:
  1. `rescheduleReminders(null)` cancels `r1` only, not `p1`, and schedules nothing.
  2. A 2-item plan with permission granted → cancels `r1`, then `scheduleNotificationAsync` is called twice with `trigger: { type: 'date', date: fireAt }` and `content` equal to `reminderContent(...)`.
  3. Permission not granted → cancels ours, schedules nothing, and **never calls `requestPermissionsAsync`** (sync must not prompt).
  4. Two calls in a row run in order: the second one's cancel sees the first one's scheduling (the queue).
- [ ] **Step 2: FAIL → Step 3: implement.** Copy the `notificationUpdateQueue` pattern. Cancel `data?.jariyaReminder === true`. `ensureNotificationPermission({ ask: false })`. Schedule with `Promise.all`. iOS allows at most 64 pending local notifications: the plan has at most 7 + 2 = 9 and prayer at most 35, so the total stays under the cap.
- [ ] **Step 4: PASS → Step 5: Commit** `feat(reminders): schedule reminders on the device`

---

### Task 9: Root sync and tap routing

**Files:**
- Create: `mobile/src/features/reminders/useReminderSync.ts`
- Modify: `mobile/app/_layout.tsx` (next to `usePrayerNotificationSync()` at line 157: `useReminderSync(); useReminderTaps();`)
- Test: `mobile/src/features/reminders/__tests__/useReminderSync.test.tsx`

`useReminderSync()` reads `useActiveLearnerId()`, `useIsGuest()`, `useIsChildDevice()`, `useReminderPrefs`, `usePrayerSettings()`, `useCurrentPrayerLocation()`, `useDailyPortion(learnerId)`, `useReminderDueCounts(learnerId, prefs.review.enabled)`, and an AppState foreground counter (copy `usePrayerNotificationSync`). In an effect:
- guest, child device, no learner, or both kinds off → `rescheduleReminders(null)`.
- otherwise → `planReminders({ now: new Date(), prefs, prayerDays: prayerDays(prayerScheduleSettings(prayer, location), now, PORTION_DAYS), portionDoneToday: portion.data ? portion.data.today.completed : null, hasPortion: !!portion.data?.settings, due })` → `rescheduleReminders({ learnerId, plan })`.
Effect deps: the primitive inputs (stringify the plan inputs into a stable key, so a re-render with the same data does not reschedule).

`useReminderTaps()`: `Notifications.addNotificationResponseReceivedListener(r => { const d = r.notification.request.content.data; if (isReminderData(d)) router.push(d.route); })`, removed on unmount. Also handle `Notifications.getLastNotificationResponseAsync()` once on mount, for a cold start from a tap.

- [ ] **Step 1: Failing tests** (`renderHook` inside a QueryClientProvider; mock `../notifications` `rescheduleReminders`, `../../../api/queries` `useActiveLearnerId`/`useDailyPortion`, `../../../api/reminderDue`, `../../prayer/location`, `../../../state/childDevice`, `../../../state/auth`):
  1. Guest → called with `null`.
  2. Child device → called with `null`.
  3. Portion on, data `today.completed: true` → the plan has no reminder dated today.
  4. Portion data changes from not done to done → called again, and today's reminder is gone.
  5. Re-render with identical inputs → not called again.
  6. `useReminderTaps`: a fake response with `data.route: '/review'` → `router.push('/review')`; a prayer notification response → no push.
- [ ] **Step 2: FAIL → Step 3: implement → Step 4: PASS.** Also run the tests that already mock the prayer sync (`PrayerSettings.test.tsx`, `PrayerCard.test.tsx`, `PrayerColoursSwift.test.tsx`) and any test that renders `app/_layout.tsx` (grep `_layout` in `mobile/app/__tests__` or `mobile/src/**/__tests__`). Add `jest.mock('…/reminders/useReminderSync', () => ({ useReminderSync: jest.fn(), useReminderTaps: jest.fn() }))` where they need it.
- [ ] **Step 5: Commit** `feat(reminders): keep reminders in step with the portion and Review`

---

### Task 10: Settings view model

**Files:**
- Create: `mobile/src/features/reminders/useReminderSettings.ts`
- Test: `mobile/src/features/reminders/__tests__/useReminderSettings.test.tsx`

```ts
export type AnchorOption = { value: string /* 'Fajr:15' | 'time' */; label: string };
export type ReminderRowModel = {
  kind: ReminderKind; label: string; enabled: boolean;
  toggle(on: boolean): Promise<void>;          // asks permission only when turning on
  whenOptions: AnchorOption[]; whenValue: string; setWhen(value: string): void;
  time: string | null; earlier(): void; later(): void; // time anchor only; ±15 min
};
export function useReminderSettings(): { available: 'guest' | 'ready'; permissionOff: boolean; rows: ReminderRowModel[]; openSystemSettings(): void };
```

`whenOptions`: each prayer × `[15, 30, 60]` labelled `copy.reminderAfterPrayer(min, copy['prayerFajr'…])` (prayers first, the natural choice), then `{value:'time', label: copy.reminderAtTime}`. Choosing `time` seeds `'07:00'` for the portion and `'20:00'` for Review. `permissionOff` comes from `getPermissionsAsync()` on mount and on foreground: true when some reminder is on and permission is not granted. `openSystemSettings` = `Linking.openSettings()`.

- [ ] **Step 1: Failing tests:** guest → `available: 'guest'`. `toggle(true)` with permission granted → the store is on. With the request denied → the store stays off and `permissionOff` is true. `requestPermissionsAsync` is called at most once for two quick toggles (portion then review). `setWhen('Isha:30')` stores `{kind:'prayer', prayer:'Isha', after:30}`. `later()` on `'23:45'` → `'00:00'`.
- [ ] **Step 2: FAIL → Step 3: implement (toggle: `if (on && !(await ensureNotificationPermission({ ask: true }))) { setPermissionOff(true); return; }`) → Step 4: PASS.**
- [ ] **Step 5: Commit** `feat(reminders): settings view model`

---

### Task 11: React Native settings section

**Files:**
- Create: `mobile/src/features/settings/ReminderSettings.tsx`
- Modify: `mobile/app/settings.tsx` (render `<ReminderSettingsPanel />` just **above** `<PrayerSettingsPanel />`)
- Test: `mobile/src/features/settings/__tests__/ReminderSettings.test.tsx`

Use `SettingsGroup` (title `copy.settingsReminders`), `Switch` and `ChoicePill` exactly as `PrayerSettings.tsx` does for "Prayer notifications" (lines 171–210), but every label comes from `copy`. Each row: switch (a11y label = row label, hint `copy.reminderHint`). When on: a `ChoicePill` for `whenOptions`, and for a time anchor a row with "−" / time / "+" buttons (`accessibilityLabel` `copy.reminderEarlier` / `copy.reminderLater`, min 44pt). When `permissionOff`, show an inline note `copy.reminderPermissionOff` with a button `copy.reminderOpenSettings`. Guest: one line, `copy.reminderGuest`.

- [ ] **Step 1: Failing test** (mock `../../reminders/useReminderSettings` to return a fixed model): the switch named "Daily Portion reminder" calls `toggle(true)`. The options are hidden while off and shown while on. Pressing "15 minutes later" calls `later`. `permissionOff` shows the note and "Open Settings". A guest sees only the sign-in line.
- [ ] **Step 2: FAIL → Step 3: implement → Step 4: PASS**, then `npx jest app/__tests__ -t settings` (if present) for no new failures.
- [ ] **Step 5: Commit** `feat(settings): reminder settings`

---

### Task 12: SwiftUI settings section

**Files:**
- Create: `mobile/src/features/settings/swift/ReminderSettingsSwift.tsx`
- Modify: `mobile/src/screens/settings/SettingsSwift.tsx` (render above `<PrayerSettingsSwift />`, line 348)
- Test: `mobile/src/features/settings/__tests__/ReminderSettingsSwift.test.tsx`

Mirror the `settingsPrayerNotifications` `Group` in `SettingsSwift.tsx` (≈ lines 226–260): `SwiftRow` + `Toggle` per row, `Picker` with `pickerStyle('menu')` for the when-options, and `Button`s for earlier and later. Same view model, same copy. `jest.setup.ts` already mocks `@expo/ui/swift-ui` into testable RN views.

- [ ] **Step 1: Failing test:** the same assertions as Task 11, via accessibility labels.
- [ ] **Step 2: FAIL → Step 3: implement → Step 4: PASS.**
- [ ] **Step 5: Commit** `feat(settings): reminder settings on iOS`

---

### Task 13: Glossary and final verification

**Files:**
- Modify: `CONTEXT.md` (after **Review**)

```md
**Reminder**:
A local notification, scheduled on the device and opt-in, for a Learner's Daily Portion or Review, at a set time or a few minutes after a chosen prayer. It is skipped when the portion is already read or nothing is due, and never speaks of missed days.
_Avoid_: Nudge, alert (alerts are for prayer times), push notification
```

- [ ] **Step 1:** Add the entry.
- [ ] **Step 2:** `cd mobile && npm run typecheck && npm run lint && npx jest`. Compare with the baseline: no new failing suites. Then `npm --prefix shared test && npm --prefix shared run check`.
- [ ] **Step 3: Manual check in Expo Go** (`cd mobile && npm start`): sign in, set a Daily Portion, turn the portion reminder on with "At a set time" two minutes ahead (use "+" from the current time), background the app, and see it arrive. Tapping it opens Today. Read the portion, reopen Settings, and check that `getAllScheduledNotificationsAsync` (log temporarily, then remove) has no reminder today. Deny permission once: the toggle stays off and the note appears. There is no second prompt when prayer alerts are then turned on.
- [ ] **Step 4: Commit** `docs: Reminder in the glossary`

---

## Self-review notes

- Spec coverage: time or after-prayer (Tasks 3, 4, 10); skip when done or nothing due (4, 9); due count in the text (5, 6, 7); gentle tone plus a catch-up that fits ADR 0006 (5, 6, open question 4); children (open question 2, Task 9 child guard); one permission prompt (1, 8, 10); Expo Go (decisions, Task 13); i18n with ha (5); Settings UI in RN and Swift (11, 12); tests (every task).
- Not covered on purpose (YAGNI): server sync of `reminder_time`, which waits for question 2, and foreground display of reminders.
