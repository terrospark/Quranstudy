# 0027. Quran Lock on a child's iPhone, set up by the Parent

Date: 2026-12-20
Status: accepted. Nothing in it has run on a device yet, and the Firm lock stays switched off
until the spike (below) has been answered.

## Context
ADR 0001 built the Parent-controlled Quran Lock for a Child Device on Android and, in its
addendum of 2026-11-23, said the iPhone version would come later and would need the Screen
Time permission "granted as a child through Family Sharing". ADR 0026 then built a Self-lock
on iPhone: the Learner locks their own phone, and can switch it off. A Self-lock is a personal
habit tool; a Parent cannot rely on it.

The Self-lock engine (the `QuranSelfLock` Swift module and three extension targets) is built
and on TestFlight, and the Parent side (Parent PIN, Parent Override, check-in, reports) exists
on the server. This ADR joins the two so a Parent can put Quran Lock on a child's iPhone. It
departs from the 2026-11-23 addendum (which kept the iPhone parent mode behind a child-only
permission) and from ADR 0026's "parent mode on iPhone is later". Android is untouched.

## Decision
- **One engine, two strengths.** The same Swift module runs both. A **Firm lock** uses Apple's
  child permission (`.child`, the child's Apple account in the Parent's Family Sharing group):
  the child cannot remove it in iPhone Settings. A **Soft lock** uses the phone owner's
  permission (`.individual`) plus the Parent PIN inside Jariya: the child can remove it in
  iPhone Settings, and Jariya then tells the Parent. Setup tries Firm first when it is
  switched on; if Apple says the account is not a child account (or the request is cancelled,
  or another app holds Screen Time) Jariya says so in plain words and offers Soft. The Parent's
  screen and the child's screen always show which strength is in use. *Why:* a hand-me-down
  phone on an adult Apple account should still get a lock, honestly labelled, and the soft
  lock needs no child account to build and test.
- **The server keeps the Parent's rules; the phone decides from its copy.** The server holds
  on/off, Lock Start Time, Parent Override, which phone, and whether the Daily Portion is done
  (ADR 0006). The phone fetches a copy at start, when Jariya comes to the front, after any
  change made on the phone, and in the background task when iOS allows. Each successful fetch
  is also the check-in the Parent sees. Between fetches the phone decides alone, minute to
  minute. *Why:* Apple's extensions run while Jariya is closed and cannot call a server.
  Reading opens the lock at once, offline too, as in the Self-lock.
- **The rules stay written twice**, in TypeScript (`mobile/src/features/quranLock/self/rules.ts`)
  and Swift (`mobile/modules/quran-lock/ios/Shared/LockRules.swift`), both run against
  `lock-rules-cases.json`, which gained child-mode cases.
- **Setup happens on the child's iPhone.** Pair the phone, open the child's Quran Lock, type
  the Parent PIN, read the disclosure, accept Apple's Screen Time prompt, choose the apps, tap
  Jariya so it is never blocked, choose the Lock Start Time. Apple keeps the app choice (opaque
  tokens) on that phone. The server stores the phone's platform and the lock's strength, and
  refuses to turn the lock on for an iPhone that has none (`setup_on_device_required`). From
  then on the Parent can turn it off and on, change the Lock Start Time and give a Parent
  Override from any phone or the web.
- **Parent Override replaces Early unlock.** There is no Early unlock on a Child Device: the
  shield has one button ("Open Jariya"), and the action extension ignores a second. A Parent
  Override of 30 minutes, 1 hour or 2 hours (server maximum 240) is the way to open the apps
  early. Given on the child's phone with the Parent PIN it applies at once; given from the
  Parent's phone it arrives at the child's next sync. Its remaining time is computed from the
  server's clock (end minus server now), never the phone's wall time.
- **The state answer carries `goalReady`, `today` and `timezone`.** A Daily Portion that cannot be
  completed (minutes, or none) never shields (`goalReady: false`, phone plan = off, permission
  kept). `lockStartTime` and `today` are in the Daily Portion's time zone (`timezone`, null when
  unset); the phone converts the start to its own clock for today, and `doneToday` counts only when
  `today` equals the date *in that zone* right now, so a day finished on another device opens this
  phone even when the phone's date differs. The Lock Start Time is at most 23:00 (the server
  answers 400 for a later one; Screen Time needs a window before midnight). A lock for an iPhone with no
  strength set on the phone itself answers off.
- **Fail open after 24 hours.** A phone with no successful sync for `FAIL_OPEN_AFTER_MS`
  (24 h) does not block; a one-off scheduled wake clears the blocking when that or an override
  runs out. Blocking resumes at the next successful sync. The Parent sees the existing "not
  heard from this phone" notice. *Why:* a phone the family can never get out of (server gone,
  PIN forgotten) is an anti-goal.
