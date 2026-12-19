# Quran Lock on iPhone (self-lock) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Any Learner on iPhone can block chosen apps from a daily Lock Start Time until that day's Daily Portion is read, with a limited early unlock, all state kept on the phone.

**Architecture:** An iOS-only Expo module (`QuranSelfLock`, inside `mobile/modules/quran-lock/ios`) wraps Apple Screen Time (FamilyControls `.individual`, ManagedSettings, DeviceActivity). Three app extensions (monitor, shield look, shield buttons) share state with the app through an App Group and apply one small set of lock rules. The rules are specified once as JSON test cases that both a TypeScript mirror (jest) and the Swift code (XCTest) must pass. The JS side adds a wrapper, a settings screen, an unlock hook in the existing done mutation, and sign-out clearing.

**Tech Stack:** Swift 5.9 / iOS 16.4 (FamilyControls, ManagedSettings, ManagedSettingsUI, DeviceActivity, UserNotifications), Expo SDK 58 modules, `@bacons/apple-targets` (build-time only) for extension targets, expo-router, zustand, jest-expo, EAS Build.

**Spec:** `docs/superpowers/specs/2026-12-19-quran-lock-iphone-design.md`

## Global Constraints

- Worktree: `/home/erowmajor/Documents/Jariya/Quranstudy-wt-quran-lock-ios`, branch `feat/quran-lock-ios`. Jest in a fresh worktree needs `cp -al ../Quranstudy/mobile/node_modules mobile/node_modules` (a symlink gives two Reacts).
- iOS deployment target 16.4 (matches `modules/jariya-ui/ios/JariyaUI.podspec`); Screen Time authorization is `.individual`.
- Bundle IDs: app `org.alameenfoundation.jariya`; extensions `org.alameenfoundation.jariya.QuranLockMonitor`, `.QuranLockShield`, `.QuranLockShieldAction`. App Group `group.org.alameenfoundation.jariya`. Entitlement `com.apple.developer.family-controls` on all four.
- Rule values: early unlock lasts **15 minutes**, needs a **30-second** wait, at most **3** per day. A wait older than **10 minutes** starts over. Lock window: Lock Start Time → 23:59 phone-local.
- Nothing about picked apps or usage leaves the phone; no server changes; no new SDKs beyond `@bacons/apple-targets` (build-time).
- All copy goes in `shared/strings/{en,ar,ha}.json` then `cd shared && npm run gen`; never hand-written in a client. Extensions get copy and colours from the App Group, written by the app.
- No Quran text in the shield or notifications.
- Android stays as it is; the existing Android module `QuranLock` and `src/native/quranLock.ts` are not changed.
- Feature shows only when `config.quranLockEnabled` (`EXPO_PUBLIC_QURAN_LOCK=1`) **and** the `QuranSelfLock` native module is present **and** `Platform.OS === 'ios'`.
- Native change → store/dev build only, never OTA. Commits: `feat(quran-lock): …`, ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Use CONTEXT.md vocabulary: Learner, Daily Portion, Lock Start Time, Quran Lock; "self-lock" for this mode.

## Review Focus

1. **Jariya inside a blocked category** — Learner blocks "Education"; Jariya must still open (category shield uses `except: [jariyaToken]`). Pinned in Task 3 (store test: applying a selection always excludes the saved Jariya token) and Task 8 checklist.
2. **Second early-unlock tap timing** — tap at 29 s does nothing new; tap at 30 s unlocks; tap after 10 min restarts the wait; 4th unlock of the day refused. Pinned in Task 2 cases.
3. **Portion finished offline** — last ayah marked read with no network still clears the shield at once. Pinned in Task 5 test.
4. **Day rollover** — `doneDate` and unlock count from yesterday must not carry into today. Pinned in Task 2 cases.
5. **Turned on after the Lock Start Time today** — lock applies immediately (not tomorrow) unless today is done. Pinned in Task 2 case and Task 3 (`configure` applies the shield when `shouldShield` is true now).

---

### Task 0 (founder, not code): Apple setup

- [ ] Register the three extension bundle IDs and the App Group in the Apple Developer account (or let the first EAS build register them; EAS syncs capabilities).
- [ ] Submit the Family Controls (Distribution) request for the app and the three extension IDs: https://developer.apple.com/contact/request/family-controls-distribution
- [ ] Record the request date in `~/.claude/skills/jariya/handoff.md`.

