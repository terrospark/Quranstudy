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
An opt-in, off-by-default feature that blocks other apps on a Child Device until the Learner's Daily Portion for the day is done. The lock follows the Learner's `daily_portion_settings.timezone`: that timezone decides which day it is and when the Lock Start Time falls.
_Avoid_: app blocker, screen lock, parental lock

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

**Fail-open**:
When a Child Device has not checked in for 24 hours (`FAIL_OPEN_AFTER_MS` in `server/src/quranLock/state.ts`), the server marks its Quran Lock stale and the phone stops locking. The Parent sees a stale notice in the Family tab.
_Avoid_: Auto-unlock, timeout

**Tamper report**:
A report from a Child Device that a Quran Lock safeguard was turned off: `usage_access_revoked`, `overlay_revoked` or `service_stopped`. It is shown in the Family tab. The Parent can also opt in to an email (off by default), sent at most once per 24 hours per Learner.
_Avoid_: Violation, breach alert

**Grammar Topic**:
One Arabic grammar concept a Learner practises, such as idafa or inna and its sisters. Each belongs to a level (Beginner or Intermediate) and has one Rule Card.
_Avoid_: Lesson, chapter, unit

**Rule Card**:
The short refresher for a Grammar Topic: a few plain lines and two examples, shown before a Grammar Drill and behind the hint button.
_Avoid_: Lesson, explanation page

**Grammar Item**:
One question in the grammar bank, with a fixed answer and an explanation. Each has a stable ID and is scheduled for Review like a word. A Grammar Item taken from the Quran carries its surah:ayah reference.
_Avoid_: Question, exercise, card

**Grammar Drill**:
One run of up to 10 Grammar Items, from one Grammar Topic or mixed across a level.
_Avoid_: Session (that is the Daily Session), quiz, test

**Grammar mastery**:
How far along a Learner is with a Grammar Topic, labelled New, Learning or Mastered like vocabulary and read from the Learner's Review state for its Grammar Items.
_Avoid_: Score, level
