# Quran Lock on a child's iPhone (set up by the Parent)

Date: 2026-12-20. Status: approach and outline approved by the founder in conversation
("go ahead"); this document is the written form. Builds on the Self-lock
(`2026-12-19-quran-lock-iphone-design.md`, ADR 0026) and on the Parent-controlled lock of
ADR 0001. Android is parked: nothing here changes how the Android lock behaves.

## Intent

A Parent can put Quran Lock on their child's iPhone: from the Lock Start Time, the apps the
Parent chose stay closed until the child has read the Daily Portion, or the Parent opens
them. The Self-lock already does the blocking on iPhone, but its owner can switch it off;
that is a personal habit tool, not something a Parent can rely on. This adds the Parent.

Why now: the Self-lock engine (Swift module and three extensions) is built and on
TestFlight, and the Parent side (Parent PIN, Parent Override, check-in, reports) already
exists on the server for Android. The iPhone child lock joins the two.

## Goals

1. A Parent sets the lock up once, on the child's iPhone, in a few minutes.
2. The child cannot turn it off inside Jariya without the Parent PIN.
3. Where Apple allows it, the child cannot remove it in iPhone Settings either ("firm").
4. Reading the Daily Portion opens the lock at once, online or offline.
5. The Parent can turn it off or on, change the Lock Start Time, and give a Parent Override
   from their own phone (iPhone, Android or web: no native code on the Parent's side).
6. The Parent learns when the lock has stopped working (permission removed, phone silent).
7. The phone always opens again by itself if Jariya's server cannot be reached for a day.

## Non-goals

- Android (parked), and any change to the Android lock's behaviour.
- Choosing or seeing the child's apps from the Parent's phone.
- Instant delivery of a Parent Override to a closed app (needs server push: see Limits).
- Usage reports, per-app time limits, bedtime schedules, web filtering as a feature.
- Locking two phones of one child at once (one lock device per Learner stays, ADR 0001).
- Early unlock on a child's phone (Parent Override takes its place).

## Anti-goals

- A phone the child or the family can never get out of, for example because Jariya's server
  is gone or the Parent forgot the PIN.
- Sending app names, app choices or usage to the server.
- Any Quran text on the blocking screen or in a notification.
- A lock without confirmed parental consent.
- Shaming or frightening words on the blocking screen.

## Two strengths

Apple gives an app Screen Time permission in two ways, and the phone's Apple account
decides which is possible.

| | Firm | Soft |
|---|---|---|
| Apple permission | as a child (`.child`) | as the phone's owner (`.individual`) |
| Needs | the child's Apple account is a child account in the Parent's Family Sharing group; a parent or guardian approves on the child's phone | nothing |
| Turn off in Jariya | Parent PIN | Parent PIN |
| Remove in iPhone Settings | needs the parent or guardian | the child can do it; Jariya then reports it to the Parent |

Setup tries firm first. If Apple says the account is not a child account, Jariya explains
this in plain words and offers soft, so a hand-me-down phone on an adult account still gets
a lock, honestly labelled. The Parent's screen always shows which strength is in use.
Working names for the glossary: **Firm lock** and **Soft lock** (my call; rename freely).

This departs from the ADR 0001 addendum of 2026-11-23, which said the iPhone permission
"must be granted as a child through Family Sharing". The new ADR records the soft lock as a
deliberate second choice.

## What the Parent does

**On the child's iPhone (once, with the child):**

1. Pair the phone as today (QR code, or username and Child PIN).
2. Child's profile sheet → Quran Lock → type the Parent PIN.
3. Read the disclosure and agree.
4. Approve Apple's Screen Time prompt (firm), or accept the soft lock.
5. Choose the apps to block; then tap Jariya so it is never blocked (same two steps as the
   Self-lock).
6. Allow notifications (optional; the blocking screen changes its words if refused).
7. Choose the Lock Start Time (30-minute steps; default 16:00, the server's default).

The server's existing conditions still apply before it accepts "on": confirmed parental
consent, a Parent PIN, a Daily Portion counted in ayahs or pages, the policy acknowledged.

**On the Parent's own phone (any time):** Family → the child → Quran Lock shows

```
Quran Lock                         On
Locking: Maryam's iPhone · Firm lock
Last heard from this phone: 10 minutes ago

[ Unlock for 30 minutes ] [ 1 hour ] [ 2 hours ]     (or: Open until 17:30 · Lock again)
Lock Start Time                     16:00
Apps are chosen on Maryam's iPhone.
Email me when the lock stops working      ( on )
Recent changes on the phone
  Screen Time permission was removed · today 14:02
```

- Before setup on the iPhone, this screen cannot turn the lock on; it says "Set this up on
  the child's iPhone" with the steps. After setup, off and on both work from here.
- No app list for an iPhone: Apple keeps the choice on the child's phone.

## What the child sees

- From the Lock Start Time until 23:59, the chosen apps show the blocking screen:
  "Quran first", a line saying reading today's portion opens the apps and that a parent can
  also open them, and one button, "Open Jariya" (a notification that opens Today, as in the
  Self-lock). There is no Early unlock line.
- Finishing the Daily Portion opens everything for the rest of the day, at the same moment
  the portion is marked done, online or not.
- A Parent Override opens everything until its end time, then the lock returns.
- In Jariya, the Quran Lock screen is read-only until the Parent PIN is typed (as on Android).
  With the PIN: off/on, Lock Start Time, change the apps, Parent Override.
- The Self-lock row in Settings is not shown on a Child Device.

## Rules

1. **Who decides.** The server keeps the Parent's rules (on/off, Lock Start Time, Parent
   Override, which phone) and decides whether the Daily Portion is done. The phone keeps a
   copy of those rules and decides by itself, minute to minute, whether to block. Apple's
   extensions run while Jariya is closed and cannot ask a server, so the phone must be able
   to decide alone.
2. **Sync.** The phone fetches the rules when Jariya starts, each time it comes to the front,
   after any change made on the phone, and in the existing background task when iOS allows.
   Each successful fetch is also the check-in the Parent sees.
3. **Window.** Lock Start Time → 23:59 in the phone's local time, every day. A day whose
   portion is done is never locked. A Daily Portion that cannot be completed (unit minutes, or
   none) never locks: the state answer says `goalReady: false` and the phone stays open, keeping
   the app choice and the permission, as if the Parent had turned the lock off.
4. **Done.** Marked on the phone the moment the portion completes (optimistic), confirmed
   by the next sync. The server's `doneToday` is about its `today` (the Learner's day in the
   Daily Portion time zone); the phone uses it only when `today` equals the phone's own date,
   otherwise only its own mark counts. Same day rules as the Self-lock, including its stale-day guard.