### Task 1: Can we build and run Screen Time on the founder's iPhone? (gate)

Throwaway-light: everything built here is kept, but the point is to learn whether an EAS development build with the Family Controls entitlement installs and asks for permission before Apple's approval.

**Files:**
- Modify: `mobile/package.json` (add `@bacons/apple-targets` devDependency), `mobile/app.json` (plugin entry, `ios.entitlements`: family-controls + app group), `mobile/modules/quran-lock/expo-module.config.json` (`"platforms": ["android", "apple"]`, `"apple": { "modules": ["QuranSelfLockModule"] }`)
- Create: `mobile/modules/quran-lock/ios/QuranSelfLock.podspec` (copy the shape of `JariyaUI.podspec`; frameworks `FamilyControls`, `ManagedSettings`, `DeviceActivity`), `mobile/modules/quran-lock/ios/QuranSelfLockModule.swift` with `Name("QuranSelfLock")`, `Function("isSupported")` → `true`, `AsyncFunction("authorizationStatus")` → `"notDetermined" | "denied" | "approved"`, `AsyncFunction("requestAuthorization")` → same strings
- Create: `mobile/targets/QuranLockMonitor/`, `mobile/targets/QuranLockShield/`, `mobile/targets/QuranLockShieldAction/` each with `expo-target.config.js` (types `device-activity-monitor`, `shield-config`, `shield-action`; entitlements family-controls + app group) and a stub Swift principal class that does nothing.

