# Quran Lock: Android spike checklist

Two questions decide whether ADR 0001 works on real phones. Run them on a **physical Android phone** (an emulator does not reproduce vendor battery limits). Android 14 or newer is ideal. An Android 11 phone is still useful: it shows how the vendor skin and battery settings behave, and many children's phones in Nigeria run Android 11 to 13. Mark each result with the Android version it was tested on, and treat anything Android 14+ specific as **unverified** until tested or checked against the official docs. Write the result next to each step: pass, fail, or what you saw. Use a throwaway test app; nothing here needs the Jariya codebase.

Phone model and Android version: ______  Vendor skin (Samsung One UI, Xiaomi, Tecno, etc.): ______

## What Google's docs already tell us (read 2026-11-23, no phone needed)

Sources: https://developer.android.com/about/versions/14/changes/fgs-types-required and https://developer.android.com/about/versions/15/behavior-changes-15

- **Android 14+, apps targeting API 34+:** every foreground service must declare a type, or `startForeground()` throws `MissingForegroundServiceTypeException`. None of the named types fits an app-lock monitor except **`specialUse`**. It needs the normal permissions `FOREGROUND_SERVICE` and `FOREGROUND_SERVICE_SPECIAL_USE`, a `<property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE">` explaining the use, and a declaration in Play Console (Policy > App content). Google reviews that explanation, so the review outcome is **unverified**.
- **`systemExempted` is not available to us.** It is reserved for device owner, profile owner, device admin and similar. Only the strict-mode tier (B3b) could use it.
- **No timeout for `specialUse`.** The 6-hour-per-24-hours limit in Android 15 applies to `dataSync` and `mediaProcessing`. `shortService` stops after about 3 minutes, so it is unsuitable. Do not use `dataSync` for the lock.
- **Android 15 and `BOOT_COMPLETED`:** a boot receiver may not start `dataSync`, `camera`, `mediaPlayback`, `phoneCall`, `mediaProjection` or `microphone` services. `specialUse` is not on that list, so the lock service can restart after a reboot.
- **Android 15 and the overlay permission:** `SYSTEM_ALERT_WINDOW` no longer lets an app start a foreground service from the background unless it also has a **visible** `TYPE_APPLICATION_OVERLAY` window first. If the service is killed and needs restarting from the background, restart it from a visible overlay, from a boot receiver, or from a user tap on the app. This needs a test on Android 15.
- **Background activity launches** have been restricted since Android 10. The lock screen must therefore be an overlay window, not an activity the service launches. Tapping "Start today's daily goal" on the overlay to open Jariya is a user action, but test it.
- **Not checked:** Android 16 behavior changes, and vendor-specific killing of background services on Tecno, Infinix, Xiaomi and Samsung. The phone test covers the second.
- On an Android 11 phone none of the Android 14 and 15 rules apply, even to an app built for API 35, because they depend on the OS version the app runs on.

## Spike A: can Usage Access plus an overlay block apps in the background on Android 14+?

Test app: a small Expo or native app that polls `UsageStatsManager` every 1 second from a foreground service, and shows a full-screen overlay (`SYSTEM_ALERT_WINDOW`) when the foreground app is not on the allowlist (allow: itself, Phone, Settings).

1. Grant Usage Access and "Display over other apps". Start the service, then press Home. Open Chrome. **Does the overlay appear? How many seconds after Chrome opened?** ______
2. Leave the phone locked for 30 minutes, unlock, open WhatsApp. **Overlay still appears?** ______
3. Swipe the test app away from Recents. **Does the service keep running?** ______
4. Force-stop the test app from Settings. **Does it come back after a reboot?** ______
5. Turn on battery saver and "Restricted" battery use for the test app. **What breaks?** ______
6. On Samsung, Xiaomi or Tecno: check "auto-start" or "protected apps" options. **Is a user step needed to keep the service alive?** ______
7. Revoke Usage Access while the service runs. **Can the app detect that within 5 seconds?** ______ (needed for tamper reporting)
8. Does Android show a persistent notification for the foreground service? Is it acceptable? ______

**Pass if** steps 1 to 3 pass and steps 5 to 7 are either fine or have a documented workaround.

## Spike B: does the AccessibilityService fallback survive Advanced Protection on Android 17?

Only needed if Spike A fails. Needs a phone on Android 17 with Advanced Protection turned on (Settings > Security). It can't be run on Android 11, so it stays a docs-research item until someone has such a phone.

1. Install a test app that declares an AccessibilityService (not flagged `isAccessibilityTool`). **Can you enable it with Advanced Protection on?** ______
2. If blocked, what message does Android show? ______
3. Does the service stay enabled after a reboot? ______

**Pass if** the service can be enabled and survives a reboot. If it fails, the Android fallback is unavailable for Advanced Protection users, and the Parent should see a plain message.

## What to send back

Paste the filled-in checklist. I will update ADR 0001 with the result and either confirm the design or propose a change.

## Quran Lock module — manual acceptance (not yet run)

Run on the Android 11 phone with a dev client build (`npx expo prebuild -p android`, then
`npx expo run:android`). None of these has been run yet; tick each one only after seeing it
on the device.

- [ ] The permissions screen opens both settings pages (Usage Access and Display over other apps).
- [ ] During the lock window, opening a blocked app shows the overlay within about 2 seconds.
- [ ] Phone (dialer) and Settings are not blocked.
- [ ] Receive a call and place a call during the lock window; the in-call screen is never covered; hang up works.
- [ ] The "Start today's daily goal" button opens Jariya and the overlay goes away.
- [ ] Revoking Usage Access creates a `usage_access_revoked` tamper after reopening Jariya.
- [ ] Rebooting the phone restarts the service (the "Quran Lock is on" notification returns).
- [ ] Swiping Jariya away from Recents keeps the service running.
