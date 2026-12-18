# Adhkar of the Day Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One opt-in Ḥiṣn al-Muslim notification a day at a random prayer-linked moment, asked about in first-run setup (new users), in a one-time sheet (existing users) and in Settings.

**Architecture:** A device-only persisted store + pure planner in `mobile/src/features/adhkar/notify/`, scheduled by its own root sync hook on the same cancel-and-replace pattern as the ayah of the day (own `jariyaAdhkarOfDay` data tag). A shared `AdhkarOfDayCard` (cycling lock-screen preview + switch) is reused by the first-run sheet, the invite sheet and Settings.

**Tech Stack:** Expo / React Native, expo-notifications, zustand persist (AsyncStorage), jest + RNTL (render is async here: `await render`, `await fireEvent.press`).

**Spec:** `docs/superpowers/specs/2026-12-19-adhkar-of-the-day-design.md`

## Global Constraints

- Off by default. Nothing is scheduled unless `enabled` is true; never on a child's device (`useIsChildDevice()`).
- At most one notification per day; 7 days planned ahead (`ADHKAR_OF_DAY_DAYS = 7`) → total pending stays ≤ 58 of iOS's 64.
- Windows: morning Fajr+15 … Dhuhr−30 (ch 27, `morning`); evening Asr+15 … Maghrib (ch 27, `evening`); sleep Isha+30 … Isha+90 (ch 28, no slot); after-salah prayer+5 … +20 (ch 25, slot = prayer lowercased).
- Choice per date is deterministic from `(date, seed)`; `seed` is a per-install random 32-bit int persisted on first use. No `Math.random` at plan time.
- Body text is a dua's own `text` part (English `en`; Arabic interface → `ar`). Items containing any `quran`/`basmala`/`read` part are never used (ADR 0023).
- Only an explicit switch-on asks the system permission prompt (`ensureNotificationPermission({ ask: true })`); sync uses `ask: false`.
- Strings live in `shared/strings/{en,ar,ha}.json` under a new `adhkarOfDay` group, regenerated with `cd shared && npm run gen`; `mobile/src/copy.ts` gets a `get adhkarOfDay()` group in that file's existing (double-quote) style. Don't run prettier `--write` on whole files.
- Worktree: `~/Documents/Jariya/Quranstudy-wt-adhkar-notif` (branch `feat/adhkar-of-the-day`), commands from `mobile/`.

## Review Focus

1. Prayer times unavailable (`prayerDays` throws / no location) → plan is empty, nothing crashes, existing alerts of other kinds untouched. (Task 2 test)
2. Degenerate window (high latitude: Dhuhr−30 ≤ Fajr+15) → fire at the window start, never NaN or before start. (Task 1 test)
3. Today's pick already in the past, or its set already done today → today skipped, the other 6 days still planned. (Task 1 test)
4. Turning off cancels only `jariyaAdhkarOfDay` notifications; prayer / reminder / ayah-of-day ones stay. (Task 2 test)
5. A brand-new user answering the first-run sheet never then sees the existing-user invite; a guest or child device never sees the invite. (Task 4 test)

---

### Task 1: Store and planner (pure)

**Files:**
- Create: `mobile/src/features/adhkar/notify/adhkarOfDay.ts`
- Test: `mobile/src/features/adhkar/notify/__tests__/adhkarOfDay.test.ts`
- Modify: `shared/strings/{en,ar,ha}.json`, `mobile/src/copy.ts` (+ regenerated catalogs, copy golden snapshot)

**Interfaces — Produces:**
- `export type AdhkarOfDayKind = 'morning' | 'evening' | 'sleep' | 'afterSalah'`
- `export interface AdhkarPick { kind: AdhkarOfDayKind; prayer: PrayerName | null; chapterId: number; slot: AdhkarSlot | null; fraction: number /* 0..1 within window */ }`
- `export function pickForDate(date: string, seed: number): AdhkarPick` — hash `(date, seed)` with mulberry32 (seeded by `dayNumber(date) * 2654435761 ^ seed`), draws: kind (4 equal), prayer (5 equal, only for afterSalah), fraction, item index.
- `export function windowFor(pick: AdhkarPick, times: Record<PrayerName, Date>): { start: Date; end: Date }` — end < start ⇒ end = start.
- `export function adhkarLine(pick: AdhkarPick, date: string, seed: number, language: LanguageCode): string | null` — candidates = `visibleItems(chapter, slot)` whose parts are all `text`, first part's text (en/ar) trimmed, length ≤ 120; pick by hash; null if none.
- `export interface PlannedAdhkar { date: string; fireAt: Date; title: string; body: string; route: string }`
- `export function planAdhkarOfDay(input: { now: Date; prayerDays: readonly PrayerDay[]; seed: number; language: LanguageCode; doneToday: (chapterId: number, slot: AdhkarSlot | null) => boolean }): PlannedAdhkar[]` — one per day for up to `ADHKAR_OF_DAY_DAYS`; skip `fireAt <= now`; `doneToday` only consulted for `prayerDays[0]`.
- Title: morning → `copy.adhkar.morning`, evening → `copy.adhkar.evening`, sleep → `copy.adhkar.sleep`, afterSalah → `copy.adhkarOfDay.afterPrayer(prayerName)` ("After {prayer} adhkar"). Body: `adhkarLine` ?? `copy.adhkarOfDay.fallback(title)`.
- Route: `/adhkar/<chapterId>` plus `?slot=<slot>` when slot.
- `export const isAdhkarOfDayData = (v: unknown): v is { jariyaAdhkarOfDay: true; route: string }`
- Store `useAdhkarOfDay` (persist name `jariya.adhkarOfDay`): `{ enabled: false; asked: boolean (false); seed: number; setEnabled(on): void; setAsked(asked): void }`; seed initialised `Math.floor(Math.random() * 2 ** 31)` at store creation and persisted.
- Strings group `adhkarOfDay`: `title` "Adhkar of the day", `lead` "One gentle reminder a day, at a different blessed moment each time.", `afterPrayer` "After {prayer} adhkar", `fallback` "A moment for your {name}.", `on` / `off`, `inviteTitle` "A new way to remember", `inviteLead`, `turnOn` "Turn on", `notNow`, `kinds` labels morning/evening/sleep/afterSalah for the dots, `sampleNow` "now". Arabic and Hausa translated.

