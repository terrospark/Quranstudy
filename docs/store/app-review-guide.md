# Review guide: Jariya 1.0

Answers for App Review Information and privacy labels (Apple), and App access, App content and Data safety (Google).

## 1. Notes for the reviewer

Apple version. For Google Play, leave out steps 3 and 4.

```text
Jariya is a free Quran-learning app, published by Aminu Mahmud on behalf of Alameen Foundation. It has no ads and no purchases.

1. Without an account: on the sign-in screen choose "Not now, keep reading as a guest". You can read, listen, and try the first lessons.
2. With an account: use the demo account in the sign-in fields. It opens Today, Memorize, Review and Settings.
3. Quran Lock (Screen Time / Family Controls): it is optional and off by default. Open Settings, Quran Lock. Allow Screen Time, choose one or two apps, and set the start time to a time that has already passed today. The chosen apps show our shield until the day's reading is done. Turn it off on the same screen. The apps you choose stay on the phone; we cannot read which they are.
4. Family: open Settings, Family. A parent confirms consent from an email before adding a child. A child's phone joins with a code from the parent's phone.
5. Reciting aloud and voice commands are processed on the phone. No audio is recorded or sent.
6. Delete the account: Settings, Your account, Delete my account.
```

## 2. Permissions

| Permission | Platform | Why | When asked |
|---|---|---|---|
| Location while using the app | Both | Prayer times and the Qibla, worked out on the phone. Mosques nearby sends a rough area (about 1 km) to our server without the account. | When the Learner turns one of these on |
| Microphone | Both | Reciting aloud and voice commands, on the phone only | When the Learner starts either |
| Speech recognition | iPhone | Voice commands, on the phone only | First voice command |
| Camera | Both | Scanning the code that joins a child's phone. No picture is taken. | When scanning |
| Add to photo library | Both | Saving an ayah as a picture. Jariya never reads photos. | When saving |
| Notifications | Both | Reminders scheduled on the phone. No push service. | When a reminder is turned on |
| Screen Time (Family Controls) | iPhone | Quran Lock: pausing the apps a Learner or parent chose until the day's reading is done | When Quran Lock is set up |
| Background audio (`UIBackgroundModes: audio`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`) | Both | Recitation goes on with the screen locked | Only while playing |

Not in Android 1.0: usage access, drawing over other apps, reading photos, activity recognition.

iPhone texts for Face ID, motion and "always" location exist because libraries inside the app mention them. Jariya does not ask for any of the three.

**Google foreground service form:** media playback. "Quran recitation keeps playing when the screen is off or the Learner opens another app. The Learner starts it and can stop it from the notification." Google also asks for a short video of this.

**Export compliance:** `ITSAppUsesNonExemptEncryption` is `false`. Only standard HTTPS is used.

## 3. Apple privacy labels

Tracking: **no**. Advertising or analytics tools: **none**.

| Data | Collected | Linked to the person | Purpose |
|---|---|---|---|
| Email address | Yes, account holders | Yes | App functionality |
| User ID | Yes, account holders | Yes | App functionality |
| Other user content (nickname, progress, settings, Quran Lock status) | Yes, account holders | Yes | App functionality |
| Sensitive info (using a Quran app can show religious belief) | Yes, account holders | Yes | App functionality |
| Coarse location (mosques nearby only) | Yes, guests too | No | App functionality |
| Precise location, audio, photos, contacts, usage data, diagnostics | No | | |

## 4. Google data safety

- **Collects data:** yes. **Shares data:** no. Our database, hosting and map search providers work for us.
- **Encrypted in transit:** yes.
- **Deletion:** in the app, and at https://jariya.alameenfoundation.org/delete-account/
- **Email address, user IDs:** collected, optional, for app functionality and account management.
- **Name:** collected, optional (a nickname), for app functionality.
- **Other user-generated content and app activity (learning progress):** collected, optional, for app functionality.
- **Religious beliefs:** collected, optional, for app functionality. Using a Quran app can show belief.
- **Precise location:** collected, optional, for app functionality (mosques nearby). The app sends the place rounded to about 1 km, and Google calls anything under 3 square kilometres precise. (Apple's line is different: there it stays coarse.)
- **Audio, photos, contacts, device IDs, crash logs, analytics:** not collected.

## 5. Demo account

Make one adult account in production with a few days of reading and one memorized surah. Bookmarks are kept only on the phone, so the reviewer will not see any. Keep its password in the store consoles only, never in this repository.
