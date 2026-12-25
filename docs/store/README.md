# Store kit: Jariya 1.0

Everything needed to submit `org.alameenfoundation.jariya` to the App Store (app ID `6843390559`) and Google Play.

| File | What it is |
|---|---|
| [`app-store-listing.md`](./app-store-listing.md) | App Store text, keywords and links |
| [`google-play-listing.md`](./google-play-listing.md) | Google Play text, links and audience |
| [`app-review-guide.md`](./app-review-guide.md) | Reviewer notes, permissions, privacy labels, data safety |
| [`../PRIVACY.md`](../PRIVACY.md) | Privacy policy, also shown in the app |
| [`terms-of-service.md`](./terms-of-service.md) | Terms |
| [`support.md`](./support.md) | Support page |
| [`delete-account.md`](./delete-account.md) | Account deletion page, which Google requires |
| [`screenshots/`](./screenshots/) | Store pictures |

After editing the policy, terms, support or deletion text, run these in `mobile/`:

```bash
node scripts/gen-content.mjs       # the copy inside the app
node scripts/gen-legal-pages.mjs   # the public web pages
```

The public pages are part of the web app's folder, so they go live when the web app is uploaded (`docs/DISTRIBUTION.md` §7).

## What differs between the two

| | iPhone | Android |
|---|---|---|
| Build profile | `testflight-childlock` (Codemagic: `ios-childlock-testflight`) | `production` |
| Family area | Yes | No |
| Quran Lock | Yes | No, and its permissions are left out |

## Before submitting

- [ ] Public pages open and show their text: /privacy/, /terms/, /support/, /delete-account/
- [ ] contact@alameenfoundation.org is a mailbox someone reads
- [ ] `PRIVACY_POLICY_VERSION` on the server is `2026-12-release-2`
- [ ] Demo account made in production and typed into both consoles
- [ ] The policy and terms read by someone who knows Nigerian data protection law
- [ ] The iPhone and Android builds tried on real phones
- [ ] Screenshots checked against those builds (the ones here are the current design, taken from the web build on 25 December, not from a phone)
- [ ] Privacy labels and data safety filled in from `app-review-guide.md`
- [ ] Google Play only: if the developer account is personal and was opened after 13 November 2023, a closed test with 12 testers for 14 days in a row comes first