- [ ] Step 1: tests — `pickForDate` is stable for same input and differs across seeds over 30 dates; all four kinds appear in 60 dates; `windowFor` gives exact bounds per kind with fixed times (Fajr 05:00, Dhuhr 12:00, Asr 15:30, Maghrib 18:00, Isha 19:30) and a degenerate case (Fajr 05:00, Dhuhr 05:20) ⇒ start == end == 05:15; `adhkarLine` never returns text from an item with a non-text part and returns Arabic for `ar`; `planAdhkarOfDay` returns ≤ 7, all `fireAt > now`, each within its window, skips day 0 when `doneToday` true, route matches `/adhkar/27?slot=morning` form.
- [ ] Step 2: run `npx jest src/features/adhkar/notify` → FAIL (module missing).
- [ ] Step 3: implement + strings + `cd ../shared && npm run gen`.
- [ ] Step 4: run the test → PASS; `npx jest src/copy` (update golden if it is the copy snapshot) → PASS.
- [ ] Step 5: commit `feat(adhkar): plan an adhkar of the day`.

### Task 2: Scheduling, sync hook, taps, switch

**Files:**
- Create: `mobile/src/features/adhkar/notify/schedule.ts`, `mobile/src/features/adhkar/notify/useAdhkarOfDaySync.ts`
- Modify: `mobile/app/_layout.tsx` (mount next to `useAyahOfDaySync()`), `mobile/src/features/reminders/useReminderSync.ts` (`useReminderTaps` route: add `isAdhkarOfDayData(data) ? data.route`)
- Test: `mobile/src/features/adhkar/notify/__tests__/schedule.test.ts`, `.../useAdhkarOfDaySync.test.tsx`

**Interfaces — Consumes:** Task 1. **Produces:**
- `export function rescheduleAdhkarOfDay(plan: readonly PlannedAdhkar[] | null): Promise<void>` — queued; cancels every scheduled notification with `data.jariyaAdhkarOfDay === true`, then (if plan non-empty and `ensureNotificationPermission({ ask: false })`) schedules DATE triggers with `data: { jariyaAdhkarOfDay: true, route, date }`, `sound: 'default'`.
- `export async function setAdhkarOfDayEnabled(on: boolean): Promise<boolean>` — on: asks permission; refused ⇒ stays off, returns false. Always `setAsked(true)`.
- `export function useAdhkarOfDaySync(): void` — key on `[on, scheduleSettings, language, foregrounds, doneToday signature]`; `on = enabled && !childDevice`; off ⇒ `rescheduleAdhkarOfDay(null)`; `prayerDays` throwing ⇒ plan `[]`. `doneToday` uses `adhkarDay(now, todayTimes)` + `progressKey` + `visibleItems`/`stepsFor`/`counterState` over `useAdhkar` progress.

- [ ] Step 1: tests — off ⇒ only tagged notifications cancelled (fixture has prayer, reminder, ayah ones that stay); plan ⇒ N `scheduleNotificationAsync` calls with tag; permission denied ⇒ nothing scheduled; `setAdhkarOfDayEnabled(true)` with denied permission leaves `enabled=false, asked=true`; hook with prayer settings that make `prayerDays` throw ⇒ `rescheduleAdhkarOfDay([])` and no throw; child device ⇒ `null`; tap on a notification with `{ jariyaAdhkarOfDay: true, route: '/adhkar/27?slot=evening' }` pushes that route.
- [ ] Step 2: run → FAIL.
- [ ] Step 3: implement.
- [ ] Step 4: `npx jest src/features/adhkar/notify src/features/reminders` → PASS.
- [ ] Step 5: commit `feat(adhkar): schedule the adhkar of the day`.

