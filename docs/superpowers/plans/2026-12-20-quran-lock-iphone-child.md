# Quran Lock on a child's iPhone Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Parent can set up Quran Lock on a child's iPhone (Firm lock = Screen Time `.child`, Soft lock = `.individual` + Parent PIN), see and steer it from their own phone, and the child's phone decides minute to minute from a copy of the server's rules.

**Architecture:** The server keeps the Parent's rules (on/off, Lock Start Time, Parent Override, which phone, iPhone strength) and decides "done". The phone fetches them (start, foreground, after changes, background task), hands them to the existing `QuranSelfLock` Swift module in a new `child` mode, and that module decides alone with the same pure rules the Self-lock uses (duplicated in TS and Swift, both run against `lock-rules-cases.json`). The Android Child Device path is not touched.

**Tech Stack:** Fastify + zod + node-postgres (server), Postgres/Supabase migrations + SQL tests, Expo/React Native + jest-expo (mobile), Swift (FamilyControls / ManagedSettings / DeviceActivity) in `mobile/modules/quran-lock/ios` and `mobile/targets/QuranLock*`, `shared/strings` catalog.

**Spec:** `docs/superpowers/specs/2026-12-20-quran-lock-iphone-child-design.md` (read it first, together with `docs/adr/0001-quran-lock-enforcement.md`, `docs/adr/0026-quran-lock-self-lock-on-iphone.md` and `docs/superpowers/plans/2026-12-19-quran-lock-iphone.md`, whose conventions this plan copies).

## Global Constraints

