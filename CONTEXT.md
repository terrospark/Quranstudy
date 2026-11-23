# Jariya

A free Quran-learning app by Alameen Foundation. Adults hold accounts; the people learning are Learners, including children managed by a parent.

## Language

**Account**:
The adult (18+ attested) who signs in. Owns one or more Learners.
_Avoid_: User, profile

**Learner**:
A person learning the Quran, whether the adult themselves (`self`) or a child added by a parent. A child Learner has no email; they sign in on a Child Device with a username and Child PIN.
_Avoid_: Student, kid, child account

**Parent**:
The Account holder who manages one or more child Learners and gave parental consent for them.
_Avoid_: Guardian, admin

**Daily Portion**:
A Learner's Quran portion for the day, marked done once per Learner-day. The server decides whether it is done. Code and API names use `daily_portion` (routes: `/daily-portion`).
_Avoid_: assignment. The Expo app's UI copy currently says "daily goal" (`mobile/src/copy.ts`); reconcile the wording when Quran Lock copy is written.

**Quran Lock**:
An opt-in, off-by-default feature that blocks other apps on a Child Device until the Learner's Daily Portion for the day is done.
_Avoid_: Quran Lock, app blocker, screen lock, parental lock

**Child Device**:
A phone signed in as one child Learner through a one-time QR pairing from the Parent. A Parent can revoke it, which takes effect at once.
_Avoid_: Kid's phone, client device

**Pairing**:
The one-time QR token a Parent generates to sign a Child Device in as a Learner.
_Avoid_: Invite, link code, Pairing Code

**Parent PIN**:
The 6-digit code, one per Account, that only the Parent knows and that gates Parent-only settings on a Child Device.
_Avoid_: Parent password, parent gate

**Child PIN**:
The 6-digit code a child Learner uses with their username to sign in. It is separate from the Parent PIN.
_Avoid_: Child password

**Lock Start Time**:
The Parent-set time of day, in the Learner's timezone, when a Quran Lock begins for that day.
_Avoid_: Curfew, schedule

**Allowlist**:
The apps that stay usable during a Quran Lock: Jariya, phone, emergency calling and essential system settings, plus any the Parent adds.
_Avoid_: Whitelist, exceptions

**Parent Override**:
A time-bounded, logged unlock of a Quran Lock granted by a Parent from their own phone.
_Avoid_: Bypass, emergency unlock
