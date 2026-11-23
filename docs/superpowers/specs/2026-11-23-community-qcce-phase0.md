# Community + QCCE — Phase 0 report

Date: 2026-11-23 · Status: **draft for approval** · Brief: `Jariya/community feature/QURAN_COMMUNITY_QCCE_OPUS_BRIEF.md`

Nothing in this report has been built. No migrations, dependencies or native changes have been applied.
Labels used throughout: **[V]** verified in the repo or an official source on 2026-11-23 · **[A]** assumption ·
**[R]** recommendation · **[?]** open, needs a decision or further proof.

Decisions already made by the owner (2026-11-23):
- Community is **adults only**. Parents should be able to "connect with their children" (interpreted in §10, D1).
- Launch platforms: **iOS and Android**. No web client for Community.
- Earlier brief decisions stand: Supabase backend; ordinary audio rooms and Quran recitation rooms; public and
  private rooms; host-controlled speakers with hand-raise; app-owned E2EE engine (QCCE) built only on reviewed
  protocols and libraries.

---

## 1. Repository and Supabase audit

| Area | Finding |
|---|---|
| Client | **[V]** `mobile/`: Expo SDK ~58.0.25, React Native 0.88.1, Expo Router ~58.0.31, TypeScript, Zustand 5, TanStack Query 5, Hermes. Managed workflow: **no `ios/` or `android/` folders**, so nothing native has been added yet. `app.json` has a `web` block (Community will not ship there). |
| Old client | **[V]** `app/` is a Flutter app (pubspec, ios/, android/). **[A]** Legacy, out of scope. |
| API server | **[V]** `server/`: Fastify with `@fastify/rate-limit`, `@fastify/sensible`, `zod` 4, `pg` 8, `jose`. Routes are grouped per feature (`server/src/<feature>/routes.ts`) under `/v1`. Auth: `server/src/auth/verifier.ts` verifies Supabase access tokens against the project JWKS (ES256). |
| Database access | **[V]** The mobile app does not call Supabase tables directly (no `.from(` / `.rpc(` / `channel(` in `mobile/src`). All data goes through the Fastify server, which connects with `DATABASE_URL` (session pooler). So **the server is the authorization layer today**; RLS is defence in depth. |
| Schema | **[V]** 24 migrations in `supabase/migrations/`, all in `public`. Core tables: `accounts` (1:1 with `auth.users`, `display_name`, `role in ('learner','parent')`, `adult_attested_at`), `learners` (profiles under an account, `kind in ('self','child')`, `age_band in ('under_13','13_17','18_plus')`, `child_mode`), `parental_consents` (NDPA 2023). Convention: RLS on every table, `revoke all … from anon`, explicit grants to `authenticated`, `service_role` all. |
| RLS tests | **[V]** `supabase/tests/database/00_rls_enabled.test.sql`, `10_rls_isolation.test.sql`, run by `supabase/run-tests.sh` (psql, raise on failure). |
| Edge Functions | **[V]** None (`supabase/functions` does not exist). |
| Storage / Realtime | **[V]** Neither is used. |
| Push | **[V]** `expo-notifications` is installed and used only for local prayer notifications (`mobile/src/features/prayer/notifications.ts`). No remote push and no device-token table. |
| Secure storage | **[V]** `expo-secure-store` is installed. |
| Quran content | **[V]** Verified content is served by `server/src/content/routes.ts` (quran.com / QF APIs, cached), with Mushaf rendering in `mobile/src/features/reader/` (MushafPager, MushafLines, the Madani and IndoPak 16-line editions in `mushafEditions.ts`). The recitation room can reuse `MushafPager` read-only and the verse-range types already in `mobile/src/api/types.ts`. |
| Children | **[V]** `docs/PRIVACY.md`: children "do not have their own login, cannot chat or share anything". Child and teen profiles exist only inside a parent's account. |
| Deployment | **[A]** The server's production host is not in the repo (it runs on a LAN machine during development). The Supabase production project is `xiyyzmnbejnxqpilsufq` (eu-west-1). **[?]** Its plan tier, and whether it has backups. |

