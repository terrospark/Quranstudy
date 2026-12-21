# 0026. Quran Lock as a Self-lock on iPhone

Date: 2026-12-19
Status: accepted. The Parent-controlled lock on a child's iPhone is now in [0027](0027-quran-lock-child-lock-on-iphone.md).

## Context
ADR 0001 built Quran Lock for a Child Device on Android: the Parent sets it up, the server decides
when the Daily Portion is done, and the phone enforces it. The foundation now wants Quran Lock for
every Learner ("Quran before scrolling"), starting with iPhone. iOS allows no overlay or usage
polling; the only way to block apps is Apple's Screen Time API (FamilyControls, ManagedSettings,
DeviceActivity), which needs the Family Controls (Distribution) entitlement. Apple granted it to
the foundation's account on 2026-12-19.

## Decision
- **Self-lock, `.individual` authorization.** The Learner locks their own iPhone. Parent mode on
  iPhone (`.child`, Family Sharing) is later; Child Devices keep the Android parent mode of ADR 0001.
- **Our own Swift module**, not a third-party library: `QuranSelfLock` in
  `mobile/modules/quran-lock/ios`, and three extension targets built with `@bacons/apple-targets`
  (`mobile/targets/QuranLockMonitor`, `QuranLockShield`, `QuranLockShieldAction`). They share state
  through the App Group `group.org.alameenfoundation.jariya`.
- **State stays on the phone.** Chosen apps (opaque Apple tokens), Lock Start Time, today's done
  date and Early unlocks live only in the App Group. No server table, no reporting, nothing seen by
  anyone else. The lock owner is the Learner who turned it on (`jariya.quranSelfLock.owner`); only
  their Daily Portion opens it. Signing out clears it. Removing that Daily Portion turns it off.
- **Reading opens it at once, offline too.** The app marks the day done when the Daily Portion
  completes (optimistically, the same moment `useMarkDone` does), so there is no 24-hour fail-open
  as in ADR 0001: a Learner who reads is never stuck. The day is the phone's local date.
- **The lock window** runs from the Lock Start Time (30-minute steps, latest 23:00) to 23:59 each
  day, scheduled by DeviceActivity. A day already done is never locked.
- **Jariya is never blocked.** During setup the Learner picks Jariya in a second picker; its token
  is excepted, so blocking a whole category cannot shut Jariya out.
- **The shield cannot open Jariya** (Apple forbids it), so its button posts a local notification
  whose tap opens Today. If notifications are refused, the shield says to open Jariya.
- **Early unlock:** tap, wait 30 seconds, tap again → 15 minutes open; three a day; a started wait
  expires after 10 minutes. The rules are written twice (TypeScript `self/rules.ts`, Swift
  `LockRules.swift`) and both are checked against the same cases file,
  `modules/quran-lock/ios/Shared/lock-rules-cases.json`: jest runs the TypeScript, and
  `ios/Tests/check-lock-rules.swift` runs the Swift as a step of the iOS workflows in
  `codemagic.yaml` before each build.
- The shield's words and colours are written into the App Group by the app, in the Interface
  Language, because extensions cannot read the app's catalog.

## Consequences
- Every Learner on iPhone can use Quran Lock with no Parent and no account change on the server.
- The Learner can always turn it off, or revoke Screen Time in iPhone Settings; that is the point of
  a self-lock, so we only show a notice when permission was taken away.
- Four bundle IDs need the Family Controls capability in the developer portal.
- Screen Time code only runs on a device (not Expo Go, not the simulator for shields), so the
  native part is checked by hand on a development build; the checklist is in the plan
  (`docs/superpowers/plans/2026-12-19-quran-lock-iphone.md`, Task 8).
- Whether the Phone app can be blocked is still to be checked on a device.
