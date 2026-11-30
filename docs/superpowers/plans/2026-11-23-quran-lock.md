# Quran Lock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Parent can turn on Quran Lock for one Learner: from the Lock Start Time each day, apps on that Learner's Child Device (Android) are blocked, except the Allowlist, until the Learner finishes today's Daily Portion.

**Architecture:** The server decides (settings, today's lock window, completion, overrides, tamper log). The Child Device enforces: an Android Expo local module runs a `specialUse` foreground service that polls Usage Access and draws an overlay for non-allowlisted apps. JS fetches server state on app open and from a periodic background task, then hands the native module a small cached config so enforcement keeps working offline. Bypass prevention is out of scope (user, m00236): we detect and report tampering only.

**Tech Stack:** Fastify 5 / TypeScript / Postgres (server, vitest); Expo SDK 58 / RN 0.88 / TanStack Query / zustand (mobile, jest-expo); Kotlin (Expo local module + config plugin); `expo-background-task` for periodic polling (add dependency).

**Spec:** `docs/adr/0001-quran-lock-enforcement.md`, `CONTEXT.md` (terms), `docs/quran-lock-android-spikes.md` (Android constraints). Product decisions are in the ADR and this plan's Global Constraints.

## Global Constraints

- Quran Lock is opt-in, off by default, per Learner. Android first. iOS is a later plan (Family Controls entitlement).
- Server never stores app names or usage of blocked apps. Stored: lock state, Lock Start Time, Allowlist additions (parent-chosen `{package, label}`), device id, last check-in, override log, tamper type. A server test enforces this.
- No tracking SDKs. No FCM/APNs: the device polls.
- The day boundary and "completed today" use `daily_portion_settings.timezone` (the same timezone the existing `POST /v1/learners/:id/daily-portion/done` uses), so the lock and the Daily Portion can never disagree. This replaces the earlier idea of a new `learners.timezone` column.
- Completion is `daily_portion_days.completed` for the Learner's local date. Reuse the existing done route; add nothing to it.
- One lock device per Learner. Enabling on another device moves the lock and the old device is told `reason: "moved"`.
- Parent PIN is verified server-side, online only. It gates, on a Child Device: enable/disable, Lock Start Time, Allowlist changes, override. A signed-in Parent on their own phone needs no PIN. PIN failures share the existing `parent:<accountId>` lock-out key (`MAX_FAILED_TRIES = 5`, `LOCK_MINUTES = 15` in `server/src/child/devices.ts`).
- Enabling requires: confirmed parental consent (existing `hasConsent`), a Parent PIN set, an active Child Device of that Learner, a Daily Portion set up with `unit` of `ayahs` or `pages` (the done route rejects `minutes`), and `acknowledgedPolicy: true`, recorded with `config.PRIVACY_POLICY_VERSION`.
- Offline: completing the last ayah unlocks locally until local midnight; the next server fetch (after the outbox drains) is authoritative. If the device has had no successful check-in for 24 hours (`FAIL_OPEN_AFTER_MS = 86_400_000`) it stops enforcing, and the Parent sees `stale: true`.
- Tamper alerts: always in the Parent's Family screen; email is optional, default off, at most one email per Learner per 24 hours.
- Lock screen wording is calm, never names the blocked app, no shaming. The button reads "Start today's daily goal" (user-facing text says "daily goal", never "Daily Portion": `mobile/src/__tests__/copy.test.ts`).
- Lock overlay is an overlay window (`TYPE_APPLICATION_OVERLAY`), not an activity launched from the service. Foreground service type is `specialUse`; do not use `dataSync`.
- Server test conventions: DB tests use `describe.skipIf(!TEST_DATABASE_URL)` (see `server/test/child/childLogin.test.ts`). **There is no Postgres in the current environment, so DB tests are written but cannot be run here; pure-logic tests must carry as much as possible.** Say so in every report instead of claiming they pass.
- Baselines to keep: server `npx tsc --noEmit` clean, vitest 36 files passed | 15 skipped; mobile `npx tsc --noEmit` clean, jest 8 failed suites / 16 failed tests (pre-existing; do not add to them).

## Review Focus

1. **Midnight rollover:** finishing yesterday's portion must not unlock today; the lock window ends at local midnight and returns at Lock Start Time the next day (Task 1).
2. **Uncompletable goal:** no Daily Portion, or `unit = 'minutes'` (the done route rejects it), must never produce a permanent lock. Enable is refused, and if the unit later changes to minutes the state returns `locked: false` (Tasks 1, 3).
3. **PIN edge cases:** no Parent PIN set; wrong PIN lock-out after 5 tries blocks both sign-out and lock edits; a Child Device calling without a PIN is refused (Task 3).
4. **Revoked or moved device:** a revoked device gets 401 and its lock goes inert; the Parent view shows no lock device; a moved device gets `enabled: false, reason: "moved"` (Tasks 3, 4, 5).
5. **Override and 24-hour fail-open boundaries:** override expiry exactly at `expiresAt`; stale flag exactly at 24 hours; override cap 240 minutes (Tasks 1, 4).

---

## File Structure

| File | Responsibility |
|---|---|
| `supabase/migrations/20261127000001_quran_lock.sql` | Tables `quran_lock_settings`, `quran_lock_overrides`, `quran_lock_tamper` |
| `server/src/quranLock/state.ts` | Pure `computeLockState` (no DB) |
| `server/src/child/parentPin.ts` | Shared `verifyParentPin` (extracted from sign-out) |
| `server/src/quranLock/routes.ts` | Parent + device routes, tamper email |
| `mobile/src/api/quranLock.ts` | Query hooks and types |
| `mobile/src/native/quranLock.ts` | Typed wrapper of the native module (jest-mockable) |
| `mobile/src/features/quranLock/sync.ts` | Server state → native config; tamper flush; local unlock |
| `mobile/modules/quran-lock/` | Kotlin module, service, overlay, config plugin |
| `mobile/app/quran-lock.tsx` | Child Device screen (permissions, PIN-gated settings) |
| `mobile/app/family/quran-lock.tsx` | Parent screen |

---

### Task 1: Schema and pure lock-state computation

**Files:**
- Create: `supabase/migrations/20261127000001_quran_lock.sql`
- Create: `server/src/quranLock/state.ts`
- Test: `server/test/quranLock/state.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const MAX_OVERRIDE_MINUTES = 240;
  export const FAIL_OPEN_AFTER_MS = 86_400_000;
  export interface LockInputs {
    enabled: boolean;
    lockStartTime: string;          // 'HH:MM', local to `timezone`
    timezone: string;               // IANA, from daily_portion_settings
    now: Date;
    completedToday: boolean;        // daily_portion_days.completed for the local date
    goalCompletable: boolean;       // settings exist and unit !== 'minutes'
    overrideUntil: Date | null;
  }
  export interface LockState {
    locked: boolean;
    localDate: string;              // 'YYYY-MM-DD'
    lockFromMs: number;             // UTC ms of today's Lock Start Time
    lockUntilMs: number;            // UTC ms of next local midnight
    unlockedUntilMs: number | null; // override expiry if active, else null
  }
  export function computeLockState(i: LockInputs): LockState;
  export const isStale = (lastCheckinAt: Date | null, now: Date): boolean;
  ```
- Tables (all RLS on, no client policy, `grant all ... to service_role`, same pattern as `20261125000001_child_access.sql`):
  - `quran_lock_settings(learner_id uuid pk → learners on delete cascade, enabled bool not null default false, lock_start_time time not null default '16:00', device_id uuid null → child_devices on delete set null, allowlist jsonb not null default '[]' (check jsonb_array_length <= 30), email_alerts bool not null default false, policy_version text null, last_checkin_at timestamptz null, last_alert_email_at timestamptz null, updated_at timestamptz not null default now())`
  - `quran_lock_overrides(id uuid pk default gen_random_uuid(), learner_id → learners cascade, created_at, expires_at timestamptz not null, source text not null check (source in ('parent_remote','child_device_pin')))`, index `(learner_id, expires_at desc)`
  - `quran_lock_tamper(id uuid pk, learner_id → learners cascade, device_id uuid null, type text not null check (type in ('usage_access_revoked','overlay_revoked','service_stopped')), at timestamptz not null default now())`, index `(learner_id, at desc)`

- [ ] **Step 1: Write failing tests** in `server/test/quranLock/state.test.ts` (timezone `Africa/Lagos`, UTC+1, and `America/New_York` for a non-Lagos zone):
  - `locked before Lock Start Time is false`, `locked at exactly Lock Start Time is true`, `locked at 23:59 local is true`
  - `completedToday unlocks`; `locked again next local day at Lock Start Time even if yesterday completed` (call with `completedToday: false` and `now` after the midnight; assert `localDate` changed and `lockUntilMs` moved a day)
  - `disabled is never locked`; `goalCompletable false is never locked`
  - `override active at now < overrideUntil unlocks and sets unlockedUntilMs`; `override at exactly overrideUntil is expired`
  - `lockFromMs/lockUntilMs use the timezone` (New York at 2026-11-25T21:30Z is local 16:30)
  - `isStale true at exactly 24h, false at 24h minus 1ms, true when never checked in`
- [ ] **Step 2: Run to verify failure:** `cd server && npx vitest run test/quranLock/state.test.ts` → FAIL, module not found.
- [ ] **Step 3: Implement `state.ts`** with `Intl.DateTimeFormat` only (no new deps) to get the local date and the UTC instant of a local wall-clock time. Locked iff `enabled && goalCompletable && !completedToday && !overrideActive && lockFromMs <= now < lockUntilMs`.
- [ ] **Step 4: Write the migration** per the table spec above.
- [ ] **Step 5: Run** `npx vitest run test/quranLock/state.test.ts && npx tsc --noEmit` → PASS, clean.
- [ ] **Step 6: Commit** `git add supabase/migrations/20261127000001_quran_lock.sql server/src/quranLock/state.ts server/test/quranLock/state.test.ts && git commit -m "feat(quran-lock): schema and pure lock-state computation"`

---

### Task 2: Extract the Parent PIN check

**Files:**
- Create: `server/src/child/parentPin.ts`
- Modify: `server/src/child/routes.ts:320-350` (the `/child/sign-out` handler uses the helper)
- Test: existing `server/test/child/childLogin.test.ts` (sign-out cases must still pass); new `server/test/child/parentPin.test.ts` for the pure part

**Interfaces:**
- Produces:
  ```ts
  export type PinCheck = 'ok' | 'wrong_pin' | 'locked' | 'no_pin';
  export async function verifyParentPin(
    db: Db, accountId: string, pin: string, now: Date,
  ): Promise<PinCheck>;
  export function pinErrorReply(r: Exclude<PinCheck,'ok'>): { status: number; body: object };
  ```
  `locked` → 429 with the existing `LOCKED` body, `wrong_pin` → 401 `wrong_pin`, `no_pin` → 409 `parent_pin_required`.
- Consumes: `failedTries`, `noteFailure`, `clearFailures`, `verifyPin`, `MAX_FAILED_TRIES` already in `server/src/child/routes.ts` / `devices.ts`; move the three helpers into `parentPin.ts` and export them for the login code that uses them.

- [ ] **Step 1: Write failing test** `pinErrorReply maps each result to status` (429/401/409) in `server/test/child/parentPin.test.ts`.
- [ ] **Step 2: Run** `npx vitest run test/child/parentPin.test.ts` → FAIL.
- [ ] **Step 3: Implement** `verifyParentPin` (lock check → stored hash lookup → `verifyPin` → note/clear failures) and refactor `/child/sign-out` to call it. Behavior of sign-out must not change.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit` → counts match baseline (36 passed | 15 skipped files).
- [ ] **Step 5: Commit** `refactor(child): share parent PIN verification`

---

### Task 3: Settings, override and enable/move routes

**Files:**
- Create: `server/src/quranLock/routes.ts` (export `quranLockRoutes(app, deps)`)
- Modify: `server/src/app.ts:150-155` (register inside the signed-in scope, after `childGuard`); `server/src/child/devices.ts:50` (add `quran-lock` to `LEARNER_AREAS` so a Child Device may call its own learner's routes); `server/src/child/devices.ts` `revokeDevices` (set `quran_lock_settings.device_id = null` for revoked device ids)
- Test: `server/test/quranLock/settings.test.ts` (Postgres, skipIf)

**Interfaces:**
- Consumes: `verifyParentPin`, `pinErrorReply` (Task 2); `computeLockState`, `isStale`, `MAX_OVERRIDE_MINUTES` (Task 1); `hasConsent`, `ownChild`-style learner check from `server/src/child/routes.ts`.
- Produces (all under `/v1/learners/:id/quran-lock`):
  - `GET ` → Parent view:
    ```ts
    { enabled: boolean; lockStartTime: string; allowlist: {package:string;label:string}[];
      device: { id: string; label: string } | null; lastCheckinAt: string | null; stale: boolean;
      overrideUntil: string | null; emailAlerts: boolean; goalReady: boolean;
      tamper: { id: string; type: TamperType; at: string }[] /* last 20 */ }
    ```
    Callable by the Parent (signed in) and by that Learner's Child Device.
  - `PUT ` body (`.strict()`): `{ enabled?: boolean; lockStartTime?: 'HH:MM'; allowlistAdd?: {package:string;label:string}[]; allowlistRemove?: string[]; deviceId?: string; emailAlerts?: boolean; acknowledgedPolicy?: true; parentPin?: string }`. `package` matches `^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$`; `label` 1–40 chars; max 30 entries.
    - Child Device caller: `parentPin` required, verified; `deviceId` forced to the caller's device. Parent caller: `parentPin` ignored; `deviceId` required when enabling.
    - Refusals: `consent_required` 403, `parent_pin_required` 409, `daily_goal_required` 409 (no settings or `unit='minutes'`), `policy_ack_required` 409 (enabling without `acknowledgedPolicy`), `device_required` 409, `not_found` 404 (device not an active device of this learner).
  - `POST /override` `{ minutes: 1..240, parentPin?: string }` → `{ overrideUntil }`; inserts `quran_lock_overrides` (`source` from caller kind). `DELETE /override` ends it (sets `expires_at = now`).

- [ ] **Step 1: Write failing tests** (Postgres): `parent can enable with ack, pin, device`; `enable without acknowledgedPolicy → 409 policy_ack_required`; `enable with unit minutes → 409 daily_goal_required`; `enable with no parent pin → 409 parent_pin_required`; `child device PUT without parentPin → 401/409 per Task 2, and with wrong pin 5 times → 429, and the same lock-out blocks /child/sign-out`; `child device PUT with correct pin updates lockStartTime`; `enabling on device B moves the lock, GET shows device B`; `revoking the lock device clears device in GET`; `override 241 minutes → 400`; `override 240 ok and GET shows overrideUntil`; `other account's learner → 404`; `GET response and DB rows contain no usage fields` (assert `quran_lock_*` column names have no `app`/`usage`/`blocked` and the GET keys are exactly the listed ones).
- [ ] **Step 2: Run** `npx vitest run test/quranLock/settings.test.ts` → skipped without DB; confirm it at least type-checks: `npx tsc --noEmit` fails (module missing).
- [ ] **Step 3: Implement** routes per the interface. Use `db.asService` like `server/src/child/routes.ts`.
- [ ] **Step 4: Run** `npx tsc --noEmit && npx vitest run` → clean, baseline counts, new DB file skipped. State plainly in the report that DB tests were not executed.
- [ ] **Step 5: Commit** `feat(quran-lock): settings, override and device move routes`

---

### Task 4: Device state, check-in, tamper reports, alert email

**Files:**
- Modify: `server/src/quranLock/routes.ts`, `server/src/app.ts` (pass the existing mailer into `quranLockRoutes` deps)
- Test: `server/test/quranLock/state-route.test.ts` (Postgres, skipIf)

**Interfaces:**
- Consumes: Task 1 and 3 interfaces; mailer from `server/src/email/mailer.ts` (`Email`).
- Produces:
  - `GET /v1/learners/:id/quran-lock/state` (Child Device only; the lock device only):
    ```ts
    { enabled: boolean; locked: boolean; lockFromMs: number; lockUntilMs: number;
      unlockedUntilMs: number | null; serverNowMs: number;
      allowlist: {package:string;label:string}[]; reason: 'moved' | null }
    ```
    Records `last_checkin_at = now`. A non-lock device gets `{ enabled:false, locked:false, reason:'moved', ...zeros }`. Calling with a Parent token → 403.
  - `POST /v1/learners/:id/quran-lock/tamper` body `{ type: TamperType }` (lock device only) → 204. Inserts a row. If `email_alerts` and `last_alert_email_at` is null or older than 24 h, emails the Parent (subject: "Quran Lock needs attention", no app names, no learner nickname beyond what the Family screen already shows) and sets `last_alert_email_at`.
- `completedToday` and `goalCompletable` come from `daily_portion_settings` and `daily_portion_days` (service-role query keyed by the learner's local date from `computeLockState`).

- [ ] **Step 1: Write failing tests** (Postgres): `state reflects completion after daily-portion/done`; `locked false after local midnight rollover until Lock Start Time`; `unit changed to minutes → locked false`; `moved device sees reason moved`; `revoked device gets 401`; `check-in updates last_checkin_at and clears stale`; `tamper stored and listed in parent GET`; `second tamper within 24h sends no second email`; `email off sends none`; `state response keys are exactly the listed keys` (no usage fields).
- [ ] **Step 2: Implement** both routes. Add `/v1/learners/:id/quran-lock/state` and `/tamper` to what `childMayCall` already allows via the `quran-lock` area added in Task 3; keep PUT/override rules from Task 3.
- [ ] **Step 3: Run** `npx tsc --noEmit && npx vitest run` → clean, baseline counts.
- [ ] **Step 4: Commit** `feat(quran-lock): device state, check-in, tamper reports`

---

### Task 5: Mobile API layer, native wrapper, sync

**Files:**
- Create: `mobile/src/api/quranLock.ts`, `mobile/src/native/quranLock.ts`, `mobile/src/features/quranLock/sync.ts`, `mobile/src/features/quranLock/backgroundTask.ts`
- Modify: `mobile/package.json` (add `expo-background-task`, `expo-task-manager` via `npx expo install`), `mobile/src/api/queries.ts:~205` (`useMarkDone` calls `unlockForToday` when `remaining` reaches 0), `mobile/app/_layout.tsx` (call `registerQuranLockTask()` and run `syncQuranLock()` on app foreground when `useIsChildDevice()`)
- Test: `mobile/src/features/quranLock/__tests__/sync.test.ts`, `mobile/src/api/__tests__/quranLock.test.ts`

**Interfaces:**
- Produces `mobile/src/native/quranLock.ts` (thin wrapper over `requireNativeModule('QuranLock')`, with a no-op fallback on iOS/web so jest and iOS don't crash):
  ```ts
  export interface NativeLockConfig {
    enabled: boolean; lockFromMs: number; lockUntilMs: number;
    unlockedUntilMs: number | null;
    allowlist: string[];            // package names
    lastCheckinMs: number; failOpenAfterMs: number;
    openAppUri: string;             // 'jariya://today'
  }
  export interface Permissions { usageAccess: boolean; overlay: boolean; notifications: boolean }
  export type TamperType = 'usage_access_revoked' | 'overlay_revoked' | 'service_stopped';
  export const quranLockNative: {
    isSupported(): boolean;
    getPermissions(): Promise<Permissions>;
    openUsageAccessSettings(): void; openOverlaySettings(): void;
    configure(c: NativeLockConfig): Promise<void>;   // writes config, starts/stops the service
    clear(): Promise<void>;                          // stop service, wipe config
    unlockUntil(ms: number): Promise<void>;          // local unlock (offline completion)
    drainTamper(): Promise<TamperType[]>;            // events recorded natively since last call
    listLaunchableApps(): Promise<{ package: string; label: string }[]>;
  };
  ```
- Produces `sync.ts`:
  ```ts
  export async function syncQuranLock(learnerId: string, now?: () => number): Promise<'applied'|'cleared'|'offline'>;
  export async function unlockForToday(now?: () => number): Promise<void>; // unlockUntil(lockUntilMs cached)
  ```
  Behavior: drain the outbox first (`drainOutbox(userId)` from `mobile/src/sync/drain.ts`), then `GET …/state`; on success `configure(...)` with `lastCheckinMs = serverNowMs`; if `enabled:false` or `reason:'moved'` or 401 → `clear()`; on network error → `'offline'` and leave the last config untouched (fail-open is evaluated natively from `lastCheckinMs`). Then `drainTamper()` and POST each, re-queueing on failure.
- Produces `api/quranLock.ts`: `useQuranLock(learnerId)`, `useUpdateQuranLock(learnerId)`, `useStartOverride(learnerId)`, `useEndOverride(learnerId)` (TanStack Query, `api()` from `mobile/src/api/client.ts`, cache key `['quran-lock', learnerId]`).

- [ ] **Step 1: Write failing tests** with `quranLockNative` jest-mocked: `syncQuranLock applies server state to configure()`; `clears on enabled false`; `clears on reason moved`; `clears on 401`; `offline leaves config untouched and returns offline`; `drains outbox before fetching`; `tamper events are posted and re-queued on failure`; `unlockForToday calls unlockUntil with cached lockUntilMs`; `useMarkDone triggers unlockForToday only when remaining hits 0`.
- [ ] **Step 2: Run** `cd mobile && npx jest src/features/quranLock src/api/__tests__/quranLock.test.ts` → FAIL.
- [ ] **Step 3: Implement** the modules and the `useMarkDone` hook-in (inside `onMutate`, after the optimistic patch).
- [ ] **Step 4: Run** the new tests → PASS; `npx tsc --noEmit` clean; full `npx jest` still 8 failed suites / 16 failed tests.
- [ ] **Step 5: Commit** `feat(quran-lock): mobile api, native wrapper and sync`

---

### Task 6: Android native module

**Files:**
- Create: `mobile/modules/quran-lock/expo-module.config.json`, `mobile/modules/quran-lock/index.ts`, `mobile/modules/quran-lock/android/build.gradle`, `…/android/src/main/AndroidManifest.xml`, `…/QuranLockModule.kt`, `…/LockService.kt`, `…/OverlayController.kt`, `…/LockDecider.kt`, `…/ConfigStore.kt` (SharedPreferences), `…/BootReceiver.kt`, `mobile/plugins/withQuranLock.js`
- Modify: `mobile/app.json` (`plugins`: add `./plugins/withQuranLock.js`; android `permissions` stay minimal)
- Test: `mobile/modules/quran-lock/android/src/test/kotlin/LockDeciderTest.kt` (JUnit)

**Interfaces:**
- Consumes: the JS contract in Task 5 (`NativeLockConfig`, method names).
- Produces `LockDecider.kt`:
  ```kotlin
  object LockDecider {
    fun shouldBlock(pkg: String, cfg: LockConfig, nowMs: Long, ownPackage: String, systemAllow: Set<String>): Boolean
  }
  ```
  True iff `cfg.enabled`, `nowMs` in `[lockFromMs, lockUntilMs)`, `unlockedUntilMs` null or `<= nowMs`, `nowMs - lastCheckinMs < failOpenAfterMs`, and `pkg` is not `ownPackage`, in `cfg.allowlist`, or in `systemAllow`.
- Manifest/plugin adds: `PACKAGE_USAGE_STATS`, `SYSTEM_ALERT_WINDOW`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_SPECIAL_USE`, `RECEIVE_BOOT_COMPLETED`, `QUERY_ALL_PACKAGES` is **not** used (use a `<queries>` launcher-intent filter for `listLaunchableApps`). The service is declared `android:foregroundServiceType="specialUse"` with `<property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="Parent-enabled reading goal: blocks other apps until the daily Quran goal is done">`.
- `systemAllow` default: default dialer, emergency dialer, system Settings, the SystemUI/launcher package, `com.android.phone`, the package that handles `ACTION_DIAL`.
- Service behavior: poll `UsageStatsManager.queryEvents` every 1 s; if `shouldBlock` → show the overlay (full screen, calm text "Let's finish today's reading first", button "Start today's daily goal" → starts `openAppUri` via `Intent.ACTION_VIEW`, then hides). Every 5 s check permissions; on loss, record tamper (`usage_access_revoked` / `overlay_revoked`) in `ConfigStore` once per loss. On service start after an unexpected stop (a persisted `running` flag still true at start), record `service_stopped`. Persistent notification: "Quran Lock is on". Restart after boot via `BootReceiver`. On Android 15+, start the foreground service from a visible overlay or user action only (see `docs/quran-lock-android-spikes.md`); catch `ForegroundServiceStartNotAllowedException` and record `service_stopped`.

- [ ] **Step 1: Write failing JUnit tests** for `LockDecider`: `blocks other app inside window`; `allows own package`; `allows allowlisted package`; `allows system allow set`; `allows before lockFromMs`; `allows at lockUntilMs`; `allows when unlockedUntilMs in the future`; `blocks when unlockedUntilMs equals now`; `fails open at exactly failOpenAfterMs since last check-in`; `blocks 1 ms before fail-open`; `disabled never blocks`.
- [ ] **Step 2: Run** `cd mobile && npx expo prebuild --platform android --no-install` then `cd android && ./gradlew :quran-lock:testDebugUnitTest` → FAIL. If no Android SDK is installed (check `echo $ANDROID_HOME`), stop and tell the user; do not claim a pass.
- [ ] **Step 3: Implement** `LockDecider.kt`, `ConfigStore.kt`, then `LockService`/`OverlayController`/`QuranLockModule`/`BootReceiver` and the config plugin.
- [ ] **Step 4: Run** the JUnit tests → PASS. Then build a dev client (`npx expo run:android` or EAS) and install on the Android 11 phone.
- [ ] **Step 5: Manual acceptance on the phone** (record pass/fail per line in `docs/quran-lock-android-spikes.md`): permissions screen opens both settings pages; blocked app shows the overlay within ~2 s; Phone and Settings are not blocked; button opens Jariya; revoking Usage Access creates a `usage_access_revoked` tamper after reopening Jariya; reboot restarts the service; swipe from Recents keeps the service.
- [ ] **Step 6: Commit** `feat(quran-lock): android module, service and overlay`

---

### Task 7: Child Device screen

**Files:**
- Create: `mobile/app/quran-lock.tsx`
- Modify: `mobile/app/child-menu.tsx` (link to it, shown only if `useIsChildDevice()`), `mobile/src/copy.ts` (screen text; "daily goal" wording)
- Test: `mobile/__tests__/app/quran-lock.test.tsx`

**Interfaces:**
- Consumes: `useQuranLock`, `useUpdateQuranLock` (Task 5); `quranLockNative.getPermissions/openUsageAccessSettings/openOverlaySettings/listLaunchableApps`.
- Produces: a screen with three steps: (1) permission checklist with the two settings buttons, re-checked on app focus; (2) Parent PIN entry (6 digits) that unlocks editing for this screen visit only, never stored; (3) when unlocked: enable toggle (sends `acknowledgedPolicy: true` after showing the prominent disclosure text), Lock Start Time picker, Allowlist picker from `listLaunchableApps()` (additions only; shows labels), each change sent with `parentPin`. Without the PIN everything is read-only. Wrong PIN shows the server message; 429 shows the lock-out message.

- [ ] **Step 1: Write failing tests**: `read-only until PIN accepted`; `permission buttons call the native openers`; `enable sends acknowledgedPolicy and parentPin`; `wrong PIN shows the error and stays read-only`; `unsupported platform (isSupported false) shows "Quran Lock is available on Android" and no controls`.
- [ ] **Step 2: Run** `npx jest __tests__/app/quran-lock.test.tsx` → FAIL.
- [ ] **Step 3: Implement** with existing primitives (`Glass`, `LargeTitle`, `AccessibleText`, `ErrorCard`, as in `mobile/app/family/devices.tsx`).
- [ ] **Step 4: Run** the test, `npx tsc --noEmit`, full `npx jest` (baseline failures only), and `copy.test.ts` (no "daily portion" in user-facing text).
- [ ] **Step 5: Commit** `feat(quran-lock): child device screen`

---

### Task 8: Parent screen

**Files:**
- Create: `mobile/app/family/quran-lock.tsx`
- Modify: `mobile/app/family/[id].tsx` (row "Quran Lock" for child learners), `mobile/src/copy.ts`
- Test: `mobile/__tests__/app/family-quran-lock.test.tsx`

**Interfaces:**
- Consumes: `useQuranLock`, `useUpdateQuranLock`, `useStartOverride`, `useEndOverride`, `useChildDevices` (from `mobile/src/api/childLogin.ts`).
- Produces: screen showing state (on/off, lock device label, last check-in, a "Hasn't checked in for over a day, so it isn't locking" notice when `stale`), enable flow (choose device from `useChildDevices`, show the disclosure, `acknowledgedPolicy: true`), Lock Start Time, Allowlist (remove only; note "add apps on your child's phone"), email alerts toggle (off by default), "Unlock for…" 30 / 60 / 120 minutes and "Lock again", and the tamper list in plain words ("Usage Access was turned off", "Overlay permission was turned off", "Quran Lock stopped running") with times. Shows `goalReady: false` as "Set a daily goal first".

- [ ] **Step 1: Write failing tests**: `shows stale notice when stale`; `enable requires picking a device and sends acknowledgedPolicy`; `override buttons send 30/60/120`; `tamper types render plain wording`; `goalReady false disables enabling`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.**
- [ ] **Step 4: Run** the test, `npx tsc --noEmit`, full `npx jest` (baseline only), `copy.test.ts`.
- [ ] **Step 5: Commit** `feat(quran-lock): parent screen`

---

### Task 9: Docs, privacy text, roadmap

**Files:**
- Modify: `CONTEXT.md` (add: "Fail-open", "Tamper report"; Quran Lock entry says the lock follows `daily_portion_settings.timezone`), `docs/PLAN.md:345-346` (B3 status → built for Android, not hardened), `docs/adr/0001-quran-lock-enforcement.md` (addendum: timezone source decision; periodic background task cadence, so a Parent change can take up to ~15 minutes to reach a phone that does not open Jariya), the privacy text covered by `mobile/src/__tests__/copy.test.ts` (what Quran Lock stores and never stores)
- Test: `mobile/src/__tests__/copy.test.ts` still passes

- [ ] **Step 1:** Make the edits. **Step 2:** Run `cd mobile && npx jest src/__tests__/copy.test.ts` → PASS. **Step 3:** Commit `docs(quran-lock): glossary, ADR addendum, privacy text, roadmap`

---

## Self-Review

- **Spec coverage:** opt-in per Learner (T1, T3); server-authoritative completion (T1, T4); Lock Start Time and timezone (T1); Allowlist (T3, T7, T8); tamper detect/report + email cap (T4, T6, T8); Parent Override (T3, T8); polling (T5); offline unlock + fail-open (T5, T6); lock screen wording (T6); data minimization test (T3, T4); consent/ack (T3, T7, T8); PIN gating (T2, T3, T7); one lock device and move (T3, T4); iOS and bypass prevention are explicitly out of scope.
- **Gap noted:** Parent cannot browse the child's installed apps remotely (would require storing app inventory, which the ADR forbids); Allowlist additions are made on the Child Device behind the PIN (T7). The Parent can remove from their phone (T8).
- **Type consistency:** `TamperType`, `NativeLockConfig`, `LockState` names match across T1, T4, T5, T6.
- **Proportion:** the plan states interfaces and tests and leaves bodies to the implementer.