**[R] Architecture fit.** Keep the existing shape: **Fastify routes take the role the brief gives Edge Functions**
(authorization, invitations, LiveKit token minting, prekey/KeyPackage claims, push dispatch, webhooks). They already
verify JWTs, validate with zod, rate-limit and run with no CPU cap, so a second backend surface isn't needed. Supabase stays the
system of record (Auth, Postgres, Storage for ciphertext blobs, Realtime for live signals).

## 2. Platform compatibility report

| Need | What it requires | Status |
|---|---|---|
| Live audio (LiveKit) | `@livekit/react-native`, `@livekit/react-native-webrtc`, `@livekit/react-native-expo-plugin`, `@config-plugins/react-native-webrtc`, `livekit-client`. **Not compatible with Expo Go**, so it needs a development build. **[V]** LiveKit Expo docs | Feasible; needs dev builds |
| Media E2EE | `useRNE2EEManager` / `RNE2EEManager` from `@livekit/react-native`. Shared-key mode is documented. **A custom key provider is supported by constructing the key provider and `RNE2EEManager` directly**, which is the path for per-epoch keys. LiveKit: "The shared key is generated in your application and distributed to participants through your own secure channel." Signalling is not E2EE. **[V]** | Feasible; key provider details on RN need a spike |
| Messaging crypto | A native Rust or C library behind a Turbo/Expo module (see §5) | Needs a native module; no maintained off-the-shelf binding |
| Key storage | iOS Keychain / Android Keystore through `expo-secure-store` (small values). Protocol state is larger and goes in an app-private SQLite file encrypted with a key held in secure storage. **[R]** | Feasible |
| Background push | Remote push via APNs/FCM (Expo push service or direct) | Feasible; needs Apple/Google credentials |

**Consequence [R]:** Community starts with moving `mobile/` to **custom development builds** (EAS Build or local
`expo prebuild` + Xcode/Gradle). That is a project-wide change: Expo Go stops working for the whole app once native
modules are added. It's the first milestone because everything else depends on it, and it can roll back on its own (it's one commit).

## 3. Product requirements gap analysis

| Brief requirement | Exists today | Gap |
|---|---|---|
| Unique usernames, profiles, privacy | `accounts.display_name` only | Username (citext unique), avatar, bio, language, discoverability settings |
| Friends, requests, blocks, reports | — | All new |
| DMs and group chat (E2EE) | — | All new, plus the crypto engine |
| Learning communities and roles | — | All new |
| Audio rooms and hand-raise | — | All new, plus LiveKit and dev builds |
| Quran recitation room | Verified content and Mushaf reader | Shared-state sync (Realtime), turn queue, read-only "follow the host" reader mode |
| Scheduling and reminders | Local notifications only | Remote push and a device-token table |
| Moderation and abuse | Global rate limiting only | Reports, moderation actions, per-action limits |
| Adult gate | `adult_attested_at`, `age_band` per learner | Community eligibility check: account role and a self `18_plus` learner (§10 D1) |
| Parent ↔ child connection | Parent owns child learner profiles | Depends on D1 |

## 4. Threat model (summary — a full STRIDE table ships with each phase)

**Assets:** message plaintext, attachments and voice notes, private keys and protocol state, the social graph
(friends, group membership), room participation and audio, identity binding (account to device keys), minors' data.

**Adversaries:**
1. A curious or compromised **server operator**: Supabase, the Fastify host, LiveKit Cloud, Expo push, APNs/FCM.
2. A **network attacker**, mitigated by TLS everywhere.
3. A **malicious user**: spam, harassment, grooming, IDOR, role escalation, invite brute force, KeyPackage draining.
4. A **malicious server substituting keys**, a man in the middle on first contact.
5. A **compromised or lost device**.
6. **Supply chain**: npm packages, Rust crates, the build pipeline, OTA updates.

