---
status: accepted
---

# Quran Lock: server decides, the device enforces, no kiosk mode

Quran Lock blocks other apps on a Child Device until the Learner's Daily Portion is done. The server alone decides whether the Daily Portion is done (using the existing idempotent `done` route), and the Child Device enforces the lock locally with Android Usage Access plus a lock overlay. We deliberately do not use device-admin, kiosk or other tamper-proof modes.

We chose this for three reasons. Google Play restricts AccessibilityService for parental-control apps, which means a declaration form, a demo video and a prominent disclosure, while Usage Access and overlay are special permissions with no separate declaration. Jariya's rules forbid tracking SDKs and require minimal child data, so the foreground app name is read on the device and never uploaded. And a hard lock-down would add Play-policy and support burden that a free waqf app cannot carry. The cost is that a determined child can still revoke the permission, force-stop the app or uninstall it; we detect and report this to the Parent instead of preventing it.

## Considered Options

- **AccessibilityService as the primary mechanism.** Allowed for Parent-authorized parental control, but it needs the declaration form, a demo video and review, and an Android 17 Advanced Protection restriction is reported. It is the fallback only if Usage Access plus overlay cannot do the job.
- **Device admin or kiosk mode.** Much harder to defeat, but heavier permissions, a bigger Play-policy exposure and a worse failure mode (a locked phone with no way out).
- **Device-authoritative completion.** Simpler offline, but a child could edit the phone clock or local state. We accept an offline unlock from the outbox and let the server reconcile.
- **iOS first.** Screen Time (Family Controls) is more tamper-resistant, but needs Apple's entitlement approval, which takes weeks. iOS follows Android, and the server side is platform-neutral.

## Consequences

- The Parent PIN is checked on the server, online only. Offline, the settings stay locked, but enforcement keeps working.
- If the device has not checked in for 24 hours, the lock fails open and the Parent sees a flag in the Family tab.
- Pairing a device and turning the lock on needs a new NDPA parental consent version first, and the server must decide the day in the Learner's timezone. As built, no new column was added: the day uses `daily_portion_settings.timezone`, and the consent version was bumped to `2026-11-quran-lock`. See the build addendum (2026-11-23) below.

## Addendum 2026-11-23: iOS scope and device count

> Superseded in part by [0027](0027-quran-lock-child-lock-on-iphone.md): the iPhone Parent-controlled lock may also be a Soft lock (owner permission plus Parent PIN), not only a child permission.

- **iOS ships as the same feature**, built on Apple Screen Time (Family Controls) after Android. Quran Lock settings on the Child Device are read-only until the Parent enters the Parent PIN, and every change (turning the lock off, Lock Start Time, Allowlist) needs it. The Parent PIN is checked on the server, so this works the same on both platforms. The Family Controls entitlement must be requested early because review takes weeks. The child's Screen Time authorization must be granted as a child through Family Sharing, so the child cannot revoke it from iOS Settings without the parent.
- **One lock device per Learner.** A Child Device may stay signed in on up to `MAX_DEVICES_PER_CHILD` = 3 devices (`server/src/child/devices.ts:17`), but Quran Lock is enabled on exactly one of them. Turning it on for a second device moves the lock and tells the Parent.
- **Android spikes** that must pass before the build starts are in `docs/quran-lock-android-spikes.md`.
- **Strict mode is a later, optional Android tier.** Android has no public equivalent of iOS Screen Time for a phone already in use. A device-owner setup (`setPackagesSuspended`) would give OS-level enforcement, but it needs provisioning at first setup or a factory reset, so it is offered only for new phones. It is roadmap item B3b in `docs/PLAN.md`, and needs a Play-policy check before any build.
- **Android 14+ foreground service:** the lock monitor must be a `specialUse` foreground service, declared in Play Console. It must not be `dataSync`, which Android 15 limits to 6 hours in 24. The lock screen is an overlay window, not an activity. Details and sources are in `docs/quran-lock-android-spikes.md`.

## Note (2026-11-23, Task 6): service_stopped heartbeat gap

A deliberate, accepted deviation from the original brief: the guard service writes a heartbeat every 5 s. When a new instance finds the persisted `running` flag still set, it reports `service_stopped` only if more than 2 minutes have passed since the last heartbeat. That way a quick restart after the system or an OEM killed the process doesn't alarm the parent. A force-stop stays down until Jariya is reopened or the phone reboots, so it is normally reported. It is missed if Jariya is reopened within 2 minutes. A reboot or an app update is never reported. While a call is ringing or active (AudioManager mode RINGTONE, IN_CALL or IN_COMMUNICATION), the overlay is never shown.

## Addendum 2026-11-23 (build): timezone source and background cadence

- **Timezone source: `daily_portion_settings.timezone`.** The Consequences section above expected a new Learner timezone column. We did not add one. The lock, the Lock Start Time and the day the server decides on all use the timezone already stored in `daily_portion_settings`, so there is one source of truth. Known risk: the done route (`resolveToday` in `server/src/progress/routes.ts`) accepts a client-supplied date within 2 days of the server's date, and clients send the device-local date. If a phone's timezone differs from the stored one, a completion can be dated to the wrong day. Follow-up: clients should send the date in the Learner's stored timezone.
- **Background cadence.** Besides syncing when Jariya is open, the phone runs a periodic background task (`expo-background-task`, `minimumInterval: 15`, about 15 minutes at the minimum; Android may run it later). A Parent change (turning the lock off, a new Lock Start Time, an Override) can therefore take up to about 15 minutes to reach a phone whose child does not open Jariya.
- **`service_stopped` heartbeat gap:** only reported when the heartbeat gap is over 2 minutes. See the Task 6 note above; not repeated here.