5. **Parent Override.** 30 minutes, 1 hour or 2 hours (server maximum stays 240 minutes).
   Given from the Parent's phone it reaches the child's phone at its next sync; in practice
   the Parent says "open Jariya". Given on the child's phone with the Parent PIN it applies
   at once. The remaining time comes from the server's clock (end minus server now), not the
   phone's. "Lock again" travels the same way.
6. **Fail open.** If the phone has had no successful sync for 24 hours, it does not block,
   and it stops blocking when the 24 hours run out. The Parent sees the existing
   "not heard from this phone" notice. Blocking resumes at the next successful sync. The phone
   itself re-arms the wake (the end of an override or the 24 hours) every time its interval
   starts or ends, so the end is not lost if the app never runs again.
7. **Permission removed.** If the lock is on and Apple's permission is no longer approved,
   the phone reports `screen_time_revoked` at its next sync; the Parent sees it under Recent
   changes and, if chosen, by email (existing limit: one email per 24 hours per Learner).
   The child's Quran Lock screen shows how to restore it.
8. **Turned off by the Parent.** Blocking stops at the next sync. The app choice and Apple's
   permission stay, so the Parent can turn it on again from their own phone.
9. **Letting go.** Sign-out (needs the Parent PIN), a revoked device, the lock moved to
   another phone, or a deleted account: the phone clears the blocking, forgets the app
   choice and gives Apple's permission back, so Jariya can be deleted like any app.