| Threat | Mitigation | Residual risk (said honestly) |
|---|---|---|
| Server reads private messages | Client-side encryption (MLS, §5); the server stores only ciphertext and minimal routing metadata | Metadata stays visible (§7) |
| Server substitutes a contact's key | Signed credentials bound to the account; key-change alerts; safety-number / QR verification | Without key transparency, first contact trusts the server (TOFU). Disclose this |
| Removed member keeps reading | MLS Remove commit → new epoch; media key derived per epoch | Messages from before removal stay readable to them |
| Device stolen | Keychain/Keystore, revocation, epoch rotation | An unlocked phone in an attacker's hands is game over (an endpoint) |
| IDOR / role escalation | Server-side checks in every route, plus RLS deny-by-default and negative tests | — |
| Invite link replay | Server-validated, hashed tokens, expiry, max uses, rate limit | — |
| KeyPackage exhaustion (DoS) | Rate-limited claims; a last-resort KeyPackage | Reduced post-compromise security for that join |
| Abuse inside E2EE chats | Block; user-initiated reports with the selected plaintext and consent (franking deferred) | The platform can't proactively scan E2EE content. That's the intended trade-off |
| Public rooms | Not E2EE (labelled); moderation by hosts and the platform | Audio is visible to LiveKit |
| Adults contacting children | Children have no Community identity; adults only (D1) | Must hold even if teen logins are added later |
| Malicious OTA JS update | Protocol code lives in a native module; **turn off `expo-updates` OTA for crypto-related JS, or sign updates** | A JS bridge compromise can still exfiltrate plaintext. True of every RN app |
| Push leaks content | Content-free push ("New message"); decrypt on device | Push providers still see timing and recipients |

## 5. Messaging protocol selection

### Candidates (all facts [V] 2026-11-23 unless marked)

| Option | Licence | Mobile bindings | Maturity / review | Fit |
|---|---|---|---|---|
| **libsignal** (signalapp, Rust; Java/Swift/TS wrappers) | **AGPL-3.0** | Java on Signal's Maven; Swift built from source; **no RN binding**. Community Expo wrappers (gooltu/expo-libsignal, expo-libsignal-dezire, a deprecated expo-libsignal-client) are small and unreviewed | Used by Signal and very mature, but the README says **"Use outside of Signal is unsupported"** and "All APIs … subject to change without notice" | Poor: AGPL obliges source-licensing the whole app under AGPL; unsupported for third parties; we'd own a custom native bridge |
| **MLS — mls-rs** (AWS Labs, Rust) | Apache-2.0 / MIT | None for RN; **uniffi-bindgen-react-native** (MPL-2.0, 0.31.0-6, funded partly by LiveKit and Mozilla) generates Turbo Modules from Rust | Claims full RFC 9420 conformance; active (0.55.x in Aug 2026, 0.57 referenced Nov 2026). **[?]** No public independent audit found | Good |
| **MLS — OpenMLS** (Phoenix R&D / Cryspen, Rust) | MIT | Same uniffi route; also has Dart and wasm bindings | 0.9.x (Aug 2026); 0.7.2 shipped "critical security patches addressing vulnerabilities identified through external security research" | Good, the alternative |
| **vodozemac** (Matrix Olm/Megolm, Rust) | Apache-2.0 | None for RN found | Least Authority audit (2022); 2026 RUSTSEC advisories fixed in 0.11.2; Matrix-specific protocol | Possible, but Megolm's group security is weaker than MLS and it's Matrix-shaped |
| ts-mls (TypeScript) | — | Pure JS | 2.0.0-rc; an interop wire-format bug was found in Nov 2026 | No: JS crypto on Hermes, release candidate |

### [R] Recommendation: **one protocol, MLS (RFC 9420), for DMs and groups**, via **mls-rs** (OpenMLS as fallback), in a small Rust crate exposed to React Native with uniffi-bindgen-react-native.

- **Why not Signal for DMs?** The brief prefers "Signal-compatible for DMs if the library supports the platform". It
  doesn't. The only maintained implementation is AGPL, officially unsupported outside Signal, and has no RN binding. Running two protocols (Signal
  and MLS) would also double the code, test and review surface for a small team.
- **A DM is a 2-member MLS group.** MLS gives forward secrecy and post-compromise security, asynchronous joins through
  **KeyPackages** (the counterpart of Signal prekeys, published to the server and consumed once), and multi-device
  support for free: each device is a leaf, so a user's devices are all members of the group.
- **One MLS engine also feeds live audio:** the media key comes from the MLS exporter (§6).
- **The ciphersuite is the RFC default** `MLS_128_DHKEMX25519_AES128GCM_SHA256_Ed25519` (0x0001). We don't pick primitives ourselves.
  **[?]** Post-quantum suites (X-Wing) stay deferred until one is standardised and supported by mls-rs.