- **`screen_time_revoked` report.** If the lock is on and Apple's permission is no longer
  approved, the phone reports a new tamper type at its next sync. The Parent sees it under
  Recent changes and, if chosen, by email (one email per 24 hours per Learner). The child's
  screen shows how to restore the permission, asking for the same kind as before.
- **Letting go.** Sign-out (needs the Parent PIN), a revoked device, the lock moved to another
  phone, or a deleted account: the phone clears the blocking, forgets the app choice and gives
  the permission back, so Jariya can be deleted like any app.
- **One lock per phone.** A Child Device runs the child lock only (no Self-lock row); an adult
  phone runs the Self-lock only. Signing in as a child clears a Self-lock first.
- **Consent version stays `2026-11-quran-lock`.** The kinds of data are those it already names,
  and no family uses Quran Lock yet (Family is hidden, the Android lock was never shipped).
  `docs/PRIVACY.md` is still a draft; the version changes when the foundation finalises it.
- **Switch.** `EXPO_PUBLIC_QURAN_LOCK_CHILD` (not the Self-lock's flag) turns on the child lock
  and, in that test build only, shows the Family area that the MVP hides. The Firm lock has its
  own constant, `FIRM_LOCK_ENABLED` in `mobile/src/features/quranLock/child/strength.ts`, which
  stays `false`. Everything for Firm is built and tested with it injected both ways.
- **Internal only.** TestFlight testers, behind the flag. Words still go through
  `shared/strings` in en, ar and ha.

## Rejected
- **B. The server decides, as on Android.** The phone would ask "locked now?". Rejected:
  Apple's extensions cannot call a server, so the lock would be wrong whenever Jariya is closed
  or offline.
- **C. Apple's own parent flow:** the Parent picks the apps on their own iPhone and the choice
  is sent to the child's phone. Rejected for now: the Parent must own an iPhone; the opaque app
  choice would pass through our server, which the anti-goals forbid; and Apple does not promise
  a choice made on one phone works on another. It is the fallback if the spike shows the app
  picker is empty on a child-authorised phone, and needs a new founder decision before any build.
- **D. A second Swift module or lock engine for children.** Rejected: the rules already exist
  in four copies kept equal by a test; another engine doubles that for no gain, because a phone
  is never both a Child Device and an adult's phone.
- **Server push for Parent Override.** Not built: the app has no push, and adding it is a
  foundation decision (see follow-ups).

## Consequences
- A Parent can lock a child's iPhone with no Apple Family Sharing set-up if they accept a Soft
  lock, and with one if Firm turns out to work.
- A Soft lock can be removed in iPhone Settings by the child. The Parent is told afterwards.
- A Parent Override given from the Parent's phone waits until Jariya is next opened on the
  child's phone (or the background task runs).
- A child who keeps Jariya closed and offline for 24 hours gets an open phone.
- Changing the phone's clock can move the window; a Parent can lock date and time in Apple's
  Screen Time settings. If the phone's time zone differs from the Daily Portion's, the start time
  is converted and "done today" follows the Daily Portion's date; only a phone whose zone is
  unknown to the server (`timezone: null`) reads both on its own clock.
- Screen Time code runs only on a device and arrives only through a store or TestFlight build,
  never an over-the-air update.
- **Nothing here has run on a device.** The Self-lock device checklist (plan 2026-12-19, Task 8)
  has not been run either; the server, rules, sync and screens are covered by unit tests only.
- **Firm stays off until the spike passes.** A hidden "Device checks" screen
  (`mobile/app/quran-lock-spike.tsx`, child-lock test build on iPhone only) lets the founder run
  the questions on a second iPhone signed in to a child Apple account. Firm is switched on
  (`FIRM_LOCK_ENABLED = true`, then the default-asks-individual test updated) only if questions
  1, 2, 4 and 5 below come out well. If the app picker is empty on a child-authorised phone,
  this round ships the Soft lock alone and approach C waits for a founder decision.

## Spike questions (answers to be written here)
1. Does asking as a child succeed on a child account, and what comes back on an adult account or
   when another parental-control app holds the permission?
2. On a child-authorised phone, does the app picker list that phone's apps?
3. Do the schedule, the blocking screen and its button behave as under the owner permission?
4. Can the child delete Jariya or remove the permission in Settings; what does the app see after
   a parent removes it?
5. Does giving the permission back from the app work without the parent's Apple password?
6. How often does the background sync really run on a phone left alone for a day?

## Follow-ups
- Run the spike on a real child iPhone and record Q1–Q6 above.
- Native-speaker check of the Arabic and Hausa strings (the `quranChild*` and `quranLockStrength*`
  keys).
- Founder approval of the iPhone disclosure text (`quranChildDisclosure`).
- Push notifications for Parent Override (a foundation decision).
- Whether the shield's scheduled wake works on a device; if not, blocking ends at the next
  Jariya open and the daily schedule re-checks.