### Task 3: The card, in first-run setup

**Files:**
- Create: `mobile/src/features/adhkar/notify/AdhkarOfDayCard.tsx`
- Modify: `mobile/src/features/reminders/FirstRunReminders.tsx`
- Test: `mobile/src/features/adhkar/notify/__tests__/AdhkarOfDayCard.test.tsx`, extend `mobile/src/features/reminders/__tests__/FirstRunReminders.test.tsx`

**Interfaces — Produces:** `export function AdhkarOfDayCard(props: { value: boolean; onChange(on: boolean): void; compact?: boolean; testID?: string }): JSX.Element`
- Header row: `EightPointStar` (from `../AdhkarCard`) + `copy.adhkarOfDay.title` + `Switch` (`accessibilityLabel` = title). Lead text below (hidden when `compact`).
- Preview: lock-screen card (app chip "J", title, "now", one-line body) built from `planAdhkarOfDay`-style samples: one sample per kind using `pickForDate`-independent fixed picks (morning, evening, sleep, afterSalah Fajr) and `adhkarLine` for today's date. Cycles every 3000 ms (`setInterval`, cleared on unmount; paused when `AccessibilityInfo.isReduceMotionEnabled()`); four dots under it, the current one filled, labels from `copy.adhkarOfDay.kinds`.
- Off: preview `opacity: 0.45`. On: border `j.gold`, star rotates 45° once (`Animated.timing` 400 ms; skipped with reduce motion), `haptics.tick()` on change.
- FirstRunReminders: `const [adhkar, setAdhkar] = useState(false)` (off by default); card under the portion row; in `afterPlace` when permission allowed and `adhkar` ⇒ `useAdhkarOfDay.getState().setEnabled(true)`; `any` includes `adhkar`; every exit (`afterPlace`, `notNow`, `close`) calls `useAdhkarOfDay.getState().setAsked(true)`; done summary gains row `[copy.adhkarOfDay.title, adhkar ? reminder : text.reminderOff]`.

- [ ] Step 1: tests — card renders switch off and preview dimmed; advancing fake timers 3000 ms changes the preview title; toggling calls `onChange(true)`; FirstRunReminders: switch `first-run-adhkar` starts off; turning it on + picking a city with permission granted ⇒ `useAdhkarOfDay.getState().enabled === true`; "Not now" ⇒ enabled false, asked true; summary shows the adhkar row.
- [ ] Step 2: run → FAIL.
- [ ] Step 3: implement.
- [ ] Step 4: `npx jest src/features/adhkar/notify src/features/reminders` → PASS.
- [ ] Step 5: commit `feat(adhkar): ask about the adhkar of the day at setup`.

### Task 4: Existing users' invite and Settings

**Files:**
- Create: `mobile/src/features/adhkar/notify/AdhkarOfDayInvite.tsx`
- Modify: `mobile/app/(tabs)/today.tsx` (render `<AdhkarOfDayInvite />` after `<FirstRunReminders />`), `mobile/src/features/settings/ReminderSettings.tsx` (new `AdhkarOfDayRow` after `AyahOfDayRow` in both guest and signed-in branches)
- Test: `mobile/src/features/adhkar/notify/__tests__/AdhkarOfDayInvite.test.tsx`

**Interfaces — Consumes:** `AdhkarOfDayCard`, `setAdhkarOfDayEnabled`, `useAdhkarOfDay`, `useWelcome`.
- Invite shows only when `welcome.done && welcome.remindersAsked && !adhkarOfDay.asked && !isChildDevice` and the first-run sheet isn't up. Same modal shell as FirstRunReminders (slide-up card, radius 32). Content: `inviteTitle`, `inviteLead`, `AdhkarOfDayCard` with local state starting **off**, primary button `turnOn` (calls `setAdhkarOfDayEnabled(true)`) and text button `notNow` (`setAsked(true)`). Switching the card on is the same as pressing Turn on.
- Settings row: `AdhkarOfDayCard compact` bound to the store, `onChange` → `setAdhkarOfDayEnabled(on)`.

- [ ] Step 1: tests — invite visible for `{done, remindersAsked, !asked}`; hidden when `asked`, when `!remindersAsked` (new user mid-setup), on child device; Turn on with permission ⇒ enabled + asked + sheet gone; Not now ⇒ asked, not enabled; after FirstRunReminders "Not now" the invite does not appear (Review Focus 5).
- [ ] Step 2: run → FAIL.
- [ ] Step 3: implement.
- [ ] Step 4: `npx tsc --noEmit`, `npx eslint src app` (pre-existing `WebColumn.web.tsx` error only), `npx jest src/features/adhkar src/features/reminders src/features/settings` → PASS.
- [ ] Step 5: commit `feat(adhkar): invite existing users and add the Settings switch`, push, open PR.
