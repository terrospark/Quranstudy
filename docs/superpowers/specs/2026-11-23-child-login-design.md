# Child login: design (step 5)

Status: DRAFT for approval. No code or migration is written yet.

## Goal

A child uses Jariya on their own phone or tablet, signed in to the learner profile their
parent already created. The parent stays in control and can end any child session from their
own phone. Both QR and username + PIN sign-in work, for every age band, and both need parental
consent.

## What exists today

- `accounts` (parent or adult), one per Supabase Auth user. `learners` belong to an account;
  a child is a `learners` row with `kind = 'child'` and `child_mode`.
- Every server route finds the caller's account from the JWT `sub` and checks that the learner
  belongs to it. The mobile app never reads tables directly, so row-level security is only a
  second wall.
- `parental_consents` + `has_active_consent()` already gate children (NDPA 2023).
- `docs/PRIVACY.md:33` says children have no login. That must change first (your job).

## Core idea

A child device signs in as its own **device user**: a Supabase Auth user created by the server,
with no real email and a random password nobody ever sees. The server maps that user to exactly
one learner and refuses everything else. This reuses the existing token verification and keeps
all child data under the parent's account.

## Data (one migration, `child_access`)

| Table / column | Purpose |
|---|---|
| `child_devices` (id, learner_id, parent_account_id, auth_user_id unique, label, created_at, last_seen_at, revoked_at) | One row per signed-in child device. |
| `child_pairings` (id, learner_id, token_hash unique, expires_at, used_at) | One-time QR tokens. Only the SHA-256 hash is stored. |
| `learners.login_username` (unique, nullable), `learners.login_pin_hash` | Backup sign-in. PIN hashed with scrypt; never returned. |
| `accounts.parent_pin_hash` | Parent PIN that unlocks sign-out on a child device. |
| `child_login_attempts` (username, ip, at) | Throttling. |

All tables get row-level security enabled with no client policies (service role only), plus a
test in `supabase/tests/database/`.

## Endpoints (Fastify)

Parent (normal JWT, must own the learner and have active consent):
- `PUT /v1/learners/:id/login` set username + PIN.
- `POST /v1/learners/:id/pairings` returns a one-time token (10 min, single use) for the QR.
- `GET /v1/learners/:id/devices` and `DELETE /v1/devices/:id` (sign out one device now).
- `PUT /v1/me/parent-pin`.

Child device (public, rate limited):
- `POST /v1/pairings/redeem {token, deviceLabel}` creates the device user and returns a session.
- `POST /v1/child/login {username, pin, deviceLabel}` same result. Errors are always the generic
  "Wrong username or PIN" so usernames cannot be probed.
- `POST /v1/child/sign-out {parentPin}` revokes this device.

Session minting: the server creates the device user with the admin API, signs it in with the
random password server-side, and hands the access + refresh tokens to the device.

## Authorization (the important part)

A middleware runs after JWT verification. If the `sub` is a device user it:
1. Loads the `child_devices` row and rejects with 401 if `revoked_at` is set. This makes
   "Sign out" take effect on the next request instead of waiting up to an hour for the token.
2. Sets the principal to `{ kind: 'child', learnerId, accountId }`.
3. Allows only an allow-list: content, progress, practice, lessons, reflections, roots, and
   `/v1/me` (which returns just that one learner). It rejects family, account, consent, delete,
   and any route naming a different learner.

Revoking consent, deleting the child, or deleting the parent account revokes all their devices.
Max 3 active devices per child (adjustable).

## Brute-force limits

6-digit PINs are weak on their own, so: 5 wrong tries per username per 15 minutes locks that
username for 15 minutes; IP limit on top; every lock is visible to the parent in Family. Pairing
tokens are 32 random bytes, so QR needs no throttling beyond the IP limit.

## App changes

Parent phone (Family screen):
- "Sign in on your child's device": shows the QR and, below it, the username to type.
- "Signed-in devices": label, last used, **Sign out** per device.
- Set the child's username + PIN, and the parent PIN.

Child device:
- Entry points: "My parent set this up for me" on the welcome and sign-in screens → scan QR
  (needs `expo-camera`) or username + PIN. The welcome questions are skipped.
- **Child mode** (from the existing `child_mode` flag): tabs Today, Surahs, Practice, Progress,
  Search. No account Settings, sign-up, chat, sharing, or external links. Today shows "today's
  portion". Settings is replaced by a small page with text size and theme only.
- Sign out asks for the parent PIN, checked on the server (needs internet).

QR rendering needs one small dependency (e.g. `react-native-qrcode-svg`).

## Privacy and consent

- Device users store no email, name, or contact data. No analytics on child devices.
- Pairing and username login are refused unless `has_active_consent()` is true. Under-13
  keeps the existing email-confirmation flow; 13-17 uses the same flow.
- Needed from you before release: updated privacy policy (child logins, device list,
  PINs), and re-consent for existing parents.

## Build order

- 5a Server: migration, endpoints, middleware, tests (incl. cross-learner and revoked-device cases).
- 5b Parent UI: Family devices, QR, username/PIN, parent PIN.
- 5c Child device: scan / login, child mode, parent-PIN sign-out.
Each ends in a commit and a short report. 5a is invisible to users, so I'd show 5b + 5c together.

## Decisions I need from you

1. **Parent PIN**: one PIN per parent account (recommended), or ask for the parent's account
   password on the child device instead? The PIN is faster for parents; the password needs no
   extra setup.
2. **Device limit**: 3 per child OK?
3. **QR lifetime**: 10 minutes, single use OK?
4. **Child PIN length**: 6 digits (recommended) or 4?
