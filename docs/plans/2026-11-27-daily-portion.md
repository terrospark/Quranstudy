# Daily Portion: making it a complete feature

Status: decisions agreed with the owner on 2026-11-27 (interview, Q1–Q22). Not built.
Terms follow `CONTEXT.md`. See ADR 0006.

## Problem

The core loop exists (set an amount, read, completion screen, streak with a rest day) but the feature feels unfinished: no reminder, setup buried in Settings, no choice of where to start, a Today card that speaks in a river metaphor and "step 1 of 3", and nothing that ties the daily amount to finishing the Quran.

## Decisions

| # | Decision |
|---|----------|
| 1 | Reading the ayat completes the portion and keeps the streak. Review, root word and reflect are optional extras afterwards. |
| 2 | Amount is a free amount by default, with an optional Khatmah Target. |
| 3 | Start position is chosen at setup: "from where I'm reading" (default) or a chosen surah. |
| 4 | One reminder a day, off by default, offered at setup, silent once the portion is done. |
| 5 | Setup is a skippable onboarding step, a "Set a Daily Portion" card on Today when none exists, and Settings to change it. |
| 6 | Under 13: only the Parent sets the portion. 13 and over: the Learner sets it; the Parent sees every child's week. |
| 7 | After a bad week or long gap, offer a gentler portion once, as a suggestion to accept or dismiss. Never change the amount silently; never a failure message. |
| 8 | Khatmah Target is picked from presets (1 month, 3 months, 6 months, 1 year, 2 years) or a custom date; each shows the resulting daily amount before committing. |
| 9 | Falling behind keeps the amount and quietly shows the new finish date. "Catch up" is offered only when asked for. |
| 10 | Units: ayat and pages. Minutes stays as a free amount only ("Read for 10 minutes", continuing from the reading position); a target cannot use minutes. |
| 11 | Reading past the portion is extra for that day, not banked. Tomorrow starts where the Learner stopped. |
| 12 | Today card states the portion plainly: range, count, about how long ("Saba 18–22 · 5 ayat · about 4 min"). River and stream wording stays in the family section. |
| 13 | Reminder time: a clock time; "after Fajr" / "after Maghrib" only when prayer times are already set up. No new location prompt. |
| 14 | Once done, the card becomes a quiet "Done today · Saba 18–22" line with "Keep reading", and stops being Today's main action. |
| 15 | Finishing a Khatmah shows a completion screen with the dua and "May Allah accept it", then offers to start another. No points, ranks or share prompt. |
| 16 | Build order: the four slices below. |
| 17 | Notification permission is requested only when the Learner turns the reminder on. |
| 18 | On a shared device each Learner with a reminder gets one, naming them; reminders at the same minute merge into one. Under-13 reminders are set by the Parent. |
| 19 | The card's main button is "Start reading" / "Continue reading". The second "Continue reading" button on the card goes. |
| 20 | Existing portions keep working unchanged, including minutes. New choices appear when the setup sheet is next opened. |
| 21 | Offline reading must count. The two write-queue data-loss bugs are fixed in slice 1. |
| 22 | Recorded here, in `CONTEXT.md` and ADR 0006. |

## Slices

1. **Clarity.** Plain Today card and done state (12, 14, 19); reading completes the portion (1, 11); setup in onboarding and on Today (5); start position (3); setup sheet fully translated; write queue no longer drops Daily Portion writes on 4xx or sign-out (21). Uses what the server already supports.
2. **Reminder.** Decisions 4, 13, 17, 18.
3. **Khatmah Target.** Decisions 2, 8, 9, 10, 15. Needs new server work.
4. **Gentler portion.** Decisions 6 (age rule enforced) and 7.

## Known facts (checked in code, 2026-11-27)

- Session steps today: read, review (if due), root (if available), reflect (`mobile/src/features/session/steps.ts`).
- The server stores `reminder_time` and `start_position` (`server/src/progress/routes.ts`); the app sets neither, and schedules no Daily Portion notification.
- With unit `minutes` the server returns no portion range.
- Setup sheet: `mobile/app/family/daily-goal.tsx`, with hard-coded English ("a day", "Decrease amount").
- The server has portion-adjustment logic (`server/src/progress/habit.ts`) and the app has `mobile/src/api/habits.ts`; whether any screen shows it is not confirmed.
- Write-queue bugs: `mobile/src/state/reset.ts` wipes the outbox on sign-out; the drain drops 4xx writes silently.

## Open

- Whether onboarding currently has any Daily Portion step (none found).
- Whether the server already marks the portion done from reading alone, or the client decides.
- Arabic and Hausa wording for new strings will be machine translation until reviewed.