- **Message envelope:** MLS `PrivateMessage` wire format (TLS-presentation-language encoding, canonical) carries an
  inner versioned payload in **CBOR** (canonical/deterministic profile) `{v, type, body, verse_ref?, reply_to?, client_msg_id}`.
  Conversation ID, epoch and sender leaf are already bound by MLS AAD and framing, so cross-conversation substitution
  fails. We add `authenticated_data` = `{conversation_id, message_kind, v}`.
- **Attachments and voice notes:** a random 32-byte key and nonce per file, **AES-256-GCM** through the same Rust crate
  (RustCrypto `aes-gcm`, or the provider mls-rs already depends on); the key, hash and size go inside the MLS message; the ciphertext goes to Supabase
  Storage under a random path. **[?]** Large files need chunked AEAD (the STREAM construction) and must stay under the 50 MB Free upload cap.

**What QCCE is under this recommendation:** our Rust crate `qcce-core` (thin, no primitives of its own: it orchestrates mls-rs
and stores state) plus the TS package `mobile/src/features/community/crypto/` exposing the brief's API
(`registerDevice`, `encrypt…`, `createGroup`, `add/removeMember`, `encryptAttachment`, `verifyDevice`,
`revokeDevice`). Private keys never cross into JS: the JS side sees opaque handles and plaintext only.

**Proof needed before committing (a spike, branch `spike/qcce-mls`, throwaway):**
1. Build mls-rs with uniffi-bindgen-react-native into the Expo 58 dev build on iOS and Android. Measure app size and cold-start cost.
2. Run two devices through a DM: KeyPackage publish and claim, Welcome, 1,000 messages out of order, a remove plus a new epoch.
3. Pass mls-rs's own RFC 9420 test vectors from the bridge, and cross-check interop against OpenMLS.
4. Persist state in an encrypted SQLite file and survive app kill and restore.
5. **Exit criterion:** if any step fails, fall back to OpenMLS on the same bridge. If the bridge itself fails, stop and re-decide.

## 6. LiveKit and key distribution

- **[V]** LiveKit E2EE covers audio/video tracks and data channels; signalling and server APIs are not E2EE. The app
  owns key generation and distribution. Expo needs development builds. React Native supports custom key providers through `RNE2EEManager`.
- **[R] Private rooms (E2EE):** each private room gets an MLS group of the admitted participants' devices. The media key is
  `MLS-Exporter("jariya/livekit-media/v1", room_id, 32)` for the current epoch and is fed to the LiveKit key provider with
  a key index equal to `epoch mod 16`. Admitting a member commits an Add, removing one commits a Remove, and both rotate the key, so a removed
  participant can't decrypt new audio. The key never travels with the LiveKit token. The server only sees MLS
  ciphertext.
- **Cap private E2EE rooms at 50 participants [A]** so commit churn stays reasonable. Larger rooms must be public.
- **Public rooms are transport-encrypted only (TLS/DTLS-SRTP), with the label shown in the room header:** "Not end-to-end
  encrypted — the audio service can technically access it". E2EE makes no sense for rooms anyone can join.
- **Tokens:** `POST /v1/community/rooms/:id/join` checks membership, capacity, room status, blocks and role, then mints a token with a TTL of 10 minutes
  and grants that match the role (`canPublish` only for host, co-host and approved speaker). Role changes go through
  `RoomServiceClient.updateParticipant` from the server. Removal uses `removeParticipant` plus the MLS Remove. The webhook
  `POST /v1/community/livekit/webhook` verifies the signature and updates `community_session_participants`.
- **If E2EE can't initialise on a device**, it must not join a private room: show an explanation. No silent downgrade.
- **[?]** Whether `@livekit/react-native` key ratcheting and custom key index work as documented for JS. This is part of spike 2.

## 7. What each service can see (metadata)

| Service | Sees | Never sees |
|---|---|---|
| Supabase Postgres / Fastify host | Account IDs, usernames, friendships, blocks, group/conversation membership, message timestamps and sizes, ciphertext, public keys, room participation, public group posts | DM/private group plaintext, attachment plaintext, private keys, media keys |
| Supabase Storage | Encrypted blobs and their sizes | Plaintext |
| Supabase Realtime | Channel names (opaque IDs), "new message" signals, presence in rooms, recitation state of rooms | Message content |
| LiveKit Cloud | IPs, room and participant identities, timings, signalling; **audio of public rooms** | Audio of private E2EE rooms |
| Expo push / APNs / FCM | Device token, time, a generic notification text | Message content and sender name ([R] default "New message") |

