# Adhkar of the day Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One opt-in Ḥiṣn al-Muslim notification a day, at a random prayer-linked moment, asked about at sign-up, once of existing users, and switchable in Settings.

**Architecture:** A pure planner + persisted device store in `mobile/src/features/adhkar/adhkarOfDay.ts` (modelled on `reminders/ayahOfDay.ts`), a root sync hook that reschedules a 7-day plan, a shared animated preview card used by the first-run sheet, a one-time sheet for existing users, and Settings.

**Tech Stack:** Expo / React Native, expo-notifications (DATE triggers), zustand persist, Jest + RNTL.

**Spec:** `docs/superpowers/specs/2026-12-19-adhkar-of-the-day-design.md`

## Global Constraints
- Off by default (`enabled: false`); persisted key `jariya.adhkarOfDay`.
- At most 1 per day, `ADHKAR_OF_DAY_DAYS = 7`; data tag `jariyaAdhkar: true`.
- Windows: morning Fajr+15 … Dhuhr−30; evening Asr+15 … Maghrib; sleep Isha+30 … Isha+90; afterSalah prayer+5 … +20.
- Pick depends only on (date, per-install seed) — deterministic.
- Quran parts are never quoted (ADR 0023); body from `text` parts only.
- Never on a child's device. Only `ask:true` permission from the switch / sheets.
- Repo prettier style: single quotes in .ts/.tsx app code; don't reformat whole files.

## Review Focus
- No prayer times (no location): plan is empty, nothing scheduled, no crash.
- A window already past today (now after it): that day is skipped, later days still planned.
- Set already done today: today's notification skipped.
- Permission refused when turning on: switch stays off.
- Existing user who answered the first-run sheet before this feature: sees the one-time sheet exactly once; new users never see both.

---

### Task 1: Planner + store (`adhkarOfDay.ts`)
**Files:** Create `mobile/src/features/adhkar/adhkarOfDay.ts`, test `mobile/src/features/adhkar/__tests__/adhkarOfDay.test.ts`
**Produces:**
- `type AdhkarOfDayKind = 'morning' | 'evening' | 'sleep' | 'afterSalah'`
- `pickForDay(date: string, seed: number): { kind; prayer: PrayerName | null; fraction: number }` (hash-based)
- `planAdhkarOfDay({ now, prayerDays, seed, language, doneToday?: (kind, slot) => boolean }): PlannedAdhkar[]`  `PlannedAdhkar = { fireAt: Date; title: string; body: string; data: AdhkarOfDayData }`
- `adhkarOfDaySample(kind, prayer, language): { title; body }`, `adhkarRoute(kind, prayer)`, `isAdhkarOfDayData(v)`
- `useAdhkarOfDay` store `{ enabled, seed, asked, setEnabled, setAsked }`; `turnOnAdhkarOfDay(): Promise<boolean>` (asks permission); `rescheduleAdhkarOfDay(plan | null)`
- [ ] Tests: deterministic pick; fireAt inside each kind's window; ≤1 per day, ≤7; past-window day skipped; no-times → []; done-today skip; route/data guard; body never empty, from text parts; Arabic body for `ar`.
- [ ] Implement, run `npx jest src/features/adhkar/__tests__/adhkarOfDay.test.ts`, commit.

### Task 2: Sync hook + tap routing
**Files:** Create `mobile/src/features/adhkar/useAdhkarOfDaySync.ts`; modify `mobile/app/_layout.tsx` (mount), `mobile/src/features/reminders/useReminderSync.ts` (route `isAdhkarOfDayData`).
- [ ] Test (`__tests__/useAdhkarOfDaySync.test.tsx`): off → `rescheduleAdhkarOfDay(null)`; on → plan scheduled; child device → null.
- [ ] Implement like `useAyahOfDaySync` (prayerDays try/catch, AppState refresh), commit.

### Task 3: Preview card + first-run sheet + existing-user sheet + Settings
**Files:** Create `mobile/src/features/adhkar/AdhkarOfDayCard.tsx` (cycling lock-screen preview, switch, gold-on, star turn, haptic), `mobile/src/features/adhkar/AdhkarOfDayAsk.tsx` (one-time sheet); modify `FirstRunReminders.tsx` (card, off default; summary row; marks `asked`), `app/(tabs)/today.tsx` (mount ask), `ReminderSettings.tsx` (switch row both branches); strings in `shared/strings/{en,ar,ha}.json` group `adhkarOfDay` + `mobile/src/copy.ts`; regenerate catalogs.
- [ ] Tests: first-run card off by default, turning on + location enables store; summary row; ask sheet shows only when `welcome.done && remindersAsked && !asked`, "Not now" sets asked; Settings switch.
- [ ] tsc, lint, jest adhkar/reminders/settings; commit; PR.