- Work only in the worktree `/home/erowmajor/Documents/Jariya/Quranstudy-wt-quran-lock-ios-child` (branch `feat/quran-lock-ios-child`). Never push. Fresh jest runs need one React: `mobile/node_modules` here is a symlink to another worktree's; if jest reports two Reacts replace it with `cp -al ../Quranstudy/mobile/node_modules mobile/node_modules`. `server/node_modules` and `shared/node_modules` are present.
- Nothing can be run on a device or compiled (Swift) on this machine. Every task is verified with: server `cd server && npx vitest run <path>` then `npm run lint && npm run typecheck`; mobile `cd mobile && npx jest <path>` then `npm run typecheck && npm run lint`; strings `cd shared && npm run gen && npm run check && npm test`. Server tests marked **(DB)** use `describe.skipIf(!TEST_DATABASE_URL)` like `server/test/quranLock/settings.test.ts`; run them with `TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/postgres npx vitest run <path>` when a Postgres is available, otherwise state in the commit body that they were skipped. The mobile Jest suite on main is not fully green: compare any unrelated failure against `git stash` / main before blaming your change.
- Swift rules are verified only through the shared cases file: `mobile/modules/quran-lock/ios/Shared/lock-rules-cases.json` is run by the TS rules test, and the Swift copies of the shared files in `mobile/targets/QuranLock{Monitor,Shield,ShieldAction}/` must stay byte-identical (`cd mobile && npm run sync:quran-lock-swift`, guarded by `src/features/quranLock/self/__tests__/swiftCopies.test.ts`). Keep Swift edits small, conservative, in the style of the file you edit.
- `self` mode behaves exactly as today. The existing Self-lock tests (`mobile/src/features/quranLock/self`, `mobile/__tests__/app/quran-self-lock.test.tsx`, `mobile/src/native/__tests__/quranSelfLock.test.ts`) and all Android tests (`server/test/quranLock`, `server/test/child`, `mobile/__tests__/app/quran-lock.test.tsx`, `mobile/src/features/quranLock/__tests__`) must keep passing. Android client code changes only where a shared type gains an optional field.
- Rules that are never broken: no Quran text anywhere (code, strings, shield, notifications); words only through `shared/strings/{en,ar,ha}.json` then `cd shared && npm run gen` (never hand-copy into a client; never edit `mobile/src/i18n/generated/*` by hand); vocabulary from `CONTEXT.md` (Learner, Daily Portion, Lock Start Time, Parent Override, Parent PIN, Child Device); child profiles store only nickname, age band and progress; no analytics/crash SDKs. The hidden spike screen (Task 19) is an internal, flag-gated test screen and is the only place English may stay hard-coded.
- Facts to reuse verbatim: iOS deployment target 16.4; bundle IDs `org.alameenfoundation.jariya` + `.QuranLockMonitor/.QuranLockShield/.QuranLockShieldAction`; App Group `group.org.alameenfoundation.jariya`; consent version stays `2026-11-quran-lock`; `FAIL_OPEN_AFTER_MS = 86_400_000`; Parent Override 30 min / 1 h / 2 h (server max 240 min, `MAX_OVERRIDE_MINUTES`); Lock Start Time in 30-minute steps, default `16:00`, window start → 23:59 phone-local; email alert at most 1 per 24 h per Learner; iPhone strength values `firm` | `soft`; platform values `android` | `ios` (empty = Android); new tamper type `screen_time_revoked`; refusal code `setup_on_device_required`; flags `EXPO_PUBLIC_QURAN_LOCK` (Self-lock, Android) and new `EXPO_PUBLIC_QURAN_LOCK_CHILD`.
- Native changes (Swift, extension targets, entitlements) reach users only through a store/TestFlight build, never an OTA update.
- Commit style: `feat(quran-lock): …`, `test(quran-lock): …`, `docs(quran-lock): …`; end each commit message with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` (or whichever model executes).

## Review Focus

1. **Phone clock or day changes under a running lock** (travel, manual clock, midnight): the phone decides with its own local date; a done mark from yesterday never opens today; a Parent Override end is computed from the server's clock (`unlockedUntilMs - serverNowMs`), not the phone's wall time. Tested in Task 5 (stale-day and boundary cases) and Task 12 (`localOverrideEndMs`).
2. **Phone is revoked, lock moved to another phone, or account deleted while blocking**: the phone clears blocking, forgets the app choice and gives the permission back; it never stays blocked with no way to reach the server. Tested in Task 12 (`planChildSync` → `let_go`) and Task 13 (`clearChildLockLocal`), server side in Task 3 (revoke clears strength).
3. **Silence and boundaries**: never synced → not blocked; 23 h 59 m 59.999 s since the last sync → still blocked; exactly 24 h → open and the scheduled wake fires; a sync after that resumes blocking. Tested in Task 5.
4. **Parent turns the lock on for an iPhone that was never set up, or moves it to another phone**: refused with `setup_on_device_required` (never silently "on" and never blocking nothing); strength belongs to the phone and resets when the lock moves. Tested in Task 3.
5. **One lock per phone**: signing in as a child on a phone that has a Self-lock clears the Self-lock first; a Child Device never shows or runs the Self-lock. Tested in Task 14.

---

## File Structure

| Path | Responsibility |
|---|---|
| `supabase/migrations/20261220000001_quran_lock_iphone_child.sql` | platform on `child_devices`, strength on `quran_lock_settings`, new tamper type |
| `supabase/tests/database/20_quran_lock_iphone_child.test.sql` | columns, constraint, privileges |
| `server/src/quranLock/iphone.ts` (new) | pure: `PLATFORMS`, `platformQuery`, `strengthGate`, `enablingGate` |
| `server/src/quranLock/{routes,settingsInput}.ts`, `server/src/child/{routes,devices}.ts` | wire the above in |
| `mobile/src/features/quranLock/self/rules.ts` + `ios/Shared/LockRules.swift` | child mode rules (one file each, same as Self-lock) |
| `mobile/modules/quran-lock/ios/{Shared/LockStore.swift,QuranSelfLockModule.swift}`, `mobile/targets/QuranLock{Shield,ShieldAction}/*Extension.swift` | child-mode state, authorization member, no Early unlock |
| `mobile/src/features/quranLock/child/` (new) | `model.ts` (parse + plan), `bridge.ts`, `syncChild.ts`, `useChildLockSync.ts`, `useChildLockSetup.ts`, `strength.ts`, `ChildLockScreen.tsx`, `spike.ts` |
| `mobile/app/quran-lock.tsx`, `app/family/quran-lock.tsx`, `app/family/[id].tsx`, `app/child-menu.tsx`, `app/quran-lock-spike.tsx` (new) | screens |
| `shared/strings/*.json`, `mobile/src/copy.ts` | words |

## Phases and order

| Phase | Tasks | Depends on | Notes |
|---|---|---|---|
| 1 Server + DB | 1–4 | none | one agent, sequential (all touch `routes.ts`) |
| 2 Rules + Swift | 5–7 | none | |
| 3 Mobile foundations (flag, builds, strings, API types) | 8–11 | none (Task 11 reads Phase 1's contract from this plan) | owns **all** edits to `shared/strings/*` and `config.ts`/`mvp.ts`/`eas.json`; later phases must not touch them |
| 4 Phone engine + Soft lock flow | 12–16 | 2, 3 | |
| 5 Parent screen | 17–18 | 3 | |
| 6 Spike screen + Firm lock wiring | 19–20 | 2, 3, 4 | Task 20 is finished **after** the spike answers |
| 7 Docs | 21–23 | none | |

Phases 1, 2, 3, 7 can run in parallel; 4 and 5 in parallel once 3 (and, for 4, 2) are in; 6 last. The server contract the mobile code relies on is fixed in Task 4's Interfaces block, so mobile phases can mock it before Phase 1 lands.

---

# Phase 1 — Server and database

### Task 1: Migration and SQL test

**Files:**
- Create: `supabase/migrations/20261220000001_quran_lock_iphone_child.sql` (newest existing is `20261219000002_waitlist_flood_guard.sql`)
- Create: `supabase/tests/database/20_quran_lock_iphone_child.test.sql`

**Interfaces:**
- Produces: `child_devices.platform text null check (platform in ('android','ios'))`; `quran_lock_settings.ios_strength text null check (ios_strength in ('firm','soft'))`; constraint `quran_lock_tamper_type_check` now also allows `'screen_time_revoked'`.

- [ ] **Step 1: Write the failing SQL test.** `begin;` … `rollback;`. Copy the three helper functions from `supabase/tests/database/10_rls_isolation.test.sql` lines 11–34 (`act_as`, `expect_error`, `check`). Assertions (no fixtures needed):
  - `pg_temp.check(exists (select 1 from information_schema.columns where table_schema='public' and table_name='child_devices' and column_name='platform'), 'child_devices.platform exists')`; same for `quran_lock_settings.ios_strength`.
  - `pg_temp.check(pg_get_constraintdef((select oid from pg_constraint where conname='quran_lock_tamper_type_check')) like '%screen_time_revoked%', 'tamper accepts screen_time_revoked')`.
  - Server-only privileges: `pg_temp.check(not has_column_privilege('authenticated','public.quran_lock_settings','ios_strength','select'), …)`, same for `anon`; `pg_temp.check(not has_column_privilege('authenticated','public.child_devices','platform','update'), …)`; `pg_temp.check(has_column_privilege('service_role','public.quran_lock_settings','ios_strength','update'), …)`.
- [ ] **Step 2: Run to see it fail.** `SHIM=1 ./supabase/run-tests.sh postgresql://postgres@localhost:5432/jariya_test` (or the Supabase URL from CLAUDE.md). Expected: `FAIL: child_devices.platform exists`. If no Postgres is available, say so and skip Steps 2 and 4.
- [ ] **Step 3: Write the migration.** Header comment citing ADR 0027, then `alter table public.child_devices add column platform text check (platform in ('android','ios'));`, `alter table public.quran_lock_settings add column ios_strength text check (ios_strength in ('firm','soft'));`, `alter table public.quran_lock_tamper drop constraint quran_lock_tamper_type_check;` and re-add it with the four types. New columns inherit the tables' existing server-only grants (see `20261215000002_server_only_table_privileges.sql`); do not add grants. First run `grep -n "child_devices" supabase/migrations/*.sql` and confirm `child_devices` has no column-level grant to `authenticated`; if it has a table-level select for parents that is fine, the test only forbids update.
- [ ] **Step 4: Re-run the command from Step 2.** Expected: `All database tests passed.`
- [ ] **Step 5: Commit** `feat(quran-lock): database columns for the iPhone child lock`.

### Task 2: Platform of a Child Device

**Files:**
- Create: `server/src/quranLock/iphone.ts` (just `PLATFORMS`, `Platform`, `platformQuery` in this task)
- Modify: `server/src/child/routes.ts` (`startDevice` at ~line 251, `/pairings/redeem` body ~285, `/child/login` body ~322), `server/src/quranLock/routes.ts` (GET `/learners/:id/quran-lock/state`)
- Test: `server/test/quranLock/iphone.test.ts` (pure), `server/test/child/platform.test.ts` **(DB)**

**Interfaces:**
- Produces: `export const PLATFORMS = ['android','ios'] as const; export type Platform = (typeof PLATFORMS)[number]; export const platformQuery: z.ZodType<{ platform?: Platform }>` (an unknown or missing `platform` parses to `{}`, never an error).

- [ ] **Step 1: Failing tests.** Pure: `platformQuery.parse({platform:'ios'})` → `{platform:'ios'}`; `{platform:'windows'}` → `{}`; `{}` → `{}`. **(DB)** in `platform.test.ts`, copying the fixtures from `server/test/child/devices.test.ts`: redeem with `{token, deviceLabel, platform:'ios'}` stores `child_devices.platform = 'ios'`; without `platform` stores `null`; `platform:'windows'` → 400; `GET /v1/learners/:id/quran-lock/state?platform=ios` as that Child Device sets `ios` on a `null` row, and without the query leaves `ios` untouched (an Android phone never overwrites); the update happens even when the lock is off (`enabled:false` answer); `GET /v1/learners/:id/devices` still returns exactly `id, label, created_at, last_seen_at` keys.
- [ ] **Step 2: Run** `cd server && npx vitest run test/quranLock/iphone.test.ts test/child/platform.test.ts`. Expected: FAIL (module/column missing).
- [ ] **Step 3: Implement.** `startDevice(learnerId, accountId, label, platform?: Platform)` adds the column to the insert; both bodies add `platform: z.enum(PLATFORMS).optional()`. In the state route, right after the `child` check and before the `off(...)` early returns: `if (platform && platform !== currentPlatform) update child_devices set platform=$2 where id=$1` (use `platformQuery` on `req.query`).
- [ ] **Step 4: Run** the same command, then `npm run lint && npm run typecheck`. Expected: PASS (DB tests skipped without `TEST_DATABASE_URL`).
- [ ] **Step 5: Commit** `feat(quran-lock): remember whether a Child Device is an iPhone`.

### Task 3: iPhone strength, refusal, reset on move or revoke

**Files:**
- Modify: `server/src/quranLock/iphone.ts`, `server/src/quranLock/settingsInput.ts` (`putBody` gains `iosStrength: z.enum(['firm','soft'])`), `server/src/quranLock/routes.ts` (`LockView`, `readView`, PUT), `server/src/child/devices.ts` (`revokeDevices`)
- Test: `server/test/quranLock/iphone.test.ts`, `server/test/quranLock/iphone-routes.test.ts` **(DB)**, `server/test/quranLock/settings.test.ts` (update `GET_KEYS`), `server/test/child/devices.test.ts`

**Interfaces:**
- Consumes: `Platform` (Task 2).
- Produces (`iphone.ts`):
  - `export type Strength = 'firm' | 'soft'`
  - `export function strengthGate(i: { isChildDevice: boolean; devicePlatform: Platform | null }): null | { status: number; code: string; message: string }` → Parent sending a strength: `403 child_device_only`; Child Device whose platform is not `ios`: `409 not_ios_device`; else `null`.
  - `export function enablingGate(i: { devicePlatform: Platform | null; strength: Strength | null }): null | { status: 409; code: 'setup_on_device_required'; message: string }` → refuses only when `devicePlatform === 'ios'` and `strength === null`.
  - `LockView.device` gains `platform: Platform` (`null` in DB → `'android'`); `LockView` gains `iosStrength: Strength | null`.

- [ ] **Step 1: Failing tests.** Pure: the four gate outcomes above plus `enablingGate({devicePlatform:null, strength:null})` → `null` (Android unchanged) and `putBody.parse({iosStrength:'firm'})` ok / `{iosStrength:'x'}` throws. **(DB)** `iphone-routes.test.ts`, fixtures as in `settings.test.ts` (`pairDevice(label)` with `platform:'ios'` in the redeem body, PIN `'246810'`, goal in ayahs, consent confirmed):
  - Parent `PUT {enabled:true, deviceId: iosDevice, acknowledgedPolicy:true}` → 409 `setup_on_device_required`; lock stays off.
  - Child Device `PUT {enabled:true, iosStrength:'soft', lockStartTime:'17:00', acknowledgedPolicy:true, parentPin:'246810'}` → 200; Parent `GET` shows `enabled:true`, `iosStrength:'soft'`, `device.platform:'ios'`, `lockStartTime:'17:00'`.
  - Child Device enabling without `iosStrength` and none stored → 409 `setup_on_device_required`; Child Device without `parentPin` → the existing PIN error (unchanged).
  - Parent `PUT {iosStrength:'soft'}` → 403 `child_device_only`; an Android Child Device sending `iosStrength` → 409 `not_ios_device`.
  - Parent turns off then on again (`deviceId` = same iPhone) → 200, strength kept (remote turn-on works after setup).
  - Parent moves the lock to a second iOS device without strength → 409; to an Android device → 200 and `iosStrength: null`.
  - `revokeDevices` on the iPhone → `quran_lock_settings.ios_strength` is `null` and `device_id` is `null`.
  - `settings.test.ts`: `GET_KEYS` gains `iosStrength`; device object gains `platform`.
- [ ] **Step 2: Run** `cd server && npx vitest run test/quranLock test/child`. Expected: FAIL.
- [ ] **Step 3: Implement.** In PUT: load `ios_strength` with the row; `next.iosStrength`; when `body.iosStrength !== undefined` apply `strengthGate` against the (new or current) device's platform, then set it; when `next.deviceId` changes and the request carries no strength, set `next.iosStrength = null`; when `enabling`, after the device is resolved, apply `enablingGate` with that device's `child_devices.platform` and `next.iosStrength` (refuse with the gate's code). Add the column to the insert/upsert. `readView` selects `ios_strength` and `child_devices.platform`. `revokeDevices` nulls `ios_strength` where it nulls `device_id`.
- [ ] **Step 4: Run** the Step 2 command + `npm run lint && npm run typecheck`. Expected: PASS (DB tests skipped without a database; list them in the commit body if so).
- [ ] **Step 5: Commit** `feat(quran-lock): iPhone strength on the lock settings`.

### Task 4: The phone's state answer and the new tamper type

**Files:**
- Modify: `server/src/quranLock/routes.ts` (`DeviceState`, `TamperType`, `tamperBody`, state route), `server/src/quranLock/alerts.ts` only if it enumerates types
- Test: `server/test/quranLock/state-route.test.ts` **(DB)** (update `STATE_KEYS`), `server/test/quranLock/iphone-routes.test.ts`

**Interfaces:**
- Produces: `DeviceState` gains `lockStartTime: string` (`'HH:MM'`, the configured one; `'16:00'` when off) and `doneToday: boolean` (the `daily_portion_days.completed` flag for the Learner's local date, read whether or not an override is running; `false` when off). `unlockedUntilMs` stays "Parent Override end only". `POST …/quran-lock/tamper` accepts `{type:'screen_time_revoked'}`. This is the contract Phase 4 mocks: `GET /v1/learners/:id/quran-lock/state?platform=ios` → `{enabled, locked, lockFromMs, lockUntilMs, unlockedUntilMs, serverNowMs, allowlist, reason, lockStartTime, doneToday}`.

- [ ] **Step 1: Failing tests.** `STATE_KEYS` gains `doneToday`, `lockStartTime`; test: marking the Daily Portion done (use the existing helper that writes `daily_portion_days`) → `doneToday:true` and, with an override running, `unlockedUntilMs` is the override end while `doneToday` is still true; off answer has `lockStartTime:'16:00'`, `doneToday:false`; `POST tamper {type:'screen_time_revoked'}` → 204 and it appears in the Parent `GET` `tamper` list; first report sends one alert email, a second within 24 h sends none (reuse the mailer fake of the existing tamper test).
- [ ] **Step 2: Run** `npx vitest run test/quranLock`. Expected: FAIL.
- [ ] **Step 3: Implement** the two fields in `DeviceState`/`off()`/the return value (compute `doneToday` from the row already queried; move that query before `goalCompletable` gating); add the type to `TamperType` and the `z.enum`.
- [ ] **Step 4: Run** `npx vitest run test/quranLock test/child` + `npm run lint && npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(quran-lock): lock start time and done-today in the phone's state`.

---

# Phase 2 — Rules, shared cases, Swift

### Task 5: Child-mode rules in TypeScript and the shared cases

**Files:**
- Modify: `mobile/modules/quran-lock/ios/Shared/lock-rules-cases.json`, `mobile/src/features/quranLock/self/rules.ts`
- Test: `mobile/src/features/quranLock/self/__tests__/rules.test.ts`

**Interfaces:**
- Produces (`rules.ts`): `SelfLockState` gains optional `mode?: 'self' | 'child'` (absent = `'self'`), `openUntilMs?: number | null`, `lastSyncMs?: number | null`; `export const FAIL_OPEN_AFTER_MS = 86_400_000`; `export function nextWakeMs(s: SelfLockState, now: Now): number | null` (child mode and `enabled` only: the smallest of `openUntilMs` and `lastSyncMs + FAIL_OPEN_AFTER_MS` that is `> now.ms`, else `null`; `self` → `null`). Case file `expect` gains optional `nextWakeMs: number | null`.
- Child rules: `shouldShield` (child) = `enabled ∧ now.minutes >= startMinutes ∧ doneDate !== now.dateKey ∧ !(openUntilMs > now.ms) ∧ lastSyncMs !== null ∧ now.ms - lastSyncMs < FAIL_OPEN_AFTER_MS`; `earlyUntilMs` is ignored; `unlocksLeft` = 0; `tapEarlyUnlock` returns `{result:'none_left', state}` with the state unchanged.

- [ ] **Step 1: Add the failing cases** to `lock-rules-cases.json` (state includes `"mode":"child"` and the two new fields; keep the 18 existing cases untouched; use `now.ms = 1799996340000` style values and `startMinutes: 960`, `now.minutes: 960` unless stated):
  1. `child: before the Lock Start Time: open`
  2. `child: at the Lock Start Time, synced an hour ago: locked`
  3. `child: Daily Portion done today: open` (`doneDate` = `now.dateKey`)
  4. `child: done yesterday still locks today` (stale-day guard)
  5. `child: Parent Override running: open`, `nextWakeMs` = its end
  6. `child: Parent Override ended exactly now: locked`
  7. `child: never synced: open` (`lastSyncMs: null`), `nextWakeMs: null`
  8. `child: synced 24 h minus 1 ms ago: locked`, `nextWakeMs` = `lastSyncMs + 86400000`
  9. `child: synced exactly 24 h ago: open`
  10. `child: Early unlock tap does nothing` (`tap: {result:'none_left', state: same}`, `unlocksLeft: 0`)
  11. `child: a leftover earlyUntilMs does not open it`
  12. `child: turned off by the Parent: open`, `nextWakeMs: null`
  13. `child: override ends before the 24 h run out: wake is the override end`
  14. `self: ignores openUntilMs and lastSyncMs` (`mode:'self'`, stale `lastSyncMs`, override running → still locked)
- [ ] **Step 2: Run** `cd mobile && npx jest src/features/quranLock/self/__tests__/rules.test.ts`. Expected: FAIL on cases 1–13 (and a TS error for `nextWakeMs`). Extend the test's `it.each` body: when `expect.nextWakeMs !== undefined` assert `nextWakeMs(state, now)`; add `'child mode uses the agreed values'` asserting `FAIL_OPEN_AFTER_MS === 86_400_000`.
- [ ] **Step 3: Implement** in `rules.ts`: branch on `s.mode === 'child'` inside `shouldShield`, `unlocksLeft`, `tapEarlyUnlock`; add `nextWakeMs`. Self branches stay byte-for-byte equivalent.
- [ ] **Step 4: Run** the Step 2 command. Expected: PASS (all 18 old + new cases).
- [ ] **Step 5: Commit** `feat(quran-lock): child-mode lock rules and shared cases`.

### Task 6: The same rules in Swift

**Files:**
- Modify: `mobile/modules/quran-lock/ios/Shared/LockRules.swift`; then run the sync script which rewrites `mobile/targets/QuranLock{Monitor,Shield,ShieldAction}/LockRules.swift`
- Test: `mobile/src/features/quranLock/self/__tests__/swiftCopies.test.ts` (unchanged, must pass); if `mobile/modules/quran-lock/ios` has an XCTest that loads `lock-rules-cases.json`, extend it to read `mode`, `openUntilMs`, `lastSyncMs`, `expect.nextWakeMs`

**Interfaces:**
- Produces (Swift, mirroring Task 5): `SelfLockState` gains `var mode: String` (default `"self"`), `var openUntilMs: <same numeric type as earlyUntilMs>?`, `var lastSyncMs: <same type>?`, all decoded with `decodeIfPresent` so state saved by the shipped Self-lock still loads (add them to `CodingKeys` and to the explicit `encode(to:)`, writing nulls like the others); `LockRules.failOpenAfterMs = 86_400_000`; `static func nextWakeMs(_ s: SelfLockState, _ now: LockNow) -> <type of LockNow.ms>?`; `shouldShield`, `unlocksLeft`, `tapEarlyUnlock` branch on `s.mode == "child"` exactly as Task 5.

- [ ] **Step 1:** Run `cd mobile && npx jest src/features/quranLock/self` — baseline PASS.
- [ ] **Step 2:** Edit `LockRules.swift` as above; keep the self branches textually untouched, add the child branch first with an early return.
- [ ] **Step 3:** `cd mobile && npm run sync:quran-lock-swift`.
- [ ] **Step 4:** Run `npx jest src/features/quranLock/self`. Expected: PASS, including the 3 × 2 copy checks. A failing copy test means the script was not run.
- [ ] **Step 5: Commit** `feat(quran-lock): child-mode rules in the Swift module`. Device-only: it compiles and gives the same answers as the TS cases (Task 22 checklist).

### Task 7: Swift store, module and extensions for child mode; TS wrapper

**Files:**
- Modify: `mobile/modules/quran-lock/ios/Shared/LockStore.swift` (+ sync), `mobile/modules/quran-lock/ios/QuranSelfLockModule.swift`, `mobile/targets/QuranLockShield/ShieldConfigurationExtension.swift`, `mobile/targets/QuranLockShieldAction/ShieldActionExtension.swift`, `mobile/src/native/quranSelfLock.ts`
- Test: `mobile/src/native/__tests__/quranSelfLock.test.ts`

**Interfaces:**
- Produces (TS, `quranSelfLock.ts`):
  - `export type AuthorizationMember = 'individual' | 'child'`
  - `export type AuthorizationResult = ScreenTimeAuthorization | 'cancelled' | 'not_child' | 'conflict'`
  - `SelfLockConfig` gains optional `mode?: 'self' | 'child'`, `openUntilMs?: number | null`, `lastSyncMs?: number | null`, `doneToday?: boolean`; `copy`, `colors`, `notificationsAllowed` become optional (absent = module keeps what is stored; the background task has no theme).
  - `SelfLockNativeState` gains `mode: 'self' | 'child'`, `openUntilMs: number | null`, `lastSyncMs: number | null`, `authorizationMember: AuthorizationMember | null`.
  - `quranSelfLockNative.requestAuthorization(member?: AuthorizationMember): Promise<AuthorizationResult>` (default `'individual'`, so today's callers are unchanged) and `giveBackAuthorization(): Promise<boolean>`.
- Swift contract: `requestAuthorization(member)` calls `AuthorizationCenter.shared.requestAuthorization(for: .individual | .child)`, stores the member that was approved in the App Group (`LockStore`, key `jariya.self.authMember`), maps `FamilyControlsError.invalidAccountType` → `"not_child"`, `.authorizationConflict` → `"conflict"`, user cancel → `"cancelled"`, other errors → `"denied"` (unverified: Spike Q1 may refine); `giveBackAuthorization()` calls `AuthorizationCenter.shared.revokeAuthorization` and clears `authMember`; `configure` accepts the new optional fields, stores `mode/openUntilMs/lastSyncMs`, sets `doneDate` to today's key when `doneToday` is true (never clears an existing today mark), then `scheduleDaily`, `applyShield`, and `LockStore.scheduleWake()` (new: `nextWakeMs` → `scheduleEarlyEnd(untilMs:)` or `stopEarlySchedule` when `nil`; the monitor already re-applies rules when that schedule ends); `state()` returns the new fields; `disable()` / `clearAll()` unchanged. Shield configuration: when `state.mode == "child"` set no `secondaryButtonLabel`. Shield action: secondary button in child mode returns `.close` and changes nothing.

- [ ] **Step 1: Failing TS tests** in `quranSelfLock.test.ts` (mock the native module as that file already does): `requestAuthorization()` with no argument still calls the native function with `'individual'`; `requestAuthorization('child')` passes `'child'` and returns `'not_child'` when the module says so; `giveBackAuthorization()` returns `false` when the module is absent; `configure({enabled:true, startMinutes:960, mode:'child', openUntilMs:null, lastSyncMs:1, doneToday:false})` passes the object through untouched; absent module → every new call is a harmless no-op.
- [ ] **Step 2: Run** `cd mobile && npx jest src/native/__tests__/quranSelfLock.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the TS wrapper changes, then the Swift changes listed in the contract (small, no new files). After any edit to a `Shared/*.swift` file run `npm run sync:quran-lock-swift`.
- [ ] **Step 4: Run** `npx jest src/native src/features/quranLock/self` then `npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(quran-lock): Screen Time module understands the child lock`. Swift is uncompiled here: the commit body lists the Swift files touched.

---

# Phase 3 — Mobile foundations (flag, builds, strings, API types)

### Task 8: The child-lock flag and the Family area in the test build

**Files:**
- Modify: `mobile/src/config.ts`, `mobile/src/features/mvp.ts`, `mobile/app/family/[id].tsx` (line ~236)
- Test: `mobile/src/features/__tests__/mvp.test.ts` (create), `mobile/src/__tests__/config.test.ts` (create if none; otherwise extend)

**Interfaces:**
- Produces: `config.quranLockChildEnabled: boolean` = `process.env.EXPO_PUBLIC_QURAN_LOCK_CHILD === '1'`; `inMvp('family')` and `inMvp('quranLock')` return `true` when `config.quranLockChildEnabled` (all other features unchanged); the Parent's "Quran Lock" row in `app/family/[id].tsx` shows when `(config.quranLockEnabled || config.quranLockChildEnabled) && inMvp('quranLock')`.

- [ ] **Step 1: Failing tests.** `mvp.test.ts`: with the flag off (`jest.isolateModules` + env), `inMvp('family')`, `inMvp('quranLock')`, `inMvp('journey')` are `false`; with `EXPO_PUBLIC_QURAN_LOCK_CHILD='1'` only `family` and `quranLock` become `true` (`journey`, `search`, `algorithmLab` stay `false`). `config.test.ts`: flag parsing for `'1'`, `'0'`, unset; setting only `EXPO_PUBLIC_QURAN_LOCK` leaves the child flag `false`.
- [ ] **Step 2: Run** `cd mobile && npx jest src/features/__tests__/mvp.test.ts src/__tests__/config.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** `mvp.ts` imports `config` (check no import cycle; `config.ts` imports nothing from features).
- [ ] **Step 4: Run** the Step 2 command and `npx jest __tests__/app/family.test.tsx __tests__/app/family-quran-lock.test.tsx`, then `npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(quran-lock): flag for the child lock, and Family in the test build`.

### Task 9: Test-build profiles

**Files:**
- Modify: `mobile/eas.json`, `codemagic.yaml`
- Test: `mobile/src/__tests__/easProfiles.test.ts` (create)

**Interfaces:**
- Produces: EAS profiles `childlock` (`extends: "preview"`, channel `childlock`, env `EXPO_PUBLIC_QURAN_LOCK=1` and `EXPO_PUBLIC_QURAN_LOCK_CHILD=1`) and `testflight-childlock` (`extends: "production"`, same channel and env); Codemagic workflows `ios-childlock` and `ios-childlock-testflight` copied from `ios-selflock` / `ios-selflock-testflight` with the profile names changed. `preview`, `production`, `selflock`, `testflight-selflock` unchanged.

- [ ] **Step 1: Failing test** reading `eas.json`: only the two new profiles set `EXPO_PUBLIC_QURAN_LOCK_CHILD`; neither `production` nor `preview` nor the Self-lock profiles do; both new profiles also set `EXPO_PUBLIC_QURAN_LOCK` to `"1"`.
- [ ] **Step 2: Run** `npx jest src/__tests__/easProfiles.test.ts`. Expected: FAIL.
- [ ] **Step 3: Edit** both files; validate the YAML with `python3 -c "import yaml,sys; yaml.safe_load(open('codemagic.yaml'))"` run from the repo root (the repo's `codemagic.yaml`, not a copy).
- [ ] **Step 4: Run** the test again. Expected: PASS.
- [ ] **Step 5: Commit** `build(ios): TestFlight build profile for the child lock`.

### Task 10: Strings for the child lock and the Parent screen (all keys, once)

**Files:**
- Modify: `shared/strings/en.json`, `ar.json`, `ha.json`, `mobile/src/copy.ts` (shaped entries only), regenerated `mobile/src/i18n/generated/*` (by `npm run gen`)
- Test: `shared/` suite; `mobile/src/__tests__/copy.test.ts` (extend if present) for the shaped entries

This task adds **every** new key the later phases use, so no later phase edits `shared/strings`. Plain strings are read as `copy.<key>`; only keys with parameters, counts or lists need a `shaped` entry in `copy.ts`. Add the keys beside the existing `quranLock…` / `quranSelfLock…` ones (`shared/strings/en.json` ~line 1279–1340). Keep `{…}` placeholders identical in all three languages (the checker enforces it). Lists must have the same length in all languages. Follow the protected-term checker output of `npm run check` (rendering from `shared/strings/protected-terms.json`); do not change `protected-terms.json` unless the checker demands a new term.

**New keys (English text; `(shaped)` = add a `copy.ts` entry):**

Shared by both screens: `quranLockStrengthFirm` "Firm lock"; `quranLockStrengthSoft` "Soft lock"; `quranLockStrengthFirmHint` "A Firm lock can't be removed in iPhone Settings."; `quranLockStrengthSoftHint` "A Soft lock can be removed in iPhone Settings. Jariya will tell you if that happens."; `quranLockTamper.screen_time_revoked` "Screen Time permission was removed" (add to the `quranLockTamper` getter in `copy.ts`); `quranLockSetupOnDevice` "Set this up on your child's iPhone first."

Parent screen (moved from hard-coded English in `mobile/app/family/quran-lock.tsx`; prefix `quranLockParent`): `On` "Quran Lock is on"; `Off` "Quran Lock is off"; `Locking` (shaped, `{device}`) "Locking {device}"; `LockingIphone` (shaped, `{device}`, `{strength}`) "Locking: {device} · {strength}"; `LastCheckin` (shaped, `{time}`) "Last checked in {time}"; `NoCheckin` "Hasn't checked in yet"; `TurnOn` "Turn on Quran Lock"; `TurnOff` "Turn off Quran Lock"; `ChoosePhone` "Choose the phone to lock"; `NoPhone` "No phone is signed in for your child yet."; `Use` (shaped, `{label}`) "Use {label}"; `NotNow` "Not now"; `UnlockTitle` "Unlock for a while"; `Override30` "Unlock for 30 minutes"; `Override60` "Unlock for 1 hour"; `Override120` "Unlock for 2 hours"; `UnlockedUntil` (shaped, `{time}`) "Unlocked until {time}"; `LockAgain` "Lock again"; `StartLabel` "Lock Start Time (24-hour, like 16:00)"; `StartA11y` "Lock Start Time"; `SaveStart` "Save start time"; `AppsTitle` "Apps that stay open"; `Remove` (shaped, `{label}`) "Remove {label}"; `NoApps` "No apps added yet."; `EmailA11y` "Email alerts"; `Recent` "Recent changes on the phone"; `OpenSignIn` "Open Sign in on your child's device"; `Back` "Back" (if the catalog already has a common back label, reuse it and skip this key). New for iPhones: `SetupOnPhoneTitle` (shaped, `{name}`) "Set this up on {name}'s iPhone"; `SetupOnPhoneSteps` (list of 4, shaped via `list("quranLockParentSetupOnPhoneSteps", 4)`) "Open Jariya on the iPhone." / "Tap the profile name, then Quran Lock." / "Type your Parent PIN and follow the steps." / "Come back here to see the lock, change the start time or open apps for a while."; `AppsOnPhone` (shaped, `{name}`) "Apps are chosen on {name}'s iPhone."; `OpenUntil` (shaped, `{time}`) "Open until {time}".

Child's phone (prefix `quranChild`): `Intro` "Quran Lock keeps other apps closed from the Lock Start Time until today's Daily Portion is done. A parent sets it up here."; `ReadOnly` "Ask a parent to type their PIN to change this."; `PinLabel` "Parent PIN"; `Unlock` "Unlock"; `StatusOff` "Quran Lock is off"; `StatusOn` (shaped, `{strength}`) "Quran Lock is on · {strength}"; `SetupTitle` "Set up Quran Lock"; `DisclosureTitle` "Before you turn this on"; `Disclosure` (list of 5, shaped) — the iPhone disclosure naming Screen Time: what is blocked, that Jariya itself is never blocked, that a parent can open apps, what Jariya tells a parent (that the lock is on, when the phone last connected, and if the permission is removed — never which apps or usage), and that it can be turned off with the Parent PIN; `Agree` "I agree"; `PermissionTitle` "Allow Screen Time"; `PermissionBody` "Apple will ask for permission so Jariya can close other apps."; `NotChildTitle` "This isn't a child's Apple account"; `NotChildBody` "A Firm lock needs your child's own Apple account in Family Sharing. You can use a Soft lock instead: your child can switch it off in iPhone Settings, and Jariya will tell you."; `UseSoft` "Use a Soft lock"; `Denied` "Screen Time permission was not given, so Quran Lock stays off."; `Conflict` "Another app already manages Screen Time on this iPhone."; `PickApps` "Choose apps to close"; `ChangeApps` "Change apps"; `NotifyNote` "Allow notifications so the lock screen can open Jariya for you."; `TurnOn` "Turn on Quran Lock"; `TurnOff` "Turn off Quran Lock"; `OpenForTitle` "Open apps for a while"; `RevokedTitle` "Screen Time permission was removed"; `RevokedBody` "Quran Lock can't close apps until it's allowed again."; `Restore` "Allow Screen Time again"; `ShieldTitle` "Quran first"; `ShieldSubtitleLocked` "Read today's Daily Portion to open your apps. A parent can also open them."; `ShieldSubtitleNoNotifications` "Read today's Daily Portion to open your apps. Open Jariya yourself. A parent can also open them."; `ShieldPrimary` "Open Jariya"; `NotifyTitle` "Quran first"; `NotifyBody` "Tap to open Jariya and read today's Daily Portion." The Jariya step (`quranSelfLockJariyaTitle/Body/Retry`) and Lock Start Time stepper (`quranSelfLockStart/Earlier/Later`) are reused as they are.

- [ ] **Step 1: Write a failing check.** Add to `mobile/src/__tests__/copy.test.ts` (create if absent, jest-mock nothing; import `copy` from `../copy`) expectations for three keys of each kind: `copy.quranChildIntro` is a non-empty string, `copy.quranLockParentLocking('Yusuf’s iPhone')` contains `Yusuf’s iPhone`, `copy.quranChildDisclosure.length === 5`, `copy.quranLockTamper.screen_time_revoked` is a non-empty string.
- [ ] **Step 2: Run** `cd mobile && npx jest src/__tests__/copy.test.ts`. Expected: FAIL (undefined).
- [ ] **Step 3: Add the keys** to `en.json`, then `ar.json` and `ha.json` (same keys, same order). Write real Arabic and Hausa; they are **drafts that need a native check before release**: list every new key in the commit body under the line `Needs native check (ar, ha):`. Then `cd shared && npm run gen`, then add the `copy.ts` entries marked (shaped).
- [ ] **Step 4: Run** `cd shared && npm run gen && npm run check && npm test` (Expected: all pass, no stale generated files), then `cd ../mobile && npx jest src/__tests__/copy.test.ts src/i18n && npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(quran-lock): words for the child lock on iPhone` (includes generated files).

### Task 11: Mobile API types for the new server fields

**Files:**
- Modify: `mobile/src/api/quranLock.ts`
- Test: `mobile/src/api/__tests__/quranLock.test.ts` (extend or create)

**Interfaces:**
- Consumes: Task 3/4 server contract.
- Produces: `QuranLock.device` becomes `{ id: string; label: string; platform: 'android' | 'ios' } | null` (missing platform parses to `'android'`); `QuranLock.iosStrength: 'firm' | 'soft' | null` (missing → `null`); `TamperKind` and `TAMPER_KINDS` gain `'screen_time_revoked'`; `QuranLockChanges.iosStrength?: 'firm' | 'soft'`; export `type LockStrength = 'firm' | 'soft'`. `parseQuranLock` still never throws.

- [ ] **Step 1: Failing tests:** an older server answer (no `platform`, no `iosStrength`) parses with `platform:'android'`, `iosStrength:null`; a new answer keeps both; `screen_time_revoked` tamper entries are kept and an unknown type is dropped as today; garbage input still returns the safe default.
- [ ] **Step 2: Run** `npx jest src/api/__tests__/quranLock.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** it again plus `npx jest __tests__/app/family-quran-lock.test.tsx __tests__/app/quran-lock.test.tsx`, then `npm run typecheck && npm run lint`. Expected: PASS (fix fixtures in those tests only by adding the optional fields).
- [ ] **Step 5: Commit** `feat(quran-lock): iPhone fields in the Parent API client`.

---

# Phase 4 — The phone: sync engine and Soft lock flow

### Task 12: Model and sync plan (pure)

**Files:**
- Create: `mobile/src/features/quranLock/child/model.ts`
- Test: `mobile/src/features/quranLock/child/__tests__/model.test.ts`

**Interfaces:**
- Consumes: `TIME_RE` from `mobile/src/api/quranLock.ts`; `ScreenTimeAuthorization` from `mobile/src/native/quranSelfLock.ts`.
- Produces:
  - `export interface ChildLockServerState { enabled: boolean; locked: boolean; lockFromMs: number; lockUntilMs: number; unlockedUntilMs: number | null; serverNowMs: number; reason: 'moved' | null; lockStartTime: string; doneToday: boolean }`
  - `export function parseChildLockState(raw: unknown): ChildLockServerState | null` (never throws; `null` when a required field is missing/wrong, including `lockStartTime` not matching `TIME_RE`)
  - `export function startMinutesOf(hhmm: string): number`
  - `export function localOverrideEndMs(unlockedUntilMs: number | null, serverNowMs: number, localNowMs: number): number | null` = `localNowMs + (unlockedUntilMs - serverNowMs)`, `null` when the input is `null` or the remainder is `<= 0`
  - `export type SyncPlan = { kind: 'let_go' } | { kind: 'off' } | { kind: 'on'; startMinutes: number; openUntilMs: number | null; doneToday: boolean; reportRevoked: boolean }`
  - `export function planChildSync(i: { server: ChildLockServerState; authorization: ScreenTimeAuthorization; nativeDoneToday: boolean; alreadyReportedRevoked: boolean; localNowMs: number }): SyncPlan` — `reason === 'moved'` → `let_go`; `!enabled` → `off`; else `on` with `doneToday = server.doneToday || nativeDoneToday` (optimistic mark survives until the server confirms), `openUntilMs = localOverrideEndMs(...)`, `reportRevoked = authorization !== 'approved' && !alreadyReportedRevoked`.

- [ ] **Step 1: Failing tests:** `parseChildLockState` accepts the Task 4 answer, rejects missing `doneToday`, rejects `lockStartTime:'9:00'`; `startMinutesOf('16:30') === 990`; `localOverrideEndMs(1_000_600, 1_000_000, 50)` → `650` (clock skew: phone 1 h off from server changes nothing), `(null,…)` → `null`, an end in the past → `null`; `planChildSync`: moved → `let_go`; off → `off` even when the permission is revoked (no report); on + `authorization:'denied'` + `alreadyReportedRevoked:false` → `reportRevoked:true`; same with `alreadyReportedRevoked:true` → `false`; native done today but server not → `doneToday:true`.
- [ ] **Step 2: Run** `cd mobile && npx jest src/features/quranLock/child/__tests__/model.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** (pure functions only; no React Native imports).
- [ ] **Step 4: Run** it again. Expected: PASS.
- [ ] **Step 5: Commit** `feat(quran-lock): sync plan for the child lock`.

### Task 13: Bridge, owner key, letting go, done marks

**Files:**
- Create: `mobile/src/features/quranLock/child/bridge.ts`, `mobile/src/native/childLock.ts` (only `isChildLockAvailable()`)
- Modify: `mobile/src/features/quranLock/clearLocal.ts`, `mobile/src/api/queries.ts` (beside the `markSelfLockDone` call and the other one on a fetched completed portion), `mobile/src/features/settings/settingsGroups.ts` (Self-lock row also hidden on a Child Device)
- Test: `mobile/src/features/quranLock/child/__tests__/bridge.test.ts`, extend the existing mark-done test in `mobile/src/api/__tests__/`, `mobile/src/features/settings/__tests__/` row test

**Interfaces:**
- Consumes: Task 7 wrapper (`quranSelfLockNative.clearAll`, `giveBackAuthorization`, `markDoneToday`).
- Produces (`bridge.ts`, kept free of `api/` and `state/` imports like `self/bridge.ts`): `CHILD_LEARNER_KEY = 'jariya.quranLockChild.learner'`, `CHILD_REVOKED_KEY = 'jariya.quranLockChild.revoked-reported'`, `CHILD_TAMPER_KEY = 'jariya.quranLockChild.tamper-pending'`; `childLockLearner(): Promise<string | null>`; `setChildLockLearner(id: string | null): Promise<void>`; `markChildLockDone(learnerId: string, dateKey: string): Promise<void>` (native `markDoneToday(dateKey)` only when `learnerId` is the child-lock Learner; never throws); `clearChildLockLocal(): void` (fire-and-forget: native `clearAll()`, `giveBackAuthorization()`, remove the three keys; never throws). `isChildLockAvailable(): boolean` = iOS ∧ native module present ∧ `config.quranLockChildEnabled`.
- `clearQuranLockLocal()` also calls `clearChildLockLocal()` (sign-out, revoked login, account deletion all go through it via `state/reset.ts`).

- [ ] **Step 1: Failing tests:** `markChildLockDone` calls `markDoneToday('2026-12-20')` for the stored learner, does nothing for another learner or when no learner is stored, swallows native errors; `clearChildLockLocal` calls `clearAll` and `giveBackAuthorization` and removes the keys, and never throws when the native module is missing; `clearQuranLockLocal()` triggers it (spy); `isChildLockAvailable()` is false on Android, without the flag, and without the module; the mark-done mutation calls both `markSelfLockDone` and `markChildLockDone` when `remaining === 0`; the Settings Self-lock row is hidden when `useChildDevice` has a learner.
- [ ] **Step 2: Run** `npx jest src/features/quranLock src/api src/features/settings src/state`. Expected: FAIL for the new tests.
- [ ] **Step 3: Implement.** In `queries.ts` add the `markChildLockDone` call with the same arguments as `markSelfLockDone`.
- [ ] **Step 4: Run** the Step 2 command, then `npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(quran-lock): letting go and done marks for the child lock`.

### Task 14: Sync, hooks, exclusivity, platform at pairing

**Files:**
- Create: `mobile/src/features/quranLock/child/syncChild.ts`, `mobile/src/features/quranLock/child/useChildLockSync.ts`
- Modify: `mobile/src/features/quranLock/backgroundTask.ts`, `mobile/src/features/quranLock/useQuranLockSync.ts` (return early on iOS), `mobile/src/features/quranLock/self/useSelfLockSync.ts` (return early when `useChildDevice` has a learner), `mobile/src/api/childSession.ts` (`adopt` clears the Self-lock; redeem/login bodies add `platform: 'ios'` on iOS only), `mobile/app/_layout.tsx` (mount `useChildLockSync()` beside `useQuranLockSync()`)
- Test: `mobile/src/features/quranLock/child/__tests__/syncChild.test.ts`, `…/useChildLockSync.test.tsx`, extend `mobile/src/features/quranLock/__tests__` (Android sync unchanged), `mobile/src/api/__tests__/childSession.test.ts`

**Interfaces:**
- Consumes: Tasks 7, 12, 13; existing `drainOutbox`/`currentUserId` (`mobile/src/sync/`), `api`/`ApiError` (`mobile/src/api/client`).
- Produces:
  - `export interface Appearance { copy: SelfLockConfig['copy']; colors: SelfLockConfig['colors']; notificationsAllowed: boolean }`
  - `export async function syncChildLock(learnerId: string, opts?: { appearance?: Appearance; now?: () => number }): Promise<'on' | 'off' | 'let_go' | 'offline'>`: drain the outbox; `GET /v1/learners/${learnerId}/quran-lock/state?platform=ios`; network failure → `'offline'` and **no** native call (so `lastSyncMs` is not refreshed and the 24 h run out); `ApiError` 401/403 or `reason:'moved'` → `clearChildLockLocal()` → `'let_go'`; otherwise `planChildSync` (reading `quranSelfLockNative.state()` for `authorization`/`doneToday`, `CHILD_REVOKED_KEY` for `alreadyReportedRevoked`) then `configure({mode:'child', enabled, startMinutes, openUntilMs, lastSyncMs: now(), doneToday, ...appearance})` (`off` → `enabled:false`); when `reportRevoked` POST `/v1/learners/${learnerId}/quran-lock/tamper {type:'screen_time_revoked'}` (queue in `CHILD_TAMPER_KEY` on failure, retried on the next sync; set `CHILD_REVOKED_KEY` after a successful report; clear it when the authorization is approved again).
  - `export function useChildLockSync(): void`: when `isChildLockAvailable()` and `childLockLearner()` resolves: register the background task, sync at mount, on every `AppState` `active`, passing `appearance` built from `shieldCopy`-style child copy (`copy.quranChildShield*`, `copy.quranChildNotify*`, colors via the same `#RRGGBB` rule as `self/useSelfLock.ts`'s `shieldColors`; reuse that function, do not copy it).
  - Background task: when `Platform.OS === 'ios'` the task body calls `childLockLearner()` then `syncChildLock(id)` (no appearance: the module keeps what is stored); Android branch is the existing code, untouched.
  - `childSession.ts`: `adopt()` first calls `clearSelfLockLocal()` (rule: one lock per phone), request bodies carry `platform: 'ios'` only when `Platform.OS === 'ios'` (Android bodies stay byte-identical).

- [ ] **Step 1: Failing tests** (mock `api`, the native module, AsyncStorage as `useSelfLockSync.test.tsx` does): enabled answer → `configure` called once with `mode:'child'`, `startMinutes:960`, `lastSyncMs` = injected `now()`, `openUntilMs` from the server remainder; `enabled:false` → `configure({… enabled:false})` and the app choice is not cleared (`clearAll` not called); `reason:'moved'` and a 401 → `clearAll` + `giveBackAuthorization` called, `'let_go'`; fetch rejects with a network error → `'offline'`, `configure` not called; revoked authorization → one tamper POST, the second sync does not POST again, and after the authorization returns to `approved` a later revoke POSTs again; a failed tamper POST is queued then sent on the next sync; the outbox is drained before the GET. `useChildLockSync`: does nothing on Android or without a stored learner; syncs on mount and on `active`. `useQuranLockSync` and `useSelfLockSync` do nothing in the cases stated. `adopt()` calls `clearSelfLockLocal` before storing the child (spy order) and sends `platform:'ios'` only on iOS (`Platform.OS` mocked both ways); **Review Focus 5**: signing in as child with a Self-lock on leaves no Self-lock owner key behind.
- [ ] **Step 2: Run** `npx jest src/features/quranLock src/api/__tests__/childSession.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the Step 2 command, then `npm run typecheck && npm run lint`. Expected: PASS, and the unchanged Android tests still pass.
- [ ] **Step 5: Commit** `feat(quran-lock): the child's iPhone syncs the Parent's rules`.

### Task 15: Setup flow hook (Soft lock path)

**Files:**
- Create: `mobile/src/features/quranLock/child/strength.ts`, `mobile/src/features/quranLock/child/useChildLockSetup.ts`
- Test: `mobile/src/features/quranLock/child/__tests__/useChildLockSetup.test.tsx`

**Interfaces:**
- Consumes: Tasks 7, 11, 13, 14; `useUpdateQuranLock(learnerId)` (`mobile/src/api/quranLock.ts`); `ensureNotificationPermission` (`mobile/src/notifications/permission`); `clampStart`, `START_STEP_MINUTES`, `LATEST_START_MINUTES`, `DEFAULT_START_MINUTES` from `self/useSelfLock.ts` (default for the child flow is **960** = 16:00, pass it explicitly).
- Produces (`strength.ts`): `export const FIRM_LOCK_ENABLED = false` (Task 20 flips it after the spike) and `export async function requestStrength(firm: boolean): Promise<{ strength: 'firm' | 'soft' } | { problem: 'not_child' | 'denied' | 'cancelled' | 'conflict' }>`: with `firm === false` it asks `'individual'` and returns `soft` on `approved`; the firm branch is added in Task 20.
- Produces (hook): `useChildLockSetup(learnerId: string, opts?: { firm?: boolean }): { step: SetupStep; strength: 'firm' | 'soft' | null; startMinutes: number; error: 'needs_pin' | 'denied' | 'cancelled' | 'conflict' | 'jariya' | 'goal' | 'consent' | 'generic' | null; busy: boolean; begin(pin: string): void; agree(): void; askPermission(): Promise<void>; chooseApps(): Promise<void>; chooseJariya(): Promise<void>; setStart(minutes: number): void; finish(): Promise<void>; cancel(): Promise<void> }` with `type SetupStep = 'pin' | 'disclosure' | 'permission' | 'apps' | 'jariya' | 'start' | 'saving' | 'done'`. The Parent PIN stays in hook state only.
- Order: `pin` → `disclosure` (`agree`) → `permission` (`askPermission`: `requestStrength(opts.firm ?? FIRM_LOCK_ENABLED)`; on `denied|cancelled|conflict` stay with `error`) → `apps` (`pickApps`, same call as `useSelfLock.chooseApps`) → `jariya` (`pickJariya` must return true, else `error:'jariya'`; then notifications `ensureNotificationPermission({ask:true})`, optional) → `start` → `finish`: `PUT {enabled:true, lockStartTime:'HH:MM', iosStrength: strength, acknowledgedPolicy:true, parentPin}` then `setChildLockLearner(learnerId)` then `syncChildLock(learnerId, {appearance})`. A refused PUT maps `daily_goal_required→goal`, `consent_required→consent`, `wrong_pin|locked|429→` back to `pin` with the PIN cleared; **any failure after permission was granted calls `quranSelfLockNative.clearAll()` + `giveBackAuthorization()`** so a half-finished setup blocks nothing.

- [ ] **Step 1: Failing tests** (mock native, `api`, notification permission): the order above with call-order assertions; `denied` stays on `permission` with `error:'denied'`; Jariya not picked → `error:'jariya'`, no PUT; PUT body is exactly `{enabled:true, lockStartTime:'16:00', iosStrength:'soft', acknowledgedPolicy:true, parentPin:'246810'}`; PUT 409 `daily_goal_required` → `error:'goal'` and native cleanup called; wrong PIN returns to `pin`; the PIN is not written to AsyncStorage (spy); `cancel()` cleans up native.
- [ ] **Step 2: Run** `npx jest src/features/quranLock/child/__tests__/useChildLockSetup.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** it again, then `npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(quran-lock): setup flow for the child's iPhone (Soft lock)`.

### Task 16: The child's Quran Lock screen on iPhone

**Files:**
- Create: `mobile/src/features/quranLock/child/ChildLockScreen.tsx`
- Modify: `mobile/app/quran-lock.tsx` (default export), `mobile/app/child-menu.tsx` (link row condition)
- Test: `mobile/__tests__/app/quran-lock-child.test.tsx`; existing `quran-lock.test.tsx` and `child-menu.test.tsx` must pass unchanged

**Interfaces:**
- Consumes: Tasks 10–15; Sand components used by `app/quran-lock.tsx` (`LargeTitle`, `Glass`, `AccessibleText`, `useJariya`).
- Produces: `export default function ChildLockScreen()`. `app/quran-lock.tsx`'s default export becomes `Platform.OS === 'ios' && config.quranLockChildEnabled ? <ChildLockScreen /> : <QuranLockScreen />` (the Android component is renamed from the old default export, otherwise untouched). `child-menu.tsx` shows the "Quran Lock" link when `isChildDevice && (config.quranLockEnabled || config.quranLockChildEnabled)`.
- Screen states: **not set up** (server view `enabled === false` and no native selection): intro (`quranChildIntro`) + "Set up Quran Lock" starting the setup steps (PIN field, disclosure list, permission, picker buttons, start stepper, finish) driven by `useChildLockSetup`. **Set up**: read-only until the Parent PIN is typed (as the Android screen): shows `quranChildStatusOn/Off` with the strength, last native state. With PIN: Turn off / Turn on (`PUT {enabled, parentPin}`, strength never resent), Lock Start Time stepper (`PUT {lockStartTime, parentPin}`), Change apps (`pickApps` then `configure` re-send via `syncChildLock`), Parent Override buttons (`POST …/quran-lock/override {minutes, parentPin}` for 30/60/120 using `quranLockParentOverride*`) then `syncChildLock` so it applies at once. **Permission removed** (`state().authorization !== 'approved'` while the lock is on): banner `quranChildRevokedTitle/Body` and `quranChildRestore` calling `requestAuthorization(state.authorizationMember ?? 'individual')`. After every change call `syncChildLock(learnerId, {appearance})`. The screen offers no Early unlock anywhere. All text from `copy`.

- [ ] **Step 1: Failing tests** (pattern of `quran-lock.test.tsx`; mock `Platform.OS = 'ios'`, flag on, native, `api`): not-set-up shows the setup start; set-up shows controls only after a PIN is typed (no PUT before); turning off sends `{enabled:false, parentPin}`; wrong PIN (`wrong_pin`) re-locks the controls; override 30 sends `{minutes:30, parentPin}` and triggers a sync; revoked authorization shows the banner and the restore button calls `requestAuthorization`; there is no text matching `/early/i`; on Android (`Platform.OS='android'`) the old screen renders (existing test file covers it).
- [ ] **Step 2: Run** `npx jest __tests__/app/quran-lock-child.test.tsx __tests__/app/quran-lock.test.tsx __tests__/app/child-menu.test.tsx`. Expected: FAIL for the new file.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the Step 2 command, then `npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(quran-lock): Quran Lock screen on the child's iPhone`.

---

# Phase 5 — The Parent's screen

### Task 17: Move the Parent screen's English into the catalog

**Files:**
- Modify: `mobile/app/family/quran-lock.tsx`
- Test: `mobile/__tests__/app/family-quran-lock.test.tsx` (existing assertions must keep passing, unchanged text)

**Interfaces:**
- Consumes: the `quranLockParent*` keys from Task 10.

- [ ] **Step 1: Failing test:** add one test asserting the screen renders text from `copy` (render, then `getByText(copy.quranLockParentOff)`, and the three override buttons by `copy.quranLockParentOverride30/60/120`), and a source guard: `readFileSync('app/family/quran-lock.tsx','utf8')` contains none of the old literals `'Unlock for 30 minutes'`, `"Turn on Quran Lock"`, `'Save start time'`, `'No apps added yet.'`.
- [ ] **Step 2: Run** `npx jest __tests__/app/family-quran-lock.test.tsx`. Expected: FAIL on the guard.
- [ ] **Step 3: Replace** every hard-coded English string in the file with `copy.quranLockParent…` (templates through the shaped functions; the 12-hour `clock`/`dayAndClock` helpers stay as they are).
- [ ] **Step 4: Run** it again, then `npm run typecheck && npm run lint`. Expected: PASS (existing assertions on the English text still hold because the catalog text is identical).
- [ ] **Step 5: Commit** `refactor(quran-lock): Parent screen words come from the catalog`.

### Task 18: The Parent's screen learns iPhones

**Files:**
- Modify: `mobile/app/family/quran-lock.tsx`
- Test: `mobile/__tests__/app/family-quran-lock.test.tsx`

**Interfaces:**
- Consumes: `QuranLock.device.platform`, `QuranLock.iosStrength` (Task 11); `ApiError.code === 'setup_on_device_required'` → `copy.quranLockSetupOnDevice`.
- Behaviour (Android devices render exactly as today; "iPhone" = `data.device?.platform === 'ios'` when enabled, or the chosen phone's platform when choosing — extend `useChildDevices` result only if it already carries a platform, otherwise fetch from `data.device`; if the device list cannot say, the server's `setup_on_device_required` refusal is the guard):
  - Enabled on an iPhone: status line `copy.quranLockParentLockingIphone(device.label, strengthLabel)`, the strength hint (`quranLockStrengthFirmHint`/`SoftHint`), no "Apps that stay open" card; instead one note `copy.quranLockParentAppsOnPhone(name)`; Parent Override buttons and "Open until {time}" + "Lock again" as today; Lock Start Time and email alerts as today; tamper list shows the new type through `copy.quranLockTamper`.
  - Not enabled and the picked phone is an iPhone with no strength set: replace "Turn on Quran Lock" with the "Set this up on {name}'s iPhone" card (`quranLockParentSetupOnPhoneTitle` + the four steps) and no turn-on button; if `iosStrength` is already set (was set up, turned off) the normal turn-on works and sends no strength.
  - `friendly()` maps `setup_on_device_required` to `copy.quranLockSetupOnDevice`.

- [ ] **Step 1: Failing tests** (extend the VIEW fixture with `device:{…, platform:'ios'}`, `iosStrength:'firm'|'soft'|null`): enabled iPhone shows `Locking: … · Firm lock` and no app list or "Remove" buttons; override buttons still PUT/POST as for Android; enabled Android view is unchanged (snapshot-free assertions on the old texts); iPhone with `iosStrength:null` and lock off shows the setup-on-phone card and **no** turn-on button; iPhone with strength set and lock off turns on with `{enabled:true, deviceId, acknowledgedPolicy:true}` and no `iosStrength`; a 409 `setup_on_device_required` response shows `quranLockSetupOnDevice`; a `screen_time_revoked` tamper entry renders its text.
- [ ] **Step 2: Run** `npx jest __tests__/app/family-quran-lock.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** it again, then `npx jest __tests__/app/family.test.tsx` and `npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(quran-lock): the Parent sees and steers a child's iPhone lock`.

---

# Phase 6 — Spike screen and Firm lock

### Task 19: Hidden spike screen in the same test build

**Files:**
- Create: `mobile/app/quran-lock-spike.tsx`, `mobile/src/features/quranLock/child/spike.ts`
- Modify: `mobile/src/features/quranLock/backgroundTask.ts` (iOS + `config.quranLockChildEnabled`: append `Date.now()` to AsyncStorage `jariya.quranLockSpike.bgRuns`, cap 200, before the normal work), `mobile/app/child-menu.tsx` and the Settings list (`settingsGroups.ts`): one extra row "Quran Lock tests" (plain English, flag-gated) to the spike route; route is also reachable by `jariya://quran-lock-spike`
- Test: `mobile/src/features/quranLock/child/__tests__/spike.test.ts`, `mobile/__tests__/app/quran-lock-spike.test.tsx`

**Interfaces:**
- Produces (`spike.ts`, pure): `export function formatRunLog(runs: number[]): string[]` (one line per run, time and gap since the previous run, newest last) and `export const SPIKE_LOG_KEY = 'jariya.quranLockSpike.log'`; `appendLog(line: string): Promise<void>` (cap 200 lines).
- Screen: not shown unless `config.quranLockChildEnabled` (otherwise `router.replace('/today')`). One button per spike question, each appends a timestamped result line and shows the whole log in selectable text: **Q1** "Ask as child account" / "Ask as adult account" (`requestAuthorization('child'|'individual')`, show the returned value and `authorizationStatus()`); **Q2** "Open app picker" (`pickApps`, show counts, note whether the list was empty); **Q3** "Block my picks now" (`configure` in child mode with `startMinutes` = now−1, `lastSyncMs` = now, no override) + "Stop blocking" (`configure` enabled false) — tester then checks shield, button and Open Jariya by hand; **Q4** "Read permission now" (`authorizationStatus()` + `state()`), used before and after a parent removes the permission or tries to delete Jariya; **Q5** "Give permission back" (`giveBackAuthorization()`); **Q6** "Start background log" (`registerQuranLockTask()`) and the list of run times with gaps. English text stays hard-coded here (internal, flag-gated; Global Constraints).

- [ ] **Step 1: Failing tests:** `formatRunLog([1000, 61000, 3661000])` returns three lines with gaps `0s`, `1m`, `1h 0m` style (assert the gap tokens only); `appendLog` caps at 200; the screen redirects when the flag is off; with the flag on each button calls its native function (mock) and adds a log line; the background task records a run only on iOS with the flag on and never on Android (extend the existing task test).
- [ ] **Step 2: Run** `npx jest src/features/quranLock/child/__tests__/spike.test.ts __tests__/app/quran-lock-spike.test.tsx src/features/quranLock/__tests__`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the Step 2 command, then `npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(quran-lock): hidden spike screen for the Screen Time questions`.

### Task 20: Firm lock wiring (finish after the spike)

> **Do the code now, flip the switch later.** Everything below is built and tested with the flag off; set `FIRM_LOCK_ENABLED = true` only after the founder has run the spike on a second iPhone and answered Q1, Q2, Q4, Q5 (spec "Spike"). If Q2 fails (the app picker is empty under a child-authorised phone) do **not** flip it; open a founder-decision note for approach C and ship Soft lock alone.

**Files:**
- Modify: `mobile/src/features/quranLock/child/strength.ts`, `mobile/src/features/quranLock/child/useChildLockSetup.ts`, `mobile/src/features/quranLock/child/ChildLockScreen.tsx`
- Test: `mobile/src/features/quranLock/child/__tests__/useChildLockSetup.test.tsx`, `mobile/__tests__/app/quran-lock-child.test.tsx`

**Interfaces:**
- `requestStrength(firm: true)`: `requestAuthorization('child')`; `approved` → `{strength:'firm'}`; `not_child` → `{problem:'not_child'}`; `denied|cancelled|conflict` → the same problem. Hook: on `not_child` it sets `step:'permission'` with `notChild: true`; `chooseSoft()` then asks `'individual'` and continues as Soft; the screen shows `quranChildNotChildTitle/Body` and the `quranChildUseSoft` button. Restore after a removed permission uses `state().authorizationMember`.

- [ ] **Step 1: Failing tests** with `opts.firm = true` (independent of the constant): approved child permission → `strength:'firm'` and the PUT carries `iosStrength:'firm'`; `not_child` shows the explanation and no PUT; `chooseSoft` completes as `soft`; with `opts.firm` unset the default follows `FIRM_LOCK_ENABLED`; a test asserts the default setup (constant as committed) asks `'individual'`.
- [ ] **Step 2: Run** `npx jest src/features/quranLock/child __tests__/app/quran-lock-child.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** it again, then `npm run typecheck && npm run lint`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(quran-lock): Firm lock path, switched off until the spike answers`. When flipping later: change the constant, update the "default asks individual" test, commit `feat(quran-lock): turn on the Firm lock`.

---

# Phase 7 — Docs

### Task 21: ADR 0027

**Files:** Create `docs/adr/0027-quran-lock-child-lock-on-iphone.md` (format of 0026: Date 2026-12-20, Status accepted, Context, Decision, Consequences).

- [ ] **Step 1: Write it.** Decisions to record, each with its reason: Firm lock `.child` and Soft lock `.individual` + Parent PIN, strength always shown to the Parent; the phone decides from a copy of the server's rules (server keeps Parent rules and "done"); platform and strength stored server-side; `setup_on_device_required`; fail open after 24 h without a sync, scheduled wake; no Early unlock on a Child Device; `screen_time_revoked` report and email; one lock per phone; letting go; same consent version `2026-11-quran-lock`; flag `EXPO_PUBLIC_QURAN_LOCK_CHILD` and Family revealed only in the test build; rejected alternatives (server-driven push, Parent picks apps on their own iPhone = approach C, a second Swift module). State that it **departs from ADR 0001's addendum of 2026-11-23** (which kept parent mode Android-only) and from ADR 0026's "parent mode later". List follow-ups: native check of ar/ha strings (keys from Task 10), founder approval of the iPhone disclosure text, push for Parent Override (foundation decision), Spike answers.
- [ ] **Step 2: Add** a one-line "Superseded in part by 0027" note at the top of the 2026-11-23 addendum in `docs/adr/0001-quran-lock-enforcement.md` and a pointer line in `docs/adr/0026-quran-lock-self-lock-on-iphone.md`.
- [ ] **Step 3: Verify** `grep -n "0027" docs/adr/0001-quran-lock-enforcement.md docs/adr/0026-quran-lock-self-lock-on-iphone.md` finds both. **Commit** `docs(quran-lock): ADR 0027, the child lock on iPhone`.

### Task 22: CONTEXT.md terms

**Files:** Modify `CONTEXT.md` (Quran Lock block ~lines 68–110).

- [ ] **Step 1: Edit.** Update the **Quran Lock** entry (kinds: Child Device set up by the Parent on Android or iPhone, or a Self-lock). Add, in the same format as **Self-lock**: **Firm lock** — "A Quran Lock on a child's iPhone set up through Apple's Family Sharing child permission (`.child`): the child cannot remove it in iPhone Settings. _Avoid_: strict lock, hard lock." and **Soft lock** — "A Quran Lock on a child's iPhone set up with a Parent PIN but without Family Sharing (`.individual`): the child can remove it in iPhone Settings; Jariya then tells the Parent. _Avoid_: weak lock, light lock." Note in **Parent Override** that on iPhone it reaches the child's phone at its next sync (or at once when given on that phone with the Parent PIN), and in **Early unlock** that it does not exist on a Child Device.
- [ ] **Step 2: Verify** `grep -n "Firm lock\|Soft lock" CONTEXT.md` shows both entries. **Commit** `docs(quran-lock): Firm lock and Soft lock in the glossary`.

### Task 23: Privacy policy and the device checklist

**Files:** Modify `docs/PRIVACY.md` (new section after "Quran Lock (optional, Android)" at ~line 76).

- [ ] **Step 1: Write** "Quran Lock on iPhone (optional)": a Self-lock stays on the phone and sends nothing; a lock set up by a Parent on a child's iPhone stores on our server only the phone type (iPhone or Android), the lock's strength (Firm or Soft), the Lock Start Time, Parent Override times, when the phone last connected, and reports that Screen Time permission was removed; it **never** stores which apps were chosen, app names or any usage; the choice of apps and Apple's tokens stay on the phone; the Parent receives at most one alert email per 24 hours; everything is deleted with the child's profile; the Parent can turn it off at any time.
- [ ] **Step 2: Verify** `grep -n "iPhone" docs/PRIVACY.md` shows the new section and the heading order is intact. **Commit** `docs(quran-lock): privacy policy for the iPhone lock`.

---

## Self-review (done)

- **Spec coverage:** two strengths and setup order → Tasks 15, 16, 20; Parent screen → 17, 18; phone rules (copy, sync, window, done, override from server clock, fail open, revoked report, off by Parent, letting go, Jariya never blocked, one lock per phone) → 5–7, 12–14; server (platform, strength, refusal code, state fields, tamper type, tests incl. DB) → 1–4; flag and Family reveal → 8, 9; strings incl. moving English → 10, 17; docs (ADR, CONTEXT, PRIVACY) → 21–23; spike → 19; Order (device-independent first, spike in the same build, Firm separated) → phase table and Task 20. Not covered by design choice: push for Parent Override, approach C.
- **Type consistency:** `Strength`/`LockStrength` (`'firm'|'soft'`), `Platform`, `SelfLockConfig` optional child fields, `ChildLockServerState`, `SyncPlan`, `AuthorizationResult` are defined once (Tasks 3, 2, 7, 11–12) and used by name later; the sync function is always `syncChildLock`, the learner key helpers `childLockLearner`/`setChildLockLearner`.
- **Review Focus lines** each map to tests: 1 → Tasks 5, 12; 2 → 3, 12, 13; 3 → 5; 4 → 3; 5 → 14.

## What can only be checked on a device (copy into the PR description)

Needs a second iPhone signed in with a child Apple account in Family Sharing, added to the `childlock` TestFlight build (founder action; Apple Family Controls entitlement already granted for the four bundle IDs), plus the Self-lock checklist (`docs/superpowers/plans/2026-12-19-quran-lock-iphone.md` Task 8) in the same build:
- [ ] Swift compiles; the 4 targets build; `LockRules.swift` gives the same answers as `lock-rules-cases.json` (XCTest if present).
- [ ] Spike Q1–Q6 answers (Task 19), written into the ADR 0027 follow-ups.
- [ ] Soft lock end to end: pair → profile → Quran Lock → PIN → disclosure → Screen Time prompt → pick apps → Jariya → Lock Start Time; apps shielded at the minute, Jariya never blocked, shield has one button "Open Jariya" → notification → Today; reading the Daily Portion opens everything at once, online and offline.
- [ ] Parent Override from the Parent's phone applies at the child's next Jariya open; given on the child's phone with the PIN applies at once; "Lock again" travels; the scheduled wake ends an override and the 24 h silence (or, if wake fails: ends at next open and the daily schedule re-checks).
- [ ] Removing the permission in iPhone Settings (Soft) → Parent sees "Screen Time permission was removed" and gets one email; the child's screen shows the restore button and restoring works.
- [ ] Parent turns the lock off → blocking stops at next sync, app choice kept, Parent turns it on again remotely; sign-out, revoked device and moved lock clear blocking and give the permission back.
- [ ] Firm lock (only after the spike): approval on the child account, child cannot remove it in Settings, `not_child` explanation on an adult account, restore flow; Soft fallback offered.
- [ ] Clock change and timezone mismatch behave as the spec's limits describe; one lock per phone (signing in as child on a Self-lock phone clears it).
- [ ] ar/ha strings read by a native speaker; founder approves the iPhone disclosure text.