**[R] Minimisation:** opaque UUIDs for channel names; no message previews server-side; `read_at` optional and
off by default for groups; delete delivered ciphertext after all member devices have fetched it **or** after 30 days [A];
IP addresses not stored by our server beyond rate-limit memory.

## 8. Zero-cost plan, with quotas (verified 2026-11-23, recheck before launch)

| Service | Free allowance [V] | Upgrade trigger [R] |
|---|---|---|
| Supabase Free | 500 MB database, 5 GB egress (+5 GB cached), 1 GB storage, 50 MB max upload, 50k MAU, **200 concurrent Realtime connections**, 2M Realtime messages/mo, 500k Edge invocations; **pauses after 1 week of inactivity; no automatic backups**; max 2 projects | **Before any real users: Pro, $25/mo**, because there are no backups on Free and a paused production DB isn't acceptable. Also upgrade at 150 concurrent Realtime connections or 400 MB of database |
| LiveKit Cloud Build | $0, no card; 5,000 WebRTC participant-minutes/mo, 100 concurrent connections, 50 GB downstream | Ship ($50/mo) when the monthly minutes reach 4,000 or a room needs more than 100 people. 5,000 minutes is about 10 rooms of 8 people for an hour each per month |
| Expo push | **[A]** Free | — |
| EAS Build | **[A]** Limited free builds; local builds are free | Local builds keep this at $0 |
| Apple Developer | **[A]** $99/yr, needed for iOS device builds of a dev client on non-simulator devices and for TestFlight | Unavoidable for iOS |
| Fastify hosting | **[?]** Unknown today | Needs a host before beta. Hostinger Node.js hosting may already be paid for |
| Security review | Not free | **Required before any "end-to-end encrypted" claim in the store listing** (§13) |

**Graceful degradation:** Realtime is full → fall back to polling every 15 s. LiveKit minutes are used up → room creation
says "audio rooms are paused this month" and messaging carries on.

## 9. Proposed schema (all `public.community_*`, additive, RLS deny-by-default)

All writes go through Fastify (the service role on `pg`). RLS is still added on every table, with **select-only
policies for `authenticated`**, so a future direct Supabase client or Realtime authorization can't over-read. Writes are
revoked from `authenticated` (server-only) unless a policy is stated.

**People**
- `community_profiles(account_id pk → accounts, username citext unique check ^[a-z0-9_]{3,20}$, display_name, avatar_path,
  bio ≤160, language, discoverable bool default false, show_online bool default false, allow_requests enum('everyone','friends_of_friends','nobody'), created_at)`.
  A row exists only for Community-eligible accounts (adults, D1).
- `community_friend_requests(id, from_id, to_id, status enum(pending,accepted,declined,cancelled), created_at, responded_at)`;
  check `from_id <> to_id`; partial unique index on `(least(from_id,to_id), greatest(…))` where pending.
- `community_friendships(user_a, user_b, created_at)` with `check user_a < user_b`, pk `(user_a,user_b)`.
- `community_blocks(blocker_id, blocked_id, created_at)` pk both; blocks gate requests, DMs, invites and room joins in every route.

**Messaging (ciphertext only)**
- `community_conversations(id, kind enum(dm,group), mls_group_id bytea unique, epoch bigint, created_by, created_at)`.
- `community_conversation_members(conversation_id, account_id, role, joined_at, left_at, muted, archived)` pk both.
- `community_mls_messages(id bigserial, conversation_id, epoch, sender_device_id, kind enum(application,commit,welcome,proposal),
  ciphertext bytea check length ≤ 64 KB, client_msg_id uuid, created_at)`; unique `(conversation_id, sender_device_id, client_msg_id)` (idempotent
  retries). **Commit ordering:** insert of a commit succeeds only if `epoch = conversation.epoch`, in one transaction that bumps the epoch.
  This is the MLS Delivery Service rule, and it is enforced in Postgres.
- `community_mls_deliveries(message_id, device_id, fetched_at)` for cleanup after everyone has fetched.
- `community_attachments(id, conversation_id, storage_path, size, created_at)` (key and hash live inside the MLS message).

