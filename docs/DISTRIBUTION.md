# Distributing Jariya

How every part of Jariya reaches Learners and testers: the API, the database, the iPhone/iPad
app, the web app, and the pieces that are not released yet (Android, the public App Store
listing). It also says what to check after each release and how to undo one.

- **Who this is for:** whoever ships a change, and whoever has to pick the work up later.
- **Last checked against the live systems:** 2026-12-20 (see [Where things stand](#12-where-things-stand-2026-12-20)).
- **Related:** [`ARCHITECTURE.md`](./ARCHITECTURE.md) (how the system is built),
  [`store/`](./store/README.md) (store listing text, reviewer notes, screenshots),
  [`PRIVACY.md`](./PRIVACY.md), [`CREDITS.md`](./CREDITS.md).

---

## 1. What is distributed, and where

| Piece | Source in the repo | Where it runs / is delivered | How a change gets there | Status |
|---|---|---|---|---|
| **Jariya API** | `server/` | Hostinger Node.js hosting, `https://jariya-api.alameenfoundation.org` | Merging to `main` deploys it automatically | Live |
| **Database** | `supabase/migrations/` | Supabase project `xiyyzmnbejnxqpilsufq` (Postgres, Auth, the `adhkar-audio` storage bucket) | `supabase db push --remote`, by hand | Live |
| **iPhone / iPad app** | `mobile/` | TestFlight (App Store Connect app `6843390559`, bundle `org.alameenfoundation.jariya`) | A new build for native changes; an over-the-air update for JavaScript-only changes | Testers only; not on the public App Store |
| **Web app** | `mobile/` (same code, `expo export -p web`) | Hostinger static hosting, `https://jariya.alameenfoundation.org` | Build `mobile/dist/` and upload it, by hand | Live |
| **Android app** | `mobile/` | Google Play (package `org.alameenfoundation.jariya`) | Not set up | Not released |
| **Flutter app** | `app/` | — | — | Not distributed (ADR 0005: the Expo client ships) |
| **Public pages** | not in this repo | `https://alameenfoundation.org/jariya/…` (privacy, terms, support, waitlist) | Edited on the foundation's website | Privacy page is live |

```mermaid
flowchart LR
    DEV["Branch + PR"] --> MAIN["main"]
    MAIN -- "auto-deploy (Hostinger watches main)" --> API["Jariya API\njariya-api.alameenfoundation.org"]
    MAIN -- "supabase db push --remote (by hand)" --> DB["Supabase\nPostgres + Auth + storage"]
    MAIN -- "native change: build + submit" --> TF["TestFlight"]
    MAIN -- "JS-only change: eas update" --> OTA["EAS Update\nchannel production"]
    MAIN -- "build-web.sh + upload (by hand)" --> WEB["Web app\njariya.alameenfoundation.org"]
    TF --> PHONE["Learner's iPhone / iPad"]
    OTA --> PHONE
    PHONE --> API
    WEB --> API
    API --> DB
    API --> QF["Quran Foundation"]
```

Nothing a Learner sees as Quran is shipped inside any of these packages. Quran text, translations
and word-by-word data are fetched from Quran Foundation through the API at run time and cached
for at most 7 days (ADR 0004). A release must never change that; see
[section 10](#10-rules-every-release-must-keep).

---

## 2. Accounts and identifiers

No secret is written in this file or anywhere in the repo. This table says only where each one
lives.

| Thing | Value | Who holds the access |
|---|---|---|
| GitHub repository | `terrospark/Quranstudy` (private) | Founder |
| Apple bundle id / Android package | `org.alameenfoundation.jariya` (`mobile/app.json`) | — |
| App Store Connect app id | `6843390559` (`mobile/eas.json` → `submit.production.ios.ascAppId`) | Founder's Apple Developer account |
| Expo account / project | owner `tsparks-team`, slug `jariya`, project id `c5c8d1f5-d438-4e01-a504-a86d886a7d4a` | Founder's Expo account |
| EAS Update URL | `https://u.expo.dev/c5c8d1f5-d438-4e01-a504-a86d886a7d4a` | — |
| API host | `jariya-api.alameenfoundation.org`, Hostinger Node.js site | Founder's Hostinger account |
| Web app host | `jariya.alameenfoundation.org`, Hostinger static site | Founder's Hostinger account |
| Supabase project (production) | ref `xiyyzmnbejnxqpilsufq` | Founder's Supabase account |

Where the secrets live:

| Secret | Lives in |
|---|---|
| API secrets (Quran Foundation client id/secret, `DATABASE_URL`, Supabase service-role key, SMTP, Apple Sign-in key, `CORS_ORIGINS`, `TRUST_PROXY`…) | Hostinger hPanel → the Node.js site's environment variables. A local `server/.env` (git-ignored) is for development and **does not match production**. |
| App public values (`EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`) | EAS environments `production` and `preview` (`npx eas-cli env:list --environment production`). Not in `eas.json`, not in `mobile/.env`. |
| iOS distribution certificate, provisioning profiles, App Store Connect API key | Stored by EAS (`npx eas-cli credentials -p ios`) |
| `EXPO_TOKEN` for CI builds | GitHub repository secret |

The clients carry public values only. CI runs gitleaks on every push (`.github/workflows/secrets.yml`).

---

## 3. Pick the track by what changed

| What changed | Track | Reaches Learners |
|---|---|---|
| `supabase/migrations/**` | [Database](#4-database-supabase) | At once |
| `server/**` | [API](#5-api-hostinger) | At once, for every installed app version |
| `mobile/**` JavaScript/TypeScript, images, copy only | [Over-the-air update](#62-over-the-air-update-javascript-only) | On the next app launch, for builds with the same native fingerprint |
| Anything native: a new or updated native package, `mobile/app.json` (plugins, `infoPlist`, permissions), `mobile/modules/**`, `mobile/plugins/**`, the `scripts` block of `mobile/package.json`, an Expo SDK upgrade | [New build](#63-a-new-build-testflight) | After Apple processes it and the tester installs it from TestFlight |
| The browser app | [Web](#7-web-app) | At once (the page is always revalidated) |

Rules that apply to every release:

1. **Ship from merged `main`**, never from a feature branch (the one exception is the API hotfix
   in section 5). Work reaches `main` through a pull request; the founder merges.
2. **Order when one change needs several tracks:** database → API → app.
3. **Stay backward compatible.** Installed builds keep calling the API until testers update, so
   an API or database change must still work for the build that is on TestFlight now. If it
   cannot, say so before shipping.
4. **If anything native changed, an over-the-air update is the wrong track.** It would be
   published to a runtime version no installed build has, and reach nobody, with no error.
5. **Confirm before the outward-facing step.** A store build, an over-the-air update, an API
   deploy and a production migration all get an explicit go-ahead first.

### Before any track

```bash
# Server
cd server && npm run lint && npm run typecheck && npm test

# Mobile (the full jest suite is not green on main; run the suites for what you changed)
cd mobile && npm run typecheck && npm run lint && npx jest path/to/changed.test.ts --forceExit

# Shared strings (fails if generated catalogs are stale)
cd shared && npm run check && npm test

# Database
./supabase/run-tests.sh postgresql://postgres:postgres@127.0.0.1:54322/postgres
```

CI runs the same checks per area: `ci-server.yml` (`server/**`, `supabase/**`), `ci-db.yml`
(`supabase/**`), `ci-strings.yml` (`shared/**`, `mobile/**`), `ci-app.yml` (Flutter, `app/**`) and
`secrets.yml` (gitleaks, every push). **CI is not a gate at the moment:** see
[Where things stand](#12-where-things-stand-2026-12-20).

---

## 4. Database (Supabase)

Production is Supabase project `xiyyzmnbejnxqpilsufq`. The repo's `supabase/` folder is linked to
it. Run from the repo root.

```bash
supabase db push --remote --dry-run     # lists only the migrations that are new
supabase db push --remote --yes
supabase migration list --remote        # local and remote columns must match
```

- `--remote` is required. Without it `db push` targets the local database.
- Read the new SQL and get a yes before pushing; there is **no automatic rollback**. A mistake is
  fixed with a new forward migration.
- Apply migrations only this way. Other tools (the Supabase dashboard's SQL editor, the Supabase
  MCP `apply_migration` tool) record a different version, and the history drifts from
  `supabase/migrations/`.
- To look at production without changing it: `supabase db query --remote --read-only`.
- Row-level security decides access, so every new table needs its policies and a test in
  `supabase/tests/database/`.

Two things outside the migrations also live in this Supabase project:

- **Auth** (email, Sign in with Apple). The confirmation email template is
  `supabase/templates/confirmation.html`.
- **The `adhkar-audio` storage bucket**: one `<id>.mp3` per dhikr, the foundation's own copy
  (ADR 0024). The API serves the list at `GET /v1/adhkar/audio`. Uploading or replacing a
  recording is done in the Supabase dashboard; no release is needed.

The Quranic Arabic Corpus data (word roots and morphology) is loaded into the database once with
`server/scripts/import-roots.ts` from a file kept outside the repo. Root features stay hidden
until it is loaded.

---

## 5. API (Hostinger)

### How a deploy happens

Hostinger watches the GitHub repository. **Merging to `main` builds and deploys the API by
itself.** The old version keeps serving until the new one is published.

Build settings on the Hostinger site (these are what a first-time setup or a reconnect must use):

| Setting | Value |
|---|---|
| Source | GitHub `terrospark/Quranstudy`, branch `main` |
| Root directory | `server` |
| Node.js | 22 |
| App type | Fastify |
| Package manager | npm |
| Build script | `build` (`tsc -p tsconfig.build.json`) |
| Entry file | `hostinger.cjs` |

Two files exist only because of this host; do not remove them:

- `server/hostinger.cjs` — Hostinger's launcher loads the entry with `require()`, which cannot
  load an ES module that uses top-level await. This CommonJS file does `import('./dist/index.js')`.
- `server/.npmrc` with `include=dev` — with `NODE_ENV=production`, npm would skip
  devDependencies and the build would fail with `tsc: command not found`.

### Check every deploy

```bash
curl -s https://jariya-api.alameenfoundation.org/health                                              # {"status":"ok"}
curl -s -o /dev/null -w '%{http_code}\n' https://jariya-api.alameenfoundation.org/v1/content/chapters/1   # 200
curl -s -o /dev/null -w '%{http_code}\n' https://jariya-api.alameenfoundation.org/v1/learners             # 401
```

`GET /` answering 404 "Route GET:/ not found" is normal. A failed build shows its log in hPanel
(Deployments); fix, merge, and it deploys again. On a 503 read the runtime logs a few lines at a
time; they are very long.

### Environment variables

Set in hPanel on the Node.js site. The full list of names and their meaning is in
`server/.env.example`; production also sets `NODE_ENV=production`,
`PUBLIC_BASE_URL=https://jariya-api.alameenfoundation.org`, `TRUST_PROXY=loopback` and
`CORS_ORIGINS` (the web app's origin).

- Replacing variables through Hostinger's API is a **full replace**: every key must be sent, not
  only the changed one. Production holds keys that a local `server/.env` does not
  (`CORS_ORIGINS`, the `APPLE_*` keys), so never rebuild the set from the local file. Change one
  key in hPanel instead.
- `CONTENT_CACHE_TTL_SECONDS` is capped in code at 604800 (7 days); the server refuses to start
  above that.
- A missing optional secret turns its routes off instead of crashing: no Quran Foundation
  credentials or no database make those routes unavailable; no `GEMINI_API_KEY` keeps the tutor
  routes at 503.

### Hotfix from a branch

When a fix cannot wait for a merge:

```bash
git archive --format=zip -o /path/outside/the/repo/app.zip HEAD:server
```

Deploy that archive to the site with the same build settings. The next auto-deploy from `main`
overwrites it, so the fix must still be merged.

### Another host

`server/Dockerfile` builds a portable image (`node:22-alpine`, port 3000, `node dist/index.js`)
for any container host. It is not used in production today.

### Undo

Revert the commit on `main` (a pull request, merged); the revert auto-deploys.

---

## 6. iPhone and iPad app

### 6.1 How the app is configured

| File | What it decides |
|---|---|
| `mobile/app.json` | Name, version `1.0.0`, bundle id, permission texts, plugins, `runtimeVersion: { policy: "fingerprint" }`, the EAS Update URL |
| `mobile/eas.json` | Build profiles and the App Store Connect app id |
| EAS environments | The public values baked into the bundle (API URL, Supabase URL and anon key) |

Build profiles in `mobile/eas.json`:

| Profile | Purpose | Channel | Environment |
|---|---|---|---|
| `development` | Development client, installed from a link on registered devices (`distribution: internal`) | `development` | — |
| `preview` | Internal test build | `preview` | `preview` |
| `production` | The build that goes to TestFlight; build number auto-increments | `production` | `production` |

**Version and build number.** The marketing version (`1.0.0`) is in `app.json`. The build number
is kept by EAS, not in the repo (`"appVersionSource": "remote"`, `"autoIncrement": true`).
Read it with `npx eas-cli build:version:get -p ios`; set it with
`npx eas-cli build:version:set -p ios` (interactive). A build made outside EAS's cloud does not
bump it, so check it is higher than everything already in App Store Connect before a build.

**The native fingerprint.** `runtimeVersion` is a hash of everything native: packages with native
code, `app.json`, the native modules and plugins, and the `scripts` block of
`mobile/package.json`. An over-the-air update only reaches builds with the same hash. That is
why `mobile/scripts/build-web.sh` is a shell script and not an npm script: a new entry in
`scripts` would change the hash and cut installed apps off from updates.

To check whether a change is native:

```bash
cd mobile
npx expo-updates fingerprint:generate --platform ios          # "hash" of the code now
npx eas-cli build:list --platform ios --limit 1 --json        # "runtimeVersion" of the newest build
```

Same value: an over-the-air update will reach that build. Different: a new build is needed.

`eas` is not installed globally. Every command is `npx eas-cli …`.

### 6.2 Over-the-air update (JavaScript only)

```bash
cd mobile
npm run ota:production -- -m "short message"
```

This runs `eas update --channel production --environment production`. Installed builds on the
`production` channel with the same fingerprint download it in the background and show it on the
next launch.

- Publish from a clean checkout of `main`. A dirty checkout ships whatever is on disk.
- A local `mobile/.env` holds LAN addresses for development. `--environment production` supplies
  the production values for the variables the EAS environment has; keep that flag. A variable
  that exists only in the local `.env` can still be baked into the update, so every
  `EXPO_PUBLIC_*` the app reads should be in the EAS environment (see item 3 in section 12).
- Check what went out: `npx eas-cli update:list --branch production --limit 5`.
- Builds on another channel do not get it (see the `selflock` channel in section 9).

**Undo:** `npx eas-cli update:rollback` (interactive), or publish the last good commit again
with the same command. Then fix forward.

### 6.3 A new build (TestFlight)

There are three ways to produce the build. All of them sign with the credentials EAS stores and
end in the same place, App Store Connect.

**A. EAS cloud build** (the default when the Expo plan has builds left)

```bash
cd mobile
npx eas-cli build -p ios --profile production --auto-submit --non-interactive
npx eas-cli build:list --platform ios --limit 1        # status and build number; takes 15–25 min
```

Afterwards run `git checkout mobile/app.json` from the repo root if EAS rewrote it.

**B. GitHub Actions on GitHub's Macs** (`.github/workflows/ios-build.yml`; uses no Expo build
quota)

```bash
gh workflow run ios-build.yml --ref main -f profile=production      # → TestFlight
gh workflow run ios-build.yml --ref main -f profile=development     # → install link in the run summary
# or push a tag:  ios-build/prod-<anything>   /   ios-build/dev-<anything>
```

It runs `eas build --local` on a `macos-26` runner, then `eas submit` for production or
`eas upload` for development. It needs the `EXPO_TOKEN` repository secret, and keeps the `.ipa`
as a run artifact for 7 days.

**C. Graft** (JavaScript-only changes, from Linux, no Mac). A separate local tool kept outside
this repo. It takes a stored release `.ipa` (a "shell"), checks the fingerprint still matches,
swaps in a freshly compiled JavaScript bundle, bumps the build number, re-signs with the real
distribution certificate and repacks. The result is uploaded with
`npx eas-cli submit -p ios --profile production --path <file>.ipa`. Its limits:

- It cannot add native code. If the fingerprint matches no stored shell, a real build (A or B)
  is needed.
- It does not bump EAS's remote build number; set it afterwards.
- A graft keeps the shell's iOS SDK. Apple requires the iOS 27 SDK (Xcode 27) for uploads from
  April 2027 (ITMS-90725), so a new shell must be built with Xcode 27 before then.

### 6.4 Signing

- EAS holds one iOS distribution certificate, the provisioning profiles and an App Store Connect
  API key. Non-interactive builds use them without prompts.
- If a build fails with `Distribution Certificate is not validated for non-interactive builds`,
  the founder runs `npx eas-cli build -p ios --profile production` once in their own terminal.
- When remaking a provisioning profile with `eas credentials`, **reuse the existing distribution
  certificate**. Letting it generate a new one leaves several certificates with the same name,
  and Xcode then rejects the other targets' profiles ("doesn't include signing certificate").
  This matters most for builds with app extensions (Quran Lock on iPhone has three).
- Export compliance is answered in `app.json` (`ITSAppUsesNonExemptEncryption: false`); the app
  uses only the system's HTTPS.

### 6.5 From upload to a tester's phone

1. Apple processes the upload (minutes to an hour). An email such as ITMS-90683 means a
   permission text is missing from `app.json` → `ios.infoPlist`; add it and rebuild.
2. **Internal testers** (TestFlight groups `Team (Expo)` and `Test jariya`) get a processed
   build automatically.
3. **External testers** (group `Jariya testers`) get it only after the founder adds the build to
   the group in App Store Connect and Apple's beta review passes.
4. Testers install or update from the TestFlight app.

**Undo:** a build cannot be recalled from a phone. In App Store Connect the founder can expire a
build so it can no longer be installed; testers then stay on, or go back to, the previous one.
The real fix is a new build.

### 6.6 Public App Store release

Not done yet. The app is on TestFlight only. What a first submission needs, with the prepared
material in [`store/`](./store/README.md):

- [ ] Listing text: [`store/app-store-listing.md`](./store/app-store-listing.md)
- [ ] Screenshots: `store/screenshots/iphone-6.7/`, `store/screenshots/ipad-12.9/`
- [ ] Reviewer notes, permission reasons and the privacy "nutrition label" answers:
      [`store/app-review-guide.md`](./store/app-review-guide.md)
- [ ] A reviewer demo Account in production, its sign-in pasted into App Review Information
- [ ] Live Privacy Policy, Terms and Support URLs, with the bracketed placeholders in
      `PRIVACY.md`, `store/terms-of-service.md`, `store/support.md` and the listings replaced
- [ ] Legal review of the privacy policy and terms (parental consent wording, Nigeria Data
      Protection Act 2023)
- [ ] `EXPO_PUBLIC_WEB_URL` set in the EAS `production` environment (see section 12)
- [ ] Account deletion works end to end, including revoking Sign in with Apple (needs the
      `APPLE_*` keys on the API)

---

## 7. Web app

The browser app is the same `mobile/` code, exported as a static single-page app and served from
`https://jariya.alameenfoundation.org` (Hostinger, LiteSpeed).

```bash
cd mobile
export EXPO_PUBLIC_SUPABASE_URL=…            # production values
export EXPO_PUBLIC_SUPABASE_ANON_KEY=…
sh scripts/build-web.sh
```

The script:

1. sets the API and web origins itself (`https://jariya-api.alameenfoundation.org`,
   `https://jariya.alameenfoundation.org`; override with `JARIYA_WEB_API` / `JARIYA_WEB_ORIGIN`),
   so a LAN address in a local `.env` never reaches the public bundle;
2. runs `npx expo export -p web --clear` into `mobile/dist/`;
3. runs `scripts/check-web-dist.mjs`, which fails the build if `dist/` contains a LAN address or
   the name of a server-only secret.

Then upload **everything in `mobile/dist/`, including the hidden `.htaccess`**, to the site's web
root. This step is by hand; no workflow does it.

`.htaccess` comes from `mobile/public/.htaccess` and carries the HTTPS redirect, the
single-page-app rewrite, the caching rules and the Content-Security-Policy. Keep the policy in
step with `mobile/scripts/serve-web-csp.py`, which serves `dist/` locally with the same policy
for testing.

For the browser to reach the API, the web origin must be listed in the API's `CORS_ORIGINS`
(exact origin, no path, no trailing slash). Native apps send no `Origin` and are unaffected.

**Check:** open the site, sign in, open a surah. `index.html` and `boot.js` are always
revalidated, so a new release shows on the next page load.
**Undo:** upload the previous `dist/` again. Keep a copy of the last good one before replacing it.

---

## 8. Android

Not released, and no release path is set up.

- `mobile/eas.json` has no Android submit profile and there is no Google Play service-account
  key. `npx eas-cli build -p android --profile production` would produce an app bundle, but this
  has not been done for a release.
- The Android Quran Lock module has not been compiled or tested on a device, and its permissions
  need their own Google Play declarations (see [section 9](#9-quran-lock)).
- The prepared material is ready: [`store/google-play-listing.md`](./store/google-play-listing.md),
  the Data Safety answers in [`store/app-review-guide.md`](./store/app-review-guide.md), and
  `store/screenshots/android-phone/` plus the feature graphic.

To open this track: a Google Play Console developer account for the foundation, an upload key
(EAS can create and hold it), a `submit.production.android` block in `eas.json`, a device round
on real Android phones, and the Families Policy and permission declarations in Play Console.
The roadmap puts Android after the iPhone work.

---

## 9. Quran Lock

Quran Lock is two separate pieces of native code with different owners, different permissions and
different release needs. A third is designed but not built.

| | iPhone self-lock | Android Child Device lock | iPhone child lock |
|---|---|---|---|
| What it is | A Learner locks chosen apps on their own iPhone until the Daily Portion is read | A Parent locks a paired Child Device until the Daily Portion is read | A Parent controls the lock on a child's iPhone |
| Decision record | ADR 0026 (on the branch) | ADR 0001 | Design spec only |
| Code | Branch `feat/quran-lock-ios`, **not on `main`** | On `main` (`mobile/modules/quran-lock/android`, `server/src/quranLock/`) | Branch `feat/quran-lock-ios-child`, no code |
| Who decides the lock is open | The phone; nothing is stored on the server | The server; fail-open after 24 h without a check-in | — |
| Released | TestFlight build 15, internal testers only | Never built | — |
| Order of work | First | Parked until the iPhone work is done | After the self-lock passes on a device |

### The switch

Both locks are hidden unless the bundle was made with `EXPO_PUBLIC_QURAN_LOCK=1`
(`mobile/src/config.ts`). It is read when the JavaScript is bundled, so it is fixed per build or
per over-the-air update, not changed on the server.

- The EAS `production` and `preview` environments do not set it. **Every build and update from
  `main` therefore ships with Quran Lock switched off.**
- One switch covers both locks. Turning it on for a production build would show the Android
  parent screens as well as the iPhone self-lock.
- The switch hides the screens only. The native parts are in the binary whenever the code is
  merged: on Android the plugin `mobile/plugins/withQuranLock.js` always adds its permissions and
  service to the manifest.

### iPhone self-lock

It uses Apple's Screen Time API (FamilyControls, ManagedSettings, DeviceActivity). That brings
release requirements no other part of the app has.

**From Apple**

- The **Family Controls (Distribution)** entitlement, which Apple grants on request. Granted to
  the foundation's account on 2026-12-19.
- Four App IDs, each with Family Controls and the App Group
  `group.org.alameenfoundation.jariya` enabled:
  `org.alameenfoundation.jariya`, `….QuranLockMonitor`, `….QuranLockShield`,
  `….QuranLockShieldAction` (the app and its three extensions, in `mobile/targets/`).
- A provisioning profile for each of the four, per kind of build (ad hoc for a device build, App
  Store for TestFlight), **all on the same distribution certificate** (section 6.4). A profile
  made before Family Controls was enabled on its App ID lacks the entitlement and must be remade.

**Build profiles** (in `mobile/eas.json` on the branch)

| Profile | Extends | Result | Channel |
|---|---|---|---|
| `selflock` | `preview` | Ad hoc build, installs only on registered devices, from a link | `selflock` |
| `testflight-selflock` | `production` | App Store-signed build sent to TestFlight | `selflock` |

Both set `EXPO_PUBLIC_QURAN_LOCK=1`.

**Build route.** `codemagic.yaml` on the branch runs `eas build --local` on Codemagic's Macs:
workflow `ios-selflock` (device build, then `eas upload`) and `ios-selflock-testflight`
(TestFlight build, then `eas submit`). Both are started by hand in the Codemagic dashboard and
need an `EXPO_TOKEN` in the environment group `expo`. A build takes about 20 minutes. Routes A
and B in section 6.3 work for these profiles too when they are available; graft does not, until
an `.ipa` from this branch is saved as a shell.

**Updating a self-lock build.** Its fingerprint and channel differ from production's, so:

- an over-the-air update for it must be published from the branch, to channel `selflock`, with
  `EXPO_PUBLIC_QURAN_LOCK=1` set in the shell. Without that variable the update would switch the
  lock screens off. This has not been done yet;
- updates published from `main` never reach it.

**When the branch merges to `main`**

- `app.json` gains the entitlements and the three extension targets, so **every** production
  build then needs the four App Store profiles with Family Controls, switch on or off.
- The production fingerprint changes: the first release after the merge must be a real build
  (route A, B or Codemagic), not a graft or an over-the-air update, and a new graft shell must be
  saved from it.
- Decide whether production turns the lock on. If yes, add `EXPO_PUBLIC_QURAN_LOCK=1` to the EAS
  `production` environment; the two extra profiles and the `selflock` channel are then no longer
  needed.
- Move the Codemagic route into section 6.3 of this file.

**Before it goes to external testers or the App Store**

- [ ] The device checklist has been run on a real iPhone (permission prompt, choosing apps, the
      shield at the Lock Start Time, early unlock, reading the Daily Portion opens the lock,
      turning it off, signing out clears it). Not run yet.
- [ ] `PRIVACY.md`, `store/terms-of-service.md`, `store/support.md` and the App Store listing
      describe the iPhone self-lock. Today they describe only the Android lock. What to say: the
      chosen apps, the Lock Start Time and the day's state stay on the phone, and nothing about
      them is sent to Jariya.
- [ ] `store/app-review-guide.md` has a row for Screen Time access and a reviewer note on how to
      try the lock. Apple reviews Family Controls use closely.
- [ ] Arabic and Hausa strings for the lock screens are reviewed by native speakers.
- [ ] The Settings row is hidden on a Child Device, and the self-lock has its own switch,
      separate from the Android lock.

### Android Child Device lock

On `main`, with its database tables and API routes already live, but the Android module has never
been compiled or run on a device. For a Play release it adds, beyond section 8:

- permissions declared in every Android build: Usage Access (`PACKAGE_USAGE_STATS`), the overlay
  (`SYSTEM_ALERT_WINDOW`), a special-use foreground service and start at boot. Google Play asks
  for a written declaration, and usually a video, for the foreground service and Usage Access;
- the wording prepared in [`store/app-review-guide.md`](./store/app-review-guide.md) and
  [`store/google-play-listing.md`](./store/google-play-listing.md);
- a device round on real Android phones first (`docs/quran-lock-android-spikes.md` is still to be
  filled in).

### iPhone child lock

Design only (`feat/quran-lock-ios-child`). It reuses the self-lock's extensions and the same
Apple entitlement, so it adds no new release requirement today. Add it here when it has a build.

---

## 10. Rules every release must keep

These come from the project's binding rules (`CLAUDE.md`, the ADRs). A release that breaks one
is not shippable.

- **No Quran database in any package.** The app binary, an over-the-air update and the web
  `dist/` carry references (verse keys, word positions), never Quran text.
- **Quran content is cached for at most 7 days**, on the server and on the device.
- **No ad, analytics, tracking, crash-reporting or social-login SDK** without an explicit
  foundation decision. This is also what the store privacy answers state; adding one makes
  those answers false.
- **Secrets stay on the server.** Nothing but `EXPO_PUBLIC_*` values goes into an EAS
  environment, `eas.json` or the web bundle.
- **Permission texts match behaviour.** Every permission the app requests has a purpose string
  in `app.json` and a row in [`store/app-review-guide.md`](./store/app-review-guide.md). Update
  both together.
- **The privacy policy version** shown at consent is `PRIVACY_POLICY_VERSION` on the API. When
  the policy text changes, change `PRIVACY.md`, the in-app copy and that value together.
- **Credits stay current.** A new content source, font, recording or library is added to
  [`CREDITS.md`](./CREDITS.md) and the in-app Acknowledgements before it ships.

---

## 11. When something goes wrong

| Symptom | Cause and fix |
|---|---|
| Hostinger build: `sh: tsc: command not found` | devDependencies were skipped; `server/.npmrc` must keep `include=dev` |
| API 503 with `ERR_REQUIRE_ASYNC_MODULE` in the runtime log | The entry file must be `hostinger.cjs`, not `dist/index.js` |
| Server lint fails on `hostinger.cjs` | No `console` or `process` there; let a failed import reject |
| Over-the-air update published, nobody receives it | Native code changed, so it went to a new runtime version; or the build is on another channel. Compare fingerprints (section 6.1). A new build is needed |
| App in a store build points at a `192.168…` address | A value was missing from the EAS environment and the code fell back to its development default (`mobile/src/config.ts`). Add the variable, rebuild |
| `Distribution Certificate is not validated for non-interactive builds` | Founder runs the build once interactively (section 6.4) |
| Xcode: profile `doesn't include signing certificate` | More than one distribution certificate; put every target on one (section 6.4) |
| Xcode: profile `doesn't include the … entitlement` | The capability was turned on for the App ID after the profile was made; remake the profile |
| Apple email ITMS-90683 | A `NS…UsageDescription` is missing from `app.json`; add, rebuild |
| `Build number N has already been used` on submit | That build is already uploaded, or EAS's remote number is behind; set it higher |
| `eas: command not found` | Use `npx eas-cli` |
| `eas update` asks which environment | Pass `--environment` (the npm script does) |
| Browser app: requests blocked by CORS | The web origin is missing from the API's `CORS_ORIGINS` |
| GitHub Actions jobs fail in seconds with no steps | The account's Actions billing or spending limit; see section 12 |

**Testers report a crash or a broken app.** Find out what changed last before fixing:

```bash
cd mobile
npx eas-cli update:list --branch production --limit 5
npx eas-cli build:list --platform ios --limit 3
git log --oneline -15
```

- Broke right after an over-the-air update → roll it back (section 6.2), then fix forward.
- Broke in a new build → crash reports are in App Store Connect → TestFlight → Crashes. The app
  has no crash-reporting SDK, by rule, so this is the only source. Fix, new build.
- Everything fails at once → check the API (section 5) and that the EAS environment still has
  the API URL and Supabase values.

---

## 12. Where things stand (2026-12-20)

Checked directly on this date unless marked "from the handoff notes".

| Piece | State |
|---|---|
| API | Live. Auto-deploy from `main` is on. Running commit `91e2e167` (PR #54), deployed 2026-12-20 10:38 UTC. Health 200, content 200, `/v1/learners` 401 |
| Database | Migrations through `20261219000002_waitlist_flood_guard` applied to production (from the handoff notes) |
| Web app | Live at `jariya.alameenfoundation.org`; files last uploaded 2026-12-11 |
| EAS environments | `production` and `preview` each hold `EXPO_PUBLIC_API_BASE_URL`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`. `development` is empty |
| EAS channels | `production`, `development`, `selflock` |
| EAS remote iOS build number | 15 (the next cloud build will be 16) |
| TestFlight | Build 14 (1.0.0), from `main`, uploaded 2026-12-19. Build 15 (1.0.0), from branch `feat/quran-lock-ios`, internal testers only (from the handoff notes) |
| Last over-the-air update on `production` | About a week old; builds made since then already contain newer code |
| App Store (public) | Not submitted |
| Android | Not released |

Open items that affect distribution:

1. **GitHub Actions is not running.** Every job on 2026-12-20 failed before starting, with
   GitHub's message "recent account payments have failed or your spending limit needs to be
   increased". Until the founder fixes this in GitHub → Billing & plans, CI is not checking pull
   requests and build route B (section 6.3) is unavailable. Checks are being run locally and
   noted on the pull request.
2. **Expo's free iOS cloud builds are used up until 2027-01-01** (from the handoff notes), so
   build route A is unavailable until then. With item 1, only the graft route works for `main`
   today, and it cannot ship native changes.
3. **`EXPO_PUBLIC_WEB_URL` is not in the EAS `production` environment.** Store builds therefore
   fall back to the development address in `mobile/src/config.ts` for the "create your account
   on the web" link. Add `EXPO_PUBLIC_WEB_URL=https://jariya.alameenfoundation.org` to the
   `production` (and `preview`) environment. It only takes effect in a build or update made
   after that.
4. **Quran Lock is not in any build from `main`.** The iPhone self-lock is on TestFlight as
   build 15, made from a branch, on its own channel (`selflock`) with its own native fingerprint;
   `npm run ota:production` does not reach it. What it needs before it can go further is in
   [section 9](#9-quran-lock).
5. **Placeholders in the public documents** (`PRIVACY.md`, `store/terms-of-service.md`,
   `store/support.md`, both store listings) still need the real support address and URLs, and
   the legal review, before a public release.
6. **Xcode 27 deadline:** a shell built with the iOS 27 SDK is needed before April 2027
   (section 6.3 C).

---

## 13. Release checklist

Copy into the pull request or the release note.

```text
[ ] Change is merged to main; local checks for the touched areas pass
[ ] Tracks named: database / API / over-the-air / build / web
[ ] Backward compatible with the build on TestFlight now (or the break is agreed)
[ ] Database: dry run read, pushed, migration list matches
[ ] API: auto-deploy finished; health 200, content 200, learners 401
[ ] App: fingerprint compared → over-the-air update OR new build (never an update for a native change)
[ ] App: build number higher than everything in App Store Connect
[ ] App: build processed; internal testers have it; external group added by the founder if wanted
[ ] Web: dist/ built with build-web.sh, checked, uploaded with .htaccess; previous dist/ kept
[ ] Permission texts, privacy answers and credits still true
[ ] Testers told what changed and what to try
[ ] Section 12 of this file updated if the state changed
```