- [ ] **Step 1:** Add the above; `cd mobile && npx expo prebuild -p ios --clean --no-install` locally to check the plugin runs (Linux can generate, not compile). Expected: `ios/` contains the three targets; then delete `mobile/ios` (CNG, not committed).
- [ ] **Step 2:** `npx eas-cli build -p ios --profile development` (founder's iPhone must be registered: `npx eas-cli device:create` if not).
- [ ] **Step 3:** Install on the iPhone, open a throwaway debug button (in `app/algorithm-lab.tsx`, removed in Task 6) that calls `requestAuthorization()`. Expected: Apple's Screen Time prompt appears and status becomes `approved`.
- [ ] **Step 4: Decision.** If signing fails with a Family Controls provisioning error, or the prompt never appears: stop; the rest waits for Apple's approval (tasks 2, 5, 6 and 7 can still be built and tested in jest). Record the outcome in the handoff note.
- [ ] **Step 5: Commit** — `feat(quran-lock): iOS module and Screen Time extension targets`

### Task 2: Lock rules, specified once

**Files:**
- Create: `mobile/modules/quran-lock/ios/Shared/lock-rules-cases.json`
- Create: `mobile/src/features/quranLock/self/rules.ts`
- Test: `mobile/src/features/quranLock/self/__tests__/rules.test.ts`

**Interfaces — Produces:**
```ts
export const EARLY_UNLOCK_MS = 15 * 60_000;
export const EARLY_WAIT_MS = 30_000;
export const EARLY_WAIT_EXPIRES_MS = 10 * 60_000;
export const EARLY_UNLOCKS_PER_DAY = 3;
export interface SelfLockState {
  enabled: boolean;
  startMinutes: number;          // minutes after local midnight
  doneDate: string | null;       // yyyy-mm-dd, Daily Portion done
  unlocksDate: string | null;    // day the count below belongs to
  unlocksUsed: number;
  waitStartedMs: number | null;
  earlyUntilMs: number | null;
}
export interface Now { ms: number; dateKey: string; minutes: number } // phone-local
export function shouldShield(s: SelfLockState, now: Now): boolean;
export type EarlyTap = 'started_wait' | 'still_waiting' | 'unlocked' | 'none_left';
export function tapEarlyUnlock(s: SelfLockState, now: Now): { state: SelfLockState; result: EarlyTap };
export function unlocksLeft(s: SelfLockState, now: Now): number;
```
Rules: `shouldShield` = enabled ∧ `now.minutes >= startMinutes` ∧ `doneDate !== now.dateKey` ∧ not (`earlyUntilMs` > `now.ms`). Counts reset when `unlocksDate !== now.dateKey`.

- [ ] **Step 1: Write the cases file** — array of `{ name, state, now, expect: { shouldShield, tap?: { result, unlocksUsed } , unlocksLeft } }`. Must include: before start time → false; at start minute → true; done today → false; done yesterday → true; early unlock active → false; early expired → true; disabled → false; first tap → `started_wait`; tap at +29 s → `still_waiting`; tap at +30 s → `unlocked`, `unlocksUsed` 1, `earlyUntilMs` = now+15 min; tap at +11 min → `started_wait` again; 4th unlock same day → `none_left`; yesterday's 3 used, today → `started_wait` and `unlocksLeft` 3; turned on at 14:00 with start 09:00 → true.
- [ ] **Step 2: Write `rules.test.ts`** that loads the JSON and asserts each case through the TS functions (`it.each`).
- [ ] **Step 3:** Run `cd mobile && npx jest src/features/quranLock/self` — FAIL (module missing).
- [ ] **Step 4:** Implement `rules.ts`.
- [ ] **Step 5:** Run again — PASS. **Commit** `feat(quran-lock): self-lock rules with shared cases`.

### Task 3: Swift store and rules, native module functions

**Files:**
- Create: `mobile/modules/quran-lock/ios/Shared/LockRules.swift` (Swift mirror of Task 2, same names in camelCase Swift), `mobile/modules/quran-lock/ios/Shared/LockStore.swift`
- Create: `mobile/modules/quran-lock/ios/Tests/LockRulesTests.swift`, `LockStoreTests.swift` (XCTest; reads `lock-rules-cases.json`)
- Modify: `mobile/modules/quran-lock/ios/QuranSelfLockModule.swift`
- The `Shared/` folder is compiled into the module **and** each extension target (add it to each `expo-target.config.js` sources or symlink, builder's choice).

**Interfaces — Produces (Swift, App Group `group.org.alameenfoundation.jariya`):**
- `LockStore`: `state: SelfLockState`, `selection: FamilyActivitySelection?`, `jariyaToken: ApplicationToken?`, `copy: [String: String]`, `colors: [String: String]`; `applyShield(now:)` sets `ManagedSettingsStore(named: .init("jariya.self"))` shield for `selection.applicationTokens` minus `jariyaToken` and `.specific(selection.categoryTokens, except: [jariyaToken])`, or clears it when `shouldShield` is false; `clearAll()`; `scheduleDaily()` / `scheduleEarlyUnlock(until:)` via `DeviceActivityCenter` (names `jariya.daily`, `jariya.early`).
- Module functions (JS names): `pickApps(): Promise<{ apps: number; categories: number } | null>` (presents `FamilyActivityPicker` in a SwiftUI sheet; null on cancel), `pickJariya(): Promise<boolean>` (picker; saves exactly one app token; false if zero or several), `configure(c: { enabled: boolean; startMinutes: number; copy: Record<string,string>; colors: Record<string,string> }): Promise<void>` (saves, schedules or stops `jariya.daily`, calls `applyShield(now)`), `markDoneToday(dateKey: string): Promise<void>` (saves `doneDate`, `applyShield`), `state(): Promise<{ enabled: boolean; lockedNow: boolean; unlocksLeft: number; apps: number; categories: number; hasJariya: boolean; authorization: string }>`, `clearAll(): Promise<void>`.

- [ ] **Step 1:** Write `LockRulesTests` (every JSON case) and `LockStoreTests` (`applyShield` never includes the Jariya token in the blocked app set; category policy carries it as exception; `clearAll` empties the store).
- [ ] **Step 2:** Implement `LockRules.swift`, `LockStore.swift`, module functions.
- [ ] **Step 3:** Verify: XCTests can't run on Linux. Run them in the EAS build with a `eas-build-post-install` hook? Builder's call; minimum bar: `npx eas-cli build -p ios --profile development` compiles, and the Task 8 checklist passes. Note in the PR how the XCTests were run (or that they weren't).
- [ ] **Step 4: Commit** `feat(quran-lock): iOS lock store and module functions`.

### Task 4: The three extensions

**Files:** `mobile/targets/QuranLockMonitor/Monitor.swift`, `mobile/targets/QuranLockShield/ShieldConfiguration.swift`, `mobile/targets/QuranLockShieldAction/ShieldAction.swift` (replace Task 1 stubs).

**Interfaces — Consumes:** `LockStore`, `LockRules` (Task 3). Copy keys (Task 6): `title`, `subtitleLocked`, `subtitleNoNotifications`, `primary`, `early`, `wait`, `noneLeft`, `notifyTitle`, `notifyBody`. Colour keys: `background`, `title`, `subtitle`, `primaryBg`, `primaryText`, `secondaryText` (hex `#RRGGBB`).

- [ ] **Step 1: Monitor** (`DeviceActivityMonitor`): `intervalDidStart(jariya.daily)` → `applyShield(now)`; `intervalDidEnd(jariya.daily)` → clear shield; `intervalDidEnd(jariya.early)` → `applyShield(now)`.
- [ ] **Step 2: Shield look** (`ShieldConfigurationDataSource`, both application and category variants): title `copy.title`; subtitle `subtitleLocked` (or `subtitleNoNotifications` when notification permission is not granted, read via a flag the app writes); primary `copy.primary`; secondary label from `tapEarlyUnlock` state: `early` (with unlocks left), `wait` while waiting, `noneLeft`.
- [ ] **Step 3: Shield buttons** (`ShieldActionDelegate`): primary → post a `UNNotificationRequest` (title/body from copy, payload `{ jariyaQuranLock: true, route: '/today' }`, written where expo-notifications reads `content.data` — check `node_modules/expo-notifications/ios` serializer) then `.close`; secondary → `tapEarlyUnlock`; `unlocked` → save, clear shield, `scheduleEarlyUnlock(now+15 min)`, `.close`; otherwise save and `.defer` (redraws the shield).
- [ ] **Step 4:** Dev build compiles. **Commit** `feat(quran-lock): Screen Time monitor and shield extensions`.

### Task 5: JS wrapper, done-hook, sign-out, notification tap

**Files:**
- Create: `mobile/src/native/quranSelfLock.ts` (lazy `requireOptionalNativeModule('QuranSelfLock')`; every function a safe no-op returning null/false when absent; `isSelfLockAvailable(): boolean` = iOS ∧ module ∧ `config.quranLockEnabled`)
- Create: `mobile/src/features/quranLock/self/bridge.ts` — `markSelfLockDone(learnerId: string, dateKey: string): Promise<void>` (no-op when unavailable or when `learnerId` isn't the owner; never throws) and `selfLockOwner(): Promise<string | null>` / `setSelfLockOwner(id: string | null)` (AsyncStorage key `jariya.quranSelfLock.owner`)
- Modify: `mobile/src/api/queries.ts` (in `useMarkDone` `onMutate`, beside `unlockForToday`, call `markSelfLockDone(learnerId, previous.today.date)` when `remaining === 0`); also when a fetched `DailyPortionState` has `today.completed` (in the daily-portion query's success path), so reading on another device unlocks on next open; if that fetched state has `settings: null` for the owner, turn the self-lock off (`configure({ enabled: false, … })`), because there is no Daily Portion to read
- Modify: `mobile/src/state/reset.ts` (sign-out → `quranSelfLock.clearAll()` and `setSelfLockOwner(null)`)
- Modify: `mobile/src/features/reminders/useReminderSync.ts` (`useReminderTaps` accepts `isQuranLockData` → `router.push('/today')`); add `isQuranLockData` beside `isReminderData` in `mobile/src/features/reminders/content.ts`
- Test: `mobile/src/features/quranLock/self/__tests__/bridge.test.ts`, extend `mobile/src/api/__tests__/` mark-done test and reminders tap test

- [ ] **Step 1: Failing tests:** `markSelfLockDone` calls native `markDoneToday('2026-12-19')` when available and the learner is the owner, does nothing for another learner (a child profile on the same account), does nothing and doesn't throw when absent or when native rejects; marking the last ayah **offline** (outbox path) calls it once; a fetched state with `today.completed: true` calls it; sign-out calls `clearAll`; a tap with `{ jariyaQuranLock: true, route: '/today' }` pushes `/today`, other payloads unchanged.
- [ ] **Step 2:** Run `npx jest src/features/quranLock src/api src/features/reminders src/state` — new tests FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same command — PASS (compare against main for pre-existing failures). **Commit** `feat(quran-lock): unlock the iPhone self-lock when the portion is read`.

### Task 6: Strings, settings row, self-lock screen

**Files:**
- Modify: `shared/strings/en.json`, `ar.json`, `ha.json` (keys prefixed `quranSelfLock…`: row label, intro, toggle, apps row + `{apps}`/`{categories}` plural, start time, Jariya step title/body, status locked/open, early-unlock line `{n}`, emergency-calls line, turn-off confirm, revoked notice, needs-Daily-Portion notice, and the shield/notification copy keys from Task 4). Then `cd shared && npm run gen && npm run check && npm test`.
- Create: `mobile/app/quran-self-lock.tsx`, `mobile/src/features/quranLock/self/useSelfLock.ts` (reads `state()`, exposes `turnOn()`, `turnOff()`, `chooseApps()`, `setStart(minutes)`; `turnOn` order: Screen Time permission → `pickApps` → `pickJariya` (retry until true) → ask notification permission (continue if refused) → `configure` → `setSelfLockOwner(activeLearnerId)`; `turnOff` clears the owner)
- Modify: `mobile/src/features/settings/settingsGroups.ts` (row `quranSelfLock` in the reading group, only when `isSelfLockAvailable()` and not guest; `router.push('/quran-self-lock')`); remove the Task 1 debug button from `app/algorithm-lab.tsx`
- Test: `mobile/__tests__/app/quran-self-lock.test.tsx`, `mobile/src/features/quranLock/self/__tests__/useSelfLock.test.ts`

Screen layout per spec sketch: toggle; "Apps to block — 8 apps, 2 categories ›"; "Lock starts at 9:00 ›" (default 540 minutes); status line; early-unlock line; emergency-calls line. `configure` always passes `copy` (from `copy.*` in the current Interface Language) and `colors` (from `useJariya()`), and is re-sent when the language or theme changes.

- [ ] **Step 1: Failing tests:** row hidden when unavailable / guest / Android; turn-on refuses with the needs-Daily-Portion notice when `useDailyPortion` has `settings: null`; turn-on runs the steps in order and stops if Screen Time is denied; `pickJariya` false → step repeats with its explanation; notification refusal still finishes setup; turn-off asks to confirm then `configure({ enabled: false, … })`; authorization `denied` while enabled → revoked notice with a turn-on-again button; status text matches `lockedNow`.
- [ ] **Step 2:** Run `npx jest __tests__/app/quran-self-lock.test.tsx src/features/quranLock/self` — FAIL.
- [ ] **Step 3:** Implement strings, hook, screen, row.
- [ ] **Step 4:** PASS; `npm run typecheck && npm run lint` clean for touched files. **Commit** `feat(quran-lock): self-lock screen in Settings`.

### Task 7: Docs

**Files:** `CONTEXT.md` (Quran Lock entry: Child Device parent mode **or** a Learner's own phone; add "Self-lock"; Lock Start Time set by Parent or, in a self-lock, the Learner), `docs/adr/0026-quran-lock-self-lock-on-iphone.md` (Screen Time `.individual`, local-only state, no reporting, no 24 h fail-open in self-lock because reading offline unlocks at once, notification bridge, Jariya-token exception, early-unlock values), `docs/PLAN.md` B3 line.

- [ ] **Step 1:** Write them. **Commit** `docs(quran-lock): self-lock on iPhone`.

### Task 8: On-device check (founder's iPhone, development build)

- [ ] `npx eas-cli build -p ios --profile development` with `EXPO_PUBLIC_QURAN_LOCK=1`; install.
- [ ] Checklist, each ✅/❌ into the PR description: turn on (all steps); block one app + the Education category, set start time 2 min ahead → apps shielded at that minute, Jariya still opens; shield primary → notification → tap opens Today; read the portion → shield gone; next day it locks again; early unlock: tap, tap before 30 s (still waiting), tap after 30 s (opens), relocks after 15 min, 4th refused; read offline (airplane mode) → unlocks; done before start time → never locks that day; notifications refused → subtitle says open Jariya; can the Phone app be picked/shielded? (record answer; adjust the emergency-calls line if needed); revoke Screen Time in iPhone Settings → screen shows revoked notice; sign out → shield gone.
- [ ] Open PR (founder confirms first): `feat(quran-lock): Quran Lock on iPhone for every Learner`.