10. **Never blocked.** Jariya itself (the "tap Jariya" step). Emergency calls are Apple's.
11. **One lock per phone.** A Child Device runs the child lock only; a phone signed in as
    an adult runs the Self-lock only. Signing in as a child clears a Self-lock first (sign-out
    already does).

## Approaches considered

- **A. One engine on the phone, the Parent's rules on the server, the phone decides from
  its copy (chosen).** Reuses the Self-lock's Swift code and the server's Parent routes.
  Works offline. Costs: an override is not instant; rules exist in TypeScript and Swift and
  must be tested against one shared case file, as today.
- **B. The server decides, as on Android.** The phone would ask "locked now?". Rejected:
  Apple's extensions cannot call a server, so the lock would be wrong whenever Jariya is
  closed or offline.
- **C. Apple's own parent flow: the Parent chooses apps on their iPhone and the choice is
  sent to the child's phone.** Rejected for now: the Parent must own an iPhone, the (opaque)
  app choice would pass through our server, and Apple's documentation does not promise that
  a choice made on one phone works on another. Kept as the fallback if the spike shows the
  app picker does not work on a child-authorised phone.
- **D. A second, separate lock engine for children.** Rejected: the Swift rules already
  exist in four copies kept equal by a test; a second engine doubles that for no gain,
  because a phone is never both a Child Device and an adult's phone.

## How it is built (my calls unless marked)

**Phone, Swift** (`mobile/modules/quran-lock/ios`, `mobile/targets/QuranLock*`):
- The saved state gains a mode (`self` or `child`), an open-until time (Parent Override)
  and the time of the last successful sync. `self` behaves exactly as today.
- In `child` mode: no Early unlock (the blocking screen has no second button and the action
  extension ignores it); blocking also requires the last sync to be under 24 hours old; a
  one-off schedule clears the blocking when the 24 hours or an override run out, the same
  way the Early unlock end is scheduled today.
- The module can ask for permission as a child or as an owner, report which it holds, and
  give it back.
- Same App Group and settings store as the Self-lock (rule 11 makes this safe).
- The rules stay duplicated in TypeScript and Swift, both run against
  `lock-rules-cases.json`, which gains child-mode cases.

**Phone, app** (`mobile/src/features/quranLock/child/`, `mobile/app/quran-lock.tsx`):
- On iPhone the child's Quran Lock screen becomes the flow above instead of "not supported".
- A sync hook for a Child Device on iPhone: fetch rules → push to the Swift module → report
  a removed permission. It reuses the existing outbox and background task.
- The Parent's screen (`mobile/app/family/quran-lock.tsx`) learns about iPhones (no app
  list, strength, "set up on the phone"). Its hard-coded English moves to `shared/strings`
  (ADR 0003) while it is open. The Android child screen is left as it is.
- All new words go in `shared/strings` in en, ar and ha; ar and ha need a native check.

**Server** (`server/src/quranLock`, `server/src/child`, one migration):
- A paired device records its platform (`android` or `ios`). The phone reports it when it
  pairs and again at every sync, so a phone paired before this change is corrected the
  first time it opens Jariya. An empty platform is treated as Android.
- The lock settings record the iPhone strength (`firm` or `soft`), set only from the Child
  Device during setup. Empty means "not set up on this iPhone yet".
- Turning on for an iPhone that has no strength recorded is refused
  (`setup_on_device_required`).
- The phone's state answer gains the Lock Start Time and "done today" (added fields; the
  Android client ignores them). The Allowlist is not used for an iPhone.
- A new report type `screen_time_revoked`.
- Everything stays behind the existing checks: own child only, Parent PIN from a Child
  Device, consent, server-only tables. Tests for each new rule, including the database tests.

