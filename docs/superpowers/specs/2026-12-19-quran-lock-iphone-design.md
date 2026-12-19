# Quran Lock on iPhone, for every Learner: design

Date: 2026-12-19. Status: approved by the founder 2026-12-19 (early unlock 15 min after a 30 s wait, 3 a day; parent mode on iPhone later).

## Intent

Quran Lock stops being only a parental control. Any Learner can turn it on for their own phone: from a time they choose, the apps they picked stay blocked until that day's Daily Portion is done. iPhone comes first (the founder tests on iPhone); Android's existing parent-controlled build stays as it is and is generalised later.

Why (our reading, not yet corrected by the founder): Quran before scrolling. A Learner who wants to read first in the day gets a gentle but real barrier, set up and kept by themselves.

## Goals

- An adult Learner on iPhone can turn Quran Lock on, pick the apps to block with Apple's picker, and pick a daily Lock Start Time.
- From that time, opening a blocked app shows a Jariya-styled block screen with "Read today's portion".
- When the server records the Daily Portion as done (reading alone completes it, ADR 0006), the apps open for the rest of the day.
- A way out exists: an early unlock for 15 minutes after a 30-second wait, at most 3 times a day.
- Nothing about which apps are picked or used leaves the phone.

## Non-goals (this design)

- Parent mode on iPhone (a Child Device locked by a Parent through Family Sharing). Later; it needs Apple's `.child` authorisation and the existing parent routes.
- Any change to the Android build; it stays behind `EXPO_PUBLIC_QURAN_LOCK`.
- Tamper reports, Parent Override, Parent PIN, emails — those are parent-mode features. A self-lock tells nobody anything.
- Making the lock hard to defeat. On iPhone, a person who authorised Screen Time for themselves can revoke it in iPhone Settings at any time; we accept that.

## Anti-goals (failure even if it works)

- A phone the Learner cannot get out of. Emergency calls always work (iOS guarantees it); Jariya itself is never blocked (see "Keeping Jariya open"); the early unlock always exists. Whether the Phone app can be shielded is checked on the device before any copy promises "phone calls always work".
- Locking someone out because the server or network is down. Reading offline unlocks on the phone at once (see "Unlocking"), and the early unlock covers the rest.
- Uploading app choices, usage or Screen Time data, or adding any analytics.
- Any Quran text inside the block screen or notifications other than plain interface copy (no ayah rendered outside the Mushaf rules).

## Constraints

- **Apple Family Controls entitlement** (`com.apple.developer.family-controls`) on the app *and on each extension bundle ID*. Distribution (TestFlight / App Store) needs Apple's approval per bundle ID, which takes weeks. As we understand it, the development entitlement only works with development-signed builds (run from Xcode); EAS "internal" iOS builds are ad hoc-signed, so they may need the distribution approval too. **The approval request must go in first**, and the first plan step must confirm whether an EAS development build on the founder's iPhone can use Screen Time before approval.
- No Mac: everything builds on EAS. There is no `ios/` folder (Expo continuous native generation), so extension targets, entitlements and the App Group come from a config plugin.
- Extensions run without React Native and with tight memory limits (the DeviceActivity monitor is roughly 6 MB). Their logic is small Swift, sharing state with the app through an App Group (`group.org.alameenfoundation.jariya`).
- Strings come from `shared/` (ADR 0003). Extensions can't read the TS catalog, so the app writes the block-screen and notification copy, in the Learner's Interface Language, into the App Group when the lock is set up and whenever the language changes.
- Apple's block screen (a "shield") can be styled — icon, title, subtitle, two buttons, colours — but a button cannot open Jariya. It can close the blocked app, or "defer" (redraw the shield).
- Apple's DeviceActivity schedules have a 15-minute minimum interval, which fits the 15-minute early unlock.
- CLAUDE.md: tests for app state; conventional commits; no SDKs beyond the foundation's rules.

## Approaches considered

