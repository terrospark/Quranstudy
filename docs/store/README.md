# Jariya — App Store & Google Play Release Kit

This directory contains everything needed to submit **Jariya** (`org.alameenfoundation.jariya`) to the **Apple App Store** (ASC App ID `6843390559`) and **Google Play**.

Jariya is a *waqf* by **Alameen Foundation** (Nigeria): free forever, with no ads, no paywalls, no tracking SDKs, and no user data ever sold.

## Documents in this folder

| File | Purpose |
|---|---|
| [`app-store-listing.md`](./app-store-listing.md) | Apple App Store Connect metadata (Name, Subtitle, Promotional Text, Description, Keywords, What's New, Categories, Age Rating) |
| [`google-play-listing.md`](./google-play-listing.md) | Google Play Console store listing (Title, Short & Full Description, Release Notes, Categories, Families Policy) |
| [`app-review-guide.md`](./app-review-guide.md) | Reviewer instructions, Permission Justification Matrix, Apple Privacy Nutrition Labels, and Google Play Data Safety Form answers |
| [`terms-of-service.md`](./terms-of-service.md) | Terms of Service draft (aligned with Waqf status, Quran Foundation, AlQuranCloud, and mp3quran.net attribution terms) |
| [`support.md`](./support.md) | Public Support & FAQ page copy (ready to host at your Support URL) |
| [`screenshots/`](./screenshots/) | Production App Store & Google Play screenshots (iPhone 6.7", iPad 12.9", Android Phone, Google Play Feature Graphic) |

## Related repository documentation

- [`../USER_GUIDE.md`](../USER_GUIDE.md) — Complete Learner & Parent user guide
- [`../DISTRIBUTION.md`](../DISTRIBUTION.md) — How each part of Jariya is released (API, database, app builds, over-the-air updates, web), with checks and rollback
- [`../ARCHITECTURE.md`](../ARCHITECTURE.md) — System architecture, clients, server, Supabase & EAS build pipeline
- [`../API_REFERENCE.md`](../API_REFERENCE.md) — Jariya Server REST API reference
- [`../PRIVACY.md`](../PRIVACY.md) — Privacy Policy (kept in sync with the in-app copy)
- [`../CREDITS.md`](../CREDITS.md) — Quran content, audio, morphology, font, and open-source attributions

## Pre-submission checklist

- [ ] Replace `[support@alameenfoundation.org]` and `[https://alameenfoundation.org/...]` placeholders in `PRIVACY.md`, `terms-of-service.md`, `support.md`, and store listings with live URLs.
- [ ] Have legal counsel review `docs/PRIVACY.md` and `docs/store/terms-of-service.md` (especially Nigeria Data Protection Act 2023 parental consent wording).
- [ ] Confirm a reviewer demo Account exists in production and paste its credentials into App Store Connect → App Review Information and Google Play → App Access.
- [ ] Verify EAS production build (`eas build --platform all --profile production`) and submit (`eas submit --platform ios --profile production`).
- [ ] Upload screenshots from `docs/store/screenshots/` to App Store Connect and Google Play Console.
- [ ] Complete Apple Privacy Nutrition Labels and Google Play Data Safety Form using `app-review-guide.md`.
