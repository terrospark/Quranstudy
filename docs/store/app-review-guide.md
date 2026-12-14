# App Store & Google Play Review Guide — Jariya

Use this document when filling out **App Review Information**, **Privacy Nutrition Labels** (Apple), and the **Data Safety Form** (Google Play).

---

## 1. Reviewer Notes (paste into App Store Connect & Google Play)

> **About Jariya**
> Jariya is a free, nonprofit Quran-learning app (*waqf*) published by Alameen Foundation. There are no ads, no subscriptions, and no in-app purchases.
>
> **How to test**
> 1. **Guest Mode:** Tap "Continue without an account" on the welcome screen to browse the Mushaf reader, switch Reading Layouts (Word-by-Word, Mushaf, Freeroam), listen to recitations, and try the Fātiḥah Journey immediately without signing in.
> 2. **Signed-in Account:** Sign in with the demo Account credentials provided in the App Review Information fields (`[demo-reviewer@alameenfoundation.org]` / `[password]`) to test synced Daily Portion, Khatmah ring, Hifz memorization, Review queue, Bookmarks, and Family management.
> 3. **Child Profiles & Parental Consent:** Child Learners cannot sign up on their own. An adult Account holder (18+ attested) must first confirm parental consent by email before adding a child Learner, and pairs a Child Device via a one-time QR code gated by a 6-digit Parent PIN.
> 4. **On-Device Audio & Speech:** Recitation following and voice commands run strictly on the device. No audio is recorded, stored, or transmitted to any server.
> 5. **Account Deletion & Data Export:** Available directly inside the app under **Settings → Account** (Download my data, Withdraw parental consent, Delete account).

---

## 2. Permission Justification Matrix

| Permission | Platform | Exact Purpose String / Behaviour | Required or Optional? |
|---|---|---|---|
| **Location When In Use** (`NSLocationWhenInUseUsageDescription`, `ACCESS_COARSE_LOCATION` / `ACCESS_FINE_LOCATION`) | iOS & Android | *"Jariya uses your location to calculate local prayer times and the direction of the Qibla."* Coordinates are used locally on-device with the `adhan` library and are never sent to Jariya servers. | Optional (only requested if the Learner enables Prayer Times / Qibla) |
| **Microphone** (`NSMicrophoneUsageDescription`, `RECORD_AUDIO`) | iOS & Android | *"Jariya uses the microphone only while you speak a voice command or recite aloud. Recitation is followed by a model inside the app. Nothing is recorded or sent."* Uses bundled on-device `tajweed-v2` ONNX model. | Optional (only requested when tapping Recite Aloud or Voice Command) |
| **Speech Recognition** (`NSSpeechRecognitionUsageDescription`) | iOS | *"Jariya uses your phone's on-device speech recognition for voice commands. Nothing is sent."* Requests on-device recognition only. | Optional |
| **Camera** (`NSCameraUsageDescription`, `CAMERA`) | iOS & Android | *"Jariya uses the camera only to scan the code on your parent's phone."* Used exclusively during one-time QR Pairing of a Child Device. Audio recording is disabled (`recordAudioAndroid: false`). | Optional (only requested on Child Device pairing screen) |
| **Photo Library / Add Photos** (`NSPhotoLibraryUsageDescription`, `NSPhotoLibraryAddUsageDescription`, `READ_MEDIA_IMAGES`) | iOS & Android | *"Jariya only saves to your photo library when you choose to save an image from the app."* Used only when the Learner exports an Ayah Share Card image. | Optional |
| **Notifications** (`POST_NOTIFICATIONS`) | iOS & Android | Schedules local on-device Reminders for Daily Portion or Review (or prayer alerts). No remote push notification service or device push token is used. | Optional |
| **Background Audio** (`UIBackgroundModes: audio`) | iOS & Android | Continues Quran recitation playback with lock-screen controls when the screen locks or the user switches apps. | Active only while recitation is playing |
| **Usage Access & System Alert Window (Overlay)** (`PACKAGE_USAGE_STATS`, `SYSTEM_ALERT_WINDOW`) | Android only | Powers the optional, off-by-default **Quran Lock** on a paired Child Device so a Parent can pause distracting apps until the Daily Portion is read. Checks the foreground app locally on-device; app usage history is **never** recorded or sent to any server. | Optional, Android-only, off by default, Parent PIN gated |

### Export Compliance (iOS)
- `ITSAppUsesNonExemptEncryption`: **`false`** (set in `mobile/app.json`). Jariya uses only standard HTTPS/TLS provided by the OS.

---

## 3. Apple App Store Privacy Nutrition Labels

**Does your app collect data?** Yes (only when the user creates an Account; Guest mode collects nothing).  
**Is any data used for tracking?** **No.**  
**Are there any third-party advertising or analytics SDKs?** **No.**

| Data Category | Data Type | Collected? | Linked to Identity? | Used for Tracking? | Purpose |
|---|---|---|---|---|---|
| **Contact Info** | Email Address | Yes (Adult Account holders only) | Yes | No | App Functionality (Sign-in, Parental Consent email, optional Quran Lock tamper email) |
| **Identifiers** | User ID | Yes (Supabase Auth UUID & Learner ID) | Yes | No | App Functionality (Sync progress across devices) |
| **User Content** | Other User Content | Yes (Learner nickname, Bookmarks, Reading Position, Hifz/Practice progress, Daily Portion settings) | Yes | No | App Functionality |
| **Sensitive Info** | Sensitive Info | Yes *(Quran study activity can imply religious belief; treated as sensitive data per `docs/PRIVACY.md`)* | Yes | No | App Functionality |
| **Location** | Precise / Coarse Location | **No** *(processed strictly on-device for Prayer Times & Qibla; never leaves device)* | — | — | — |
| **Audio Data** | Voice / Audio | **No** *(processed strictly on-device in memory; never stored or transmitted)* | — | — | — |
| **Usage Data / Diagnostics** | Analytics, Crash Data, Advertising | **No** | — | — | — |

---

## 4. Google Play Data Safety Form Answers

1. **Does your app collect or share any of the required user data types?**
   - **Collects:** Yes (only for signed-in Accounts).
   - **Shares with third parties:** **No.** *(Quran content requests are proxied by Jariya's server without user identifiers; audio streams from AlQuranCloud / mp3quran.net CDNs receive standard IP/audio HTTP requests directly from the device, with no account or learner data attached.)*
2. **Is all of the user data collected by your app encrypted in transit?** **Yes** (HTTPS / TLS).
3. **Do you provide a way for users to request that their data is deleted?** **Yes** — both in-app (**Settings → Account → Delete account**) and via the Support URL / email.
4. **Data Types Collected:**
   - **Personal info → Email address:** Optional (required only if creating an Account), App functionality, Account management.
   - **Personal info → Name / Nickname:** Optional (Learner nickname; parents are asked not to enter a child's full name), App functionality.
   - **Personal info → User IDs:** Optional, App functionality, Account management.
   - **App activity / User-generated content:** Learning progress (Daily Portion, Khatmah, Hifz, Practice, Review, Bookmarks) — App functionality.
   - **Location, Audio, Photos, Contacts, Device IDs, Crash Logs, Analytics:** **Not collected.**
5. **Independent Security Review / Families Policy:**
   - Complies with Google Play Families Policy and Nigeria Data Protection Act (NDPA) 2023.
   - Verifiable parental consent by email before creating any child Learner.
   - No ads, no social chat, no external links in Child Device mode.
