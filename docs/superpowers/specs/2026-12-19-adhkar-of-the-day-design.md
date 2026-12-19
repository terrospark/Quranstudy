# Adhkar of the day — design

Approved by the user on 2026-12-19 ("trigger it also for existing users to choose. go ahead").

## Intent
Gently bring people back to Ḥiṣn al-Muslim with one notification a day, at a moment the book
itself ties to the prayer times. It must never be noisy: off by default, opt-in only.

## What people get
- At most **one** adhkar notification per day, off unless the person turns it on.
- Each day picks, at random, one of four kinds and a random moment inside its window:
  - Morning: Fajr + 15 min … Dhuhr − 30 min → chapter 27, slot `morning`
  - Evening: Asr + 15 min … Maghrib → chapter 27, slot `evening`
  - Before sleep: Isha + 30 … Isha + 90 min → chapter 28
  - After a prayer (one of the five at random): prayer + 5 … + 20 min → chapter 25, that prayer's slot
- Title: the set's name ("Evening adhkar"). Body: one short line of a real dua from that set
  (English meaning; Arabic interface → the dua's own Arabic text). Quran parts are never quoted
  (ADR 0023). Tapping opens that chapter/slot.
- A day whose set is already done today is skipped (only knowable for today).
- The pick is stable: it depends on the date and a per-install random seed, so re-planning on
  each return to the app never reshuffles, and different people get different days.
- 7 days planned ahead → 7 notifications; with prayer (35), reminders (9), ayah of the day (7)
  the total is 58, under iOS's 64.
- Never on a child's device.

## Asking
- **New users**: the first-run reminders sheet gains an "Adhkar of the day" card under the salah
  and portion switches, **off** by default. The card is a live lock-screen-style preview that
  cycles every ~3 s through morning / evening / sleep / after-salah samples (dots show which).
  Off: preview dimmed. On: preview lights gold, eight-point star turns, light haptic. The done
  summary gains a row.
- **Existing users** (already answered the first-run sheet): a one-time sheet over Today with the
  same card, "Turn on" / "Not now". Answering either way never asks again.
- **Settings → Reminders**: the same switch with a compact preview, for anyone, any time.
- Turning it on asks the phone for notification permission; refused → stays off.

## Approaches considered
1. Separate sync hook + planner modelled on the ayah of the day (chosen): same reconcile
   pattern, own `jariyaAdhkar` data tag, isolated tests.
2. Fold into the reminders planner: shares the learner-scoped prefs, but adhkar are device-only
   and guest-friendly, so it would drag learner/auth gating in. Rejected.
3. Random choice at schedule time with Math.random: reshuffles every foreground. Rejected.

## Left to the builder
Exact copy wording in en/ar/ha, animation timing, store shape (device-only zustand, persisted).