1. **Open-source library** (`react-native-device-activity`): fastest, ready-made extensions and Expo plugin. Rejected by the founder: a sensitive feature would depend on outside code and be shaped by its limits.
2. **Our own Swift module and extensions** — **chosen by the founder.** Follows the existing local modules (`mobile/modules/jariya-recite`, `jariya-ui`). Full control, nothing extra to trust; more Swift and a longer build.

## How it works

### Pieces

- **Native module** — iOS code added to the existing `mobile/modules/quran-lock` (gains an `ios/` folder; `expo-module.config.json` lists both platforms). Functions exposed to JS: `authorizationStatus()`, `requestAuthorization()` (Screen Time, `.individual`), `pickApps()` (presents `FamilyActivityPicker`, saves the selection in the App Group, returns only counts), `pickJariya()` (the "always allowed" step), `configure({ startMinutes, enabled, copy, noPortionDates })`, `markDoneToday(dateKey)`, `state()` (enabled, locked now, unlocks left today).
- **Three extensions:**
  - **Monitor** (`DeviceActivityMonitor`): a daily repeating schedule from Lock Start Time to 23:59. `intervalDidStart`: shield the saved selection unless today is marked done or is a known no-portion day. `intervalDidEnd`: clear the shield. Also runs the 15-minute early-unlock schedule: on its end, it re-shields unless today is done.
  - **Shield look** (`ShieldConfigurationDataSource`): Jariya colours (from the generated theme tokens, copied into the App Group by the app), title "Quran first", subtitle with today's portion state, primary button "Read today's portion", secondary "Unlock for 15 minutes" (or "Wait 30 seconds…" / "No unlocks left today").
  - **Shield buttons** (`ShieldActionDelegate`): primary posts a local notification "Tap to read today's portion" that deep-links to the reader at today's portion (`jariya://…`), then closes the blocked app. If notification permission was denied, it just closes the app and the shield's subtitle says "Open Jariya to read". Secondary: the first tap stores the time and redraws ("Wait 30 seconds"); a tap 30 s or more later removes the shield, counts one unlock, and starts a 15-minute schedule.
- **Config plugin** — extends `mobile/plugins/withQuranLock.js` with the iOS side: Family Controls and App Group entitlements on the app, plus the three extension targets with their own entitlements. Builder's call whether to write the Xcode target code ourselves or use `@bacons/apple-targets` as a build-time tool only (nothing from it ships in the app); prefer it if it holds up, since it is the common way to add targets under Expo and it is not runtime code.

### Where state lives

All on the phone. The App Group holds: the opaque app selection, Jariya's own token ("always allowed"), enabled flag, Lock Start Time (minutes after local midnight), `doneDate`, known no-portion dates for the coming week, today's unlock count and wait-start time, and the copy/colours. **No new server tables or routes.** The server stays the judge of "done"; the phone unlocks optimistically when the last ayah of the portion is read on it, exactly as the Android path does today (`unlockForToday` in `mobile/src/features/quranLock/sync.ts`, called from the done mutation in `mobile/src/api/queries.ts` when `portion.remaining === 0`), and the outbox reconciles with the server later.

### Keeping Jariya open

Apple's app picker gives only opaque tokens, and a Learner may pick a category (Education, Books) that contains Jariya. Jariya's own token can only come from a picker, so setup has a second, one-tap picker step: "Tap Jariya so it's never blocked." That token is removed from the blocked apps and passed as the exception for blocked categories (`.specific(categories, except: [jariya])`). Setup can't be finished without it.

### Whose portion