**Devices and keys**
- `community_devices(id uuid, account_id, label, credential bytea (MLS BasicCredential/signature key), status enum(active,revoked),
  created_at, revoked_at)`.
- `community_key_packages(id, device_id, key_package bytea, is_last_resort bool, claimed_at, claimed_by)`. Claim with
  `update … set claimed_at=now() where id = (select id … for update skip locked limit 1) returning`, so one KeyPackage is
  consumed by exactly one claimer.
- `community_key_events(id, account_id, device_id, kind enum(added,revoked), created_at)` drives key-change alerts.
- `community_device_tokens(device_id, expo_token, platform, updated_at)`.

**Groups, rooms, recitation, safety**
- `community_groups`, `community_group_members(role enum(owner,admin,moderator,member))`, `community_group_invites(token_hash, expires_at, max_uses, uses)`, `community_announcements`.
- `community_rooms(id, kind enum(general,recitation), visibility enum(public,private), e2ee bool generated from visibility, title,
  language, capacity check ≤ 100, starts_at, status enum(scheduled,live,ended), host_id, group_id null, livekit_room text unique, mls_group_id)`.
- `community_room_participants(room_id, account_id, role enum(host,cohost,speaker,listener), state enum(joined,left,removed), hand_raised_at)`.
- `community_recitation_turns(id, room_id, position, account_id, surah check 1–114, ayah_from, ayah_to, status enum(queued,current,done,skipped))`
  with ayah bounds validated against the chapter verse counts the server already has.
- `community_reports(id, reporter_id, target_kind, target_id, reason, evidence jsonb (user-supplied plaintext), status)`, `community_moderation_actions`.
- Rate limits use the existing `@fastify/rate-limit` plus per-action counters (friend requests 30/day, invites 50/day, rooms 10/day [A]).

**Tests:** extend `supabase/tests/database` with `20_community_rls.test.sql`, covering positive and negative cases per table (non-member
can't select conversation rows, blocked user can't request, no self-friendship, duplicate pending rejected, KeyPackage
double-claim impossible under concurrent sessions). Server vitest covers every route for IDOR and role escalation.

**Server routes (`server/src/community/`)** — profiles and search, friends, blocks, devices and key packages,
conversations and messages (send ciphertext, fetch since cursor, ack), attachments (signed upload/download URLs), groups,
rooms (create, join → token, hand raise, promote/demote/mute/remove, end), recitation (turns), reports, LiveKit webhook.
Every mutating route takes an `Idempotency-Key`.

**Realtime:** private Broadcast channels `conv:<uuid>` / `room:<uuid>` with Realtime Authorization (RLS on
`realtime.messages` checking membership). Signals only ("new message id N", "hand raised", "turn advanced"). Clients then fetch from
Fastify. Presence for who's in a room. **[?]** This needs the mobile app to use `@supabase/supabase-js` Realtime with
the user's JWT, which is new for the app (it already has the client for auth).

**Client modules (`mobile/src/features/community/`):** `people/`, `friends/`, `messaging/`, `groups/`, `rooms/`,
`recitation/`, `crypto/` (TS face of QCCE), `notifications/`. A new tab or an entry from Today ([?] D5). The recitation room embeds the existing
`MushafPager` in a controlled "follow host" mode.

## 10. Decisions for you

| # | Decision | Recommendation |
|---|---|---|
| **D1** | "Parents can connect with their children": children have no login today. Options: **(a)** a parent-only "Family" view inside Community showing their child profiles' progress, with no messaging, no child identity, and nothing visible to other users; **(b)** later, teens (13–17) get their own parent-linked login that can talk **only** to their linked parent(s); **(c)** a parent can bring a child into a recitation room on the parent's own device (the child is never a participant identity) | **(a) + (c) for MVP; (b) later**, only after a legal review under NDPA 2023 and store child-safety rules |
| **D2** | Protocol: MLS for everything (§5) instead of Signal for DMs plus MLS for groups | **MLS (mls-rs)**, pending the spike |
| **D3** | Move `mobile/` to development builds (Expo Go stops working for the app) | Yes, as milestone 1 |
| **D4** | Supabase Pro ($25/mo) before real users (Free has no backups and pauses) | Yes, before beta |
| **D5** | Where Community lives in the app: a 6th tab, or replacing/merging an existing tab | Ask the design pass |
| **D6** | Multi-device at launch? | **One device per account at MVP**; linking a second device in Phase 8 (MLS supports it, but the pairing UX takes real work) |
| **D7** | Message retention: delete server ciphertext 30 days after delivery [A] | Yes |
| **D8** | External cryptographic review budget before claiming "end-to-end encrypted" publicly | Required; until then the UI says "encrypted — independent review pending" |
| **D9** | Disable OTA (`expo-updates`) or require signed updates once QCCE ships | Signed updates (code signing in EAS Update) or OTA off |
| **D10** | Where the Fastify server runs in production | Need your answer: it decides the cost line |