**Switch.** A separate flag for the child lock (not the Self-lock's flag), and the test
build must also show the Family area, which the MVP hides today. The Self-lock stays
available without Family.

**Documents.** ADR 0027 (child lock on iPhone, firm and soft, phone decides from a copy of
the rules); CONTEXT.md terms; `docs/PRIVACY.md` gains the iPhone lock: what is stored (phone
type, strength, Lock Start Time, override times, permission-removed reports) and what never
is (app names, app choices, usage). The setup disclosure on iPhone is new text naming
Screen Time; the founder approves it with the other strings.

Consent version (my call, the founder may overrule): stays `2026-11-quran-lock`. The kinds
of data are the ones that policy already names, no family uses Quran Lock yet (Family is
hidden and the Android lock was never built), and a new version would ask every existing
Parent to consent again for a feature they cannot see. `docs/PRIVACY.md` is still a draft;
the version changes when the foundation finalises it.

## First step: a spike on a real child iPhone

Nothing here has been proven on a device, and Apple's documentation leaves gaps. Before the
full build, one throwaway test build with a hidden screen answers:

1. Does asking as a child succeed on a child account, and what exactly comes back on an
   adult account or when another parental-control app holds the permission?
2. On a child-authorised phone, does the app picker shown on that phone list its apps?
   (Apple documents the picker for "a parent device" and "an individually authorized
   device" only.) If not: approach C, which needs a founder decision.
3. Do the schedule, the blocking screen and its button behave as under the owner permission?
4. Can the child delete Jariya or remove the permission in Settings? What does the app see
   after a parent removes it?
5. Does giving the permission back from the app work without the parent's Apple password?
6. How often does the background sync really run on a phone left alone for a day?

It needs from the founder: a second iPhone signed in to a child Apple account in their
Family Sharing group, and the device added to the test build.

**If the spike fails (my calls).** If asking as a child is impractical, or the app picker
does not work on a child-authorised phone, this round ships the soft lock alone, labelled as
such. Approach C is not built without a new founder decision, because it sends the (opaque)
app choice through the server, which the anti-goals forbid.

**Order (my call).** As of 2026-12-20 the Self-lock device checklist (plan 2026-12-19,
Task 8) has not been run; nothing has been seen working on a phone. So:

1. Work that needs no device goes first: the server changes, the rules and their shared
   cases, the soft lock path, the Parent's screen. The soft lock needs no child account.
2. The first test build carries both the hidden spike screen and the Self-lock, so one
   build serves the Self-lock checklist and the spike.
3. The parts that depend on the Self-lock's four unknowns (notification from the blocking
   screen, redraw after a tap, the scheduled wake that ends an override or the 24 hours,
   whether Phone can be blocked) are finished only after that checklist. If the scheduled
   wake does not work, the fallback is that blocking ends when Jariya is next opened, and
   the daily schedule's own start and end re-check the rules.
4. Firm is added after the spike answers questions 1, 2, 4 and 5.

**Who it is for in this round (my call).** Internal TestFlight testers only, behind the
flag, like the Self-lock. Words still go through `shared/strings`, because the repository
rule and its CI check do not depend on the audience.

## Limits to tell families plainly

- A Parent Override from the Parent's phone waits until Jariya is next opened on the child's
  phone. Instant delivery needs push notifications from our server, which the app does not
  have and which is a foundation decision.
- A soft lock can be removed in iPhone Settings by the child. The Parent is told afterwards.
- A child who keeps Jariya closed and offline for 24 hours gets an open phone (rule 6); the
  Parent sees the phone has gone silent.
- Changing the phone's clock can move the window. A Parent can lock date and time in Apple's
  own Screen Time settings.
- If the phone's time zone differs from the Daily Portion's, "done today" can disagree for
  a few hours (same as the Self-lock).
- It needs a store build; it cannot arrive as an over-the-air update.

## Left to the builder

Exact wording of strings, screen layout within the existing Sand components, names of
columns and fields, how the test build reveals the Family area, the shape of the hidden
spike screen, and the order of tasks after the spike.