The lock belongs to the Learner signed in on this phone who turned it on (the account's own Learner, not a child profile on the same account). Turning it on needs a Daily Portion to be set up. On a day the app knows has no Daily Portion (a rest day, or Daily Portion turned off), nothing is locked; a day the app knows nothing about is locked as usual, and reading unlocks it. The app refreshes the no-portion dates whenever it fetches the Daily Portion.

### Day and time

The schedule uses the phone's local time. The server's day follows `daily_portion_settings.timezone`. When they differ (travel), the app marks done using the server's answer and the date in the Learner's stored timezone; a mismatch can leave the lock up or down a few hours wrong — same accepted risk as the Android ADR addendum.

### Unlocking when the portion is done

- Read in Jariya on this phone, online or offline: when the last ayah is marked read, the app calls `markDoneToday` and clears the shield (same moment as Android's `unlockForToday`).
- Read on another device (iPad): the phone learns when Jariya next opens on it and refreshes today's state. The block screen's notification opens Jariya, which is enough. No background polling.
- Done before the Lock Start Time: the monitor sees `doneDate == today` and never shields.

### Turning it off

In Jariya: Settings → Quran Lock → off, after a confirm. Takes effect at once (delaying it would be pointless, because iPhone Settings can revoke Screen Time at any moment). Revoked in iPhone Settings: the app notices on next open, shows the lock as off and offers to turn it back on. Signing out of Jariya clears the shield and the App Group, like `clearLocal` on Android.

### Screens

- **Settings → "Quran Lock"** row, iPhone only, shown only when the native module is present (hidden in Expo Go / web).
- **Quran Lock screen** for a self-lock (separate from the parent-mode `app/quran-lock.tsx`, which stays for Child Devices): an on/off switch; "Choose apps to block" (shows "8 apps, 2 categories"); Lock Start Time picker (default 9:00 — builder can revisit); a one-line explanation of the early unlock and that phone calls always work; status line ("Locked until you read today's portion" / "Open — today's portion is done").
- First turn-on walks through Apple's Screen Time permission prompt, the app picker, the "tap Jariya" step, then asks for notification permission (needed for the block screen's "Read today's portion" button; turning on still works if it is refused).

```
 Quran Lock                     [ on ]
 ───────────────────────────────────────
 Apps to block          8 apps, 2 categories ›
 Lock starts at                    9:00 ›
 Open now — today's portion is done.
 You can unlock for 15 minutes, 3 times a day.
 Emergency calls always work.
```

### Rollout

- Behind the same `EXPO_PUBLIC_QURAN_LOCK` switch (now read per platform) until tested on the founder's iPhone and Apple has approved distribution.
- Needs a store build (native change); never an OTA.
- **This plan ends at the feature verified on a development build on the founder's iPhone.** TestFlight / App Store submission is a separate step (the `jariya-release` skill) once Apple approves.

## Domain and docs

- `CONTEXT.md`: Quran Lock is no longer only for a Child Device: "Self-lock" (a Learner on their own phone) vs parent mode on a Child Device. Avoid "Screen Time" as our own term. Lock Start Time can be set by the Learner in a self-lock.
- New ADR (0026): self-lock on iPhone via Screen Time `.individual`, local-only state, no reporting, shield cannot open the app so a notification bridges it.
- `docs/PLAN.md` B3 line updated.

## Testing

- **Jest (app state):** the self-lock settings screen and setup steps; the bridge that calls `markDoneToday` when the portion is finished (online and offline); no-portion dates written; sign-out clearing; feature hidden when the module is missing.
- **Pure decision logic** (should shield now? can early-unlock now? unlocks left?) lives in one small Swift file used by the extensions. It has XCTest unit tests in the module; they can't run on Linux, so the builder decides how they get run (EAS build step or a mirrored TS version under jest). Keep the logic small enough to review by eye either way.
- **On device:** a written checklist run on the founder's iPhone — lock at start time, read → unlock, early unlock with wait and count, done before start time, offline reading → unlock, rest day → no lock, Jariya picked inside a blocked category stays open, Phone app shieldable or not, revoke in Settings, sign-out.

## Left to the builder

- Target generation (own plugin code vs `@bacons/apple-targets`), file layout under `modules/quran-lock/ios`, extension bundle IDs (suggested `org.alameenfoundation.jariya.QuranLockMonitor`, `.QuranLockShield`, `.QuranLockShieldAction`).
- Exact copy (goes through `shared/strings`), the shield icon, default Lock Start Time.
- How the XCTests run.

## Founder action needed early

- Request the Family Controls (Distribution) entitlement from Apple for the app and the three extension bundle IDs, once the IDs are registered.