## 11. Phased plan (each phase is its own branch and commits, behind a `community` feature flag; rollback = flag off + down migration)

| Phase | Scope | Exit test |
|---|---|---|
| 0.5 Spikes | (1) Dev builds for iOS and Android; (2) `spike/qcce-mls`: mls-rs + uniffi in Expo, DM between two devices; (3) LiveKit join plus custom-key E2EE between two devices | All the exit criteria in §5/§6; throwaway code |
| 1 Foundation | Eligibility gate (D1), profiles/usernames, search, friends, blocks, reports, privacy settings, RLS tests | DB negative tests pass; IDOR suite passes |
| 2 Messaging transport | Conversations, ciphertext store, commit ordering, Realtime signals, push without content, outbox in the existing `mobile/src/sync/` queue | Delivery and ordering tests with a **fake** crypto adapter clearly marked "not encrypted, dev only" |
| 3 DM E2EE | `qcce-core` (mls-rs), devices, KeyPackages, DMs, safety numbers, key-change alerts | Vectors, tamper and replay tests, double-claim test, kill/restore |
| 4 Attachments and voice notes | Per-file AES-GCM, Storage, compression | Tamper and wrong-key tests |
| 5 Audio rooms | LiveKit tokens, roles, hand raise, webhooks; public rooms (TLS) first, then private E2EE rooms | Token-permission tests; E2EE on/off label tests |
| 6 Recitation rooms | Turn queue, synced Mushaf, summary ("completed turn" ≠ "correct recitation") | Sync under 2 s on 3G simulation |
| 7 Groups | Community groups plus MLS group chat | Epoch add/remove tests |
| 8 Hardening | Device linking, encrypted backup (Argon2id, user secret), external review, incident process | Review findings closed |

## 12. Deferred until after MVP

Teen logins (D1b), video, recording, web client, contacts discovery, message search (local-only if ever), key
transparency, post-quantum MLS suites, AI study tools, recitation feedback, franking for abuse reports, multi-device (D6).

## 13. Independent review required before launch

An external cryptography review of `qcce-core`, the bridge, key storage and the MLS Delivery Service rules in Postgres; a
penetration test of the community routes and RLS; and a child-safety and legal review of D1 under NDPA 2023 and App Store /
Play policies. Until the crypto review is done, nothing in the app or store listing says "audited" or "secure".

## Sources (checked 2026-11-23)

- libsignal README and licence: https://github.com/signalapp/libsignal
- Community libsignal RN wrappers: https://github.com/gooltu/expo-libsignal · https://www.npmjs.com/package/expo-libsignal-client
- OpenMLS: https://github.com/openmls/openmls · https://blog.openmls.tech/
- mls-rs: https://github.com/awslabs/mls-rs · https://lib.rs/crates/mls-rs
- uniffi-bindgen-react-native: https://github.com/jhugman/uniffi-bindgen-react-native
- vodozemac audit and 2026 issues: https://matrix.org/blog/2026/02/analysis-of-reported-issues-in-vodozemac/
- RFC 9420 / 9750: https://www.rfc-editor.org/rfc/rfc9420 · https://www.rfc-editor.org/rfc/rfc9750
- LiveKit encryption: https://docs.livekit.io/transport/encryption/ · https://docs.livekit.io/transport/encryption/start/
- LiveKit Expo: https://docs.livekit.io/transport/sdk-platforms/expo/ · https://github.com/livekit/client-sdk-react-native-expo-plugin
- LiveKit pricing: https://livekit.com/pricing
- Supabase pricing: https://supabase.com/pricing
