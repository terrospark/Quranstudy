# Quran Lock: Android spike checklist

Two questions decide whether ADR 0001 works on real phones. Run them on a **physical Android phone** (an emulator does not reproduce vendor battery limits). Android 14 or newer is ideal. An Android 11 phone is still useful: it shows how the vendor skin and battery settings behave, and many children's phones in Nigeria run Android 11 to 13. Mark each result with the Android version it was tested on, and treat anything Android 14+ specific as **unverified** until tested or checked against the official docs. Write the result next to each step: pass, fail, or what you saw. Use a throwaway test app; nothing here needs the Jariya codebase.

Phone model and Android version: ______  Vendor skin (Samsung One UI, Xiaomi, Tecno, etc.): ______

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
