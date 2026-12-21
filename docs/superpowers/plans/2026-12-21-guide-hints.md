# Guide Hints Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the Reader's six-cards-in-a-row and the two one-line tips with hints that point at the real control, finish when the person does the thing, and show one at a time at a quiet moment.

**Architecture:** A small `mobile/src/features/hints/` module: a catalog, a persisted store, a pure engine that picks the next hint, a per-screen hook, and two views (bubble, pulse). Screens tell the module what happened (`hintDid(id)`) and whether the moment is quiet; controls breathe when told their hint is showing. Nothing is measured on screen and nothing blocks touches.

**Tech Stack:** Expo 58 / React Native 0.88, zustand + AsyncStorage, react-native-reanimated 4, `@expo/ui` SwiftUI modifiers already installed, jest-expo.

**Spec:** `docs/superpowers/specs/2026-12-21-guide-hints-design.md`

## Global Constraints

- Work in `~/Documents/Jariya/Quranstudy-wt-day-polish`, branch `feat/guide-hints`. Mobile commands run from `mobile/`; jest needs `--forceExit`.
- No native (Swift/Kotlin) files change. No new packages.
- Nothing is drawn on or over the Mushaf text, and no hint contains Quran Arabic.
- Nothing about hints is sent to the server.
- Strings live in `shared/strings/{en,ar,ha}.json`, then `npm run gen` in `shared/`; never hand-edit generated catalogs. English must pass `shared/scripts/plainCopy.test.mjs` (no journey, gentle, unlock, seamless, em-dash).
- Reuse existing hint texts and their translations. The only new key is `hintNotNow`; its en/ar/ha values are copied from the existing `firstRunNotNow`.
- Buttons at least 44 pt. With Reduce Motion (`useReducedMotion` from reanimated): no slide, no breathing, a still ring.
- Known failing suites on main, not to be "fixed" here: `src/features/reader/__tests__/{reader,polish,recitersheet}.test.tsx`, `__tests__/app/reader.test.tsx`, `__tests__/app/memorize.test.tsx`. New reader tests go in new files.
- Commits: conventional with scope `hints`, ending `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A long-time user opens the Reader after the update** (old store has `reader` seen, new store empty): no hint at all, including during the moment before stored state has loaded. → Task 1 engine test, Task 2 hydration test.
2. **The person does the thing while a different hint is showing** (taps Play while "Mushaf or Study" is up): Play's hint is recorded done and never shows; the visible hint stays. → Task 2.
3. **The quiet moment ends while a hint is up** (a sheet opens, audio starts, controls hide): the bubble hides at once, no skip is counted, and it returns when quiet again. → Task 2.
4. **The hinted control is not on this screen** (no microphone, iPad side rail, Study mode without the mode switch, child's phone): that hint is never picked, and no arrow is drawn where its position is unknown. → Task 1 (eligibility), Task 4 (arrow).
5. **"Show tips again" after "Skip tips"**: every hint is back, including for someone who had only the old store. → Task 2.

---

### Task 1: Catalog, store and engine

**Files:**
- Create: `mobile/src/features/hints/catalog.ts`, `mobile/src/features/hints/store.ts`, `mobile/src/features/hints/engine.ts`
- Test: `mobile/src/features/hints/__tests__/engine.test.ts`, `mobile/src/features/hints/__tests__/store.test.ts`

**Interfaces (produces):**

```ts
// catalog.ts
export type HintId =
  | 'reader.ayah' | 'reader.listen' | 'reader.mode' | 'reader.surah' | 'reader.page' | 'reader.voice'
  | 'tafsir.size' | 'practice.word';
export type HintScreen = 'reader' | 'tafsir' | 'practice';
export type HintRegion = 'aboveDock' | 'underHeader' | 'inline';
export type HintAnchor = 'play' | 'panel' | 'mic';
export interface HintDef { id: HintId; screen: HintScreen; region: HintRegion; anchor?: HintAnchor; legacy: TipId }
export const HINTS: readonly HintDef[];            // in the order of the spec's table
export function hintText(id: HintId): { title?: string; body: string };
// reader.* → shellText.tips[0..5] in table order; tafsir.size → copy.tafsirTip; practice.word → copy.practiceTip

// store.ts  (persist name 'jariya.hints', version 1, AsyncStorage)
export interface HintsState {
  done: HintId[]; skips: Partial<Record<HintId, number>>; stopped: boolean;
  did(id: HintId): void; skipped(id: HintId): void; stopAll(): void; reset(): void;
}
export const useHints: UseBoundStore<StoreApi<HintsState>>;
export function hintDid(id: HintId): void;          // callable outside React; no-op when already done
export function resetAllHints(): void;              // useHints.reset() and useTips.reset()

// engine.ts  (pure, no imports from React or stores)
export const MAX_PER_VISIT = 2;
export const RETIRE_AFTER_SKIPS = 2;
export interface Visit { shown: HintId[]; skipped: boolean }
export function isSettled(id: HintId, s: { done: readonly HintId[]; skips: Partial<Record<HintId, number>>; oldSeen: readonly TipId[] }): boolean;
export function nextHint(input: {
  screen: HintScreen; eligible: readonly HintId[];
  done: readonly HintId[]; skips: Partial<Record<HintId, number>>; stopped: boolean;
  oldSeen: readonly TipId[]; visit: Visit;
}): HintId | null;
```

`reader.*` hints have `legacy: 'reader'`, `tafsir.size` → `'tafsir'`, `practice.word` → `'practice'`. `mobile/src/state/tips.ts` stays as it is; it is only read.

- [ ] **Step 1: Write the failing engine tests** (`engine.test.ts`), one `it` each:
  - picks the first hint of the screen in catalog order that is eligible: `eligible: ['reader.listen','reader.page']` → `'reader.listen'`
  - skips done hints; skips hints whose `skips[id] >= 2`; a hint with one skip is still picked
  - `oldSeen: ['reader']` → `null` for screen `reader` whatever else is passed; `oldSeen: ['reader']` does not settle `tafsir.size`
  - `stopped: true` → `null`
  - `visit.skipped: true` → `null`
  - `visit.shown.length === 2` → `null`; a hint already in `visit.shown` is not picked again
  - an id not in `eligible` is never returned (`eligible: []` → `null`)
  - a hint of another screen is never returned
- [ ] **Step 2: Run** `npx jest src/features/hints --forceExit` → FAIL (modules missing).
- [ ] **Step 3: Write `catalog.ts`, `engine.ts`.**
- [ ] **Step 4: Write the failing store tests** (`store.test.ts`): `did` twice keeps one entry; `skipped` counts 1 then 2; `stopAll` sets `stopped`; `reset` empties `done`, `skips`, `stopped`; `resetAllHints()` also empties `useTips.getState().seen`; `hintDid` on a done id leaves the array identity unchanged (no needless re-render).
- [ ] **Step 5: Write `store.ts`**, run both test files → PASS.
- [ ] **Step 6: Commit** `feat(hints): catalog, store and the rule that picks the next hint`.

---

### Task 2: The per-screen hook, and Settings

**Files:**
- Create: `mobile/src/features/hints/useHint.ts`, `mobile/src/features/hints/index.ts` (re-exports the public names)
- Modify: `mobile/src/features/settings/settingsGroups.ts:163` (`onPress: resetAllHints`)
- Test: `mobile/src/features/hints/__tests__/useHint.test.tsx`; update `mobile/__tests__/app/settings-screen.test.tsx` (the "show tips again" case also asserts `useHints.getState()` is empty after a `stopAll()` + one `did`)

**Interfaces:**
- Consumes: everything from Task 1.
- Produces:

```ts
export const QUIET_MS = 1500;   // quiet this long before a hint appears or re-appears
export const DONE_MS = 900;     // how long the tick stays
export function useHint(screen: HintScreen, opts: { eligible: readonly HintId[]; quiet: boolean }): {
  hint: HintId | null;          // the hint to draw now, or null
  phase: 'show' | 'done';
  progress: { done: number; total: number };   // over `eligible`
  notNow(): void;               // hide for this visit, count one skip
  stopAll(): void;              // "Skip tips"
};
export function useHintOn(id: HintId): boolean;   // true while that hint's bubble is on screen in phase 'show'
```

Behaviour the tests pin (the hook owns a per-mount `Visit` in a ref and the current hint in state):
- Nothing is picked until both `useHints.persist.hasHydrated()` and `useTips.persist.hasHydrated()` are true.
- A hint is picked only after `quiet` has been true for `QUIET_MS` without a break; `hint` is `null` whenever `quiet` is false, but the current pick is kept and returns after another `QUIET_MS` of quiet. Hiding this way counts no skip and does not add to `visit.shown` twice.
- When the current hint becomes done in the store: `phase` is `'done'` for `DONE_MS`, then `hint` is `null`, then the next pick may happen (after `QUIET_MS`).
- When another hint becomes done, nothing visible changes.
- `notNow()` → store `skipped(id)`, `visit.skipped = true`, `hint` null for the rest of the mount.
- `stopAll()` → store `stopAll()`, `hint` null.
- `useHintOn` reads a tiny non-persisted zustand slice the hook writes (`shown: HintId | null`), cleared on unmount.

- [ ] **Step 1: Write the failing tests** with `jest.useFakeTimers()` and `renderHook`, one `it` per bullet above, plus Review Focus 1 (old store `seen: ['reader']`, new store empty, `quiet: true`, advance 10 s → `hint` stays `null`) and Review Focus 2 (current `reader.mode`, call `hintDid('reader.listen')` → `hint` still `'reader.mode'`, `phase` `'show'`; later picks never return `reader.listen`).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Write `useHint.ts` and `index.ts`**; point Settings at `resetAllHints`.
- [ ] **Step 4: Run** `npx jest src/features/hints __tests__/app/settings-screen.test.tsx --forceExit` → PASS.
- [ ] **Step 5: Commit** `feat(hints): one hint at a time, at a quiet moment`.

---

### Task 3: The bubble and the pulse

**Files:**
- Create: `mobile/src/features/hints/HintBubble.tsx`, `mobile/src/features/hints/HintPulse.tsx`, `mobile/src/features/hints/swiftPulse.ts`
- Modify: `shared/strings/en.json`, `ar.json`, `ha.json` (add `hintNotNow`, values copied from `firstRunNotNow`), then `npm run gen` in `shared/`; `mobile/src/copy.ts` only if the generator does not expose the key by itself
- Test: `mobile/src/features/hints/__tests__/bubble.test.tsx`

**Interfaces (produces):**

```ts
export function HintBubble(props: {
  id: HintId; title?: string; body: string; phase: 'show' | 'done';
  progress?: { done: number; total: number };       // dots; omitted → no dots
  arrow?: { side: 'top' | 'bottom'; x?: number };   // x in points from the bubble's left edge; omitted x → centred; omitted arrow → none
  motif?: 'tap';                                    // a small finger-tap mark inside the bubble (reader.ayah)
  onNotNow(): void; onStopAll?(): void;             // onStopAll omitted → no "Skip tips"
  style?: StyleProp<ViewStyle>;
}): JSX.Element;
// testIDs: `hint-${id}`, `hint-${id}-not-now`, `hint-${id}-stop`, `hint-${id}-tick`, `hint-${id}-dots`, `hint-${id}-arrow`

export function HintPulse(props: { on: boolean; radius?: number; children: ReactNode; style?: StyleProp<ViewStyle> }): JSX.Element;
// React Native: scale 1 ↔ 1.06 on a 900 ms ease loop plus a ring in the accent colour; still ring when Reduce Motion; renders children untouched when !on

export function swiftPulse(on: boolean, reduceMotion: boolean): BuiltInModifier[];
// SwiftUI controls: [] when !on; a still accent `strokeBorder`/`overlay` ring when reduceMotion; otherwise ring + `scaleEffect` driven by a repeating `Animation.easeInOut`.
// If the installed @expo/ui cannot repeat an animation by itself, export `useBeat(on): boolean` (flips every 900 ms while on) and take it as a third argument.
```

Look and motion: same paper, border and type tokens as the card in `mobile/src/features/reader/ReaderTips.tsx` (max width 420); enters with fade + 8 pt slide from the arrow side over ~220 ms, leaves with a fade; in phase `'done'` the buttons are replaced by a tick (`Icon name="check"`) and the bubble fades out. Labels: "Not now" = `copy.hintNotNow`, "Skip tips" = `shellText.skipTips`. On appearing it calls `AccessibilityInfo.announceForAccessibility(title ? `${title}. ${body}` : body)` once per id.

- [ ] **Step 1: Write the failing tests**: renders title and body; Not now and Skip tips call their handlers; no `-stop` button without `onStopAll`; phase `'done'` shows `-tick` and no buttons; dots show `done` filled of `total`; arrow absent without the prop; announces once on mount and not again on re-render; with `useReducedMotion` mocked true the bubble mounts with no entering animation (assert via the prop/style the implementation exposes) and `HintPulse` renders a ring with no running animation; `HintPulse on={false}` adds no ring; `swiftPulse(false, false)` is `[]` and `swiftPulse(true, true)` contains no `animation` modifier.
- [ ] **Step 2: Run** → FAIL. Add the string, `npm run gen`, write the three files.
- [ ] **Step 3: Run** `npx jest src/features/hints --forceExit`; `cd ../shared && npm run check && npm test` → PASS. Refresh the copy snapshot: `npx jest src/__tests__/copy.golden.test.ts -u --forceExit`.
- [ ] **Step 4: Commit** `feat(hints): the bubble and the breathing ring`.

---

### Task 4: The Reader

**Files:**
- Modify: `mobile/src/features/reader/ReaderTips.tsx` (becomes the Reader's user of `useHint` + `HintBubble`), `mobile/src/features/reader/ReaderShell.tsx`, `mobile/src/features/reader/dock/types.ts`, `dock/parts.tsx`, `dock/ReaderDock.tsx`, `dock/ReaderDockSwift.tsx`, `dock/ReaderRail.tsx`, `mobile/src/features/reader/ReaderHeader.tsx`, `swift/ReaderHeaderSwift.tsx`, `ReadingModeSwitch.tsx`, `swift/ReadingModeSwitchSwift.tsx`, `MushafLines.tsx:555`, `VerseTile.tsx:134`
- Create: `mobile/src/features/reader/dock/anchorX.ts`
- Test: `mobile/src/features/reader/__tests__/readerhints.test.tsx`, `mobile/src/features/reader/dock/__tests__/anchorX.test.ts`; update `mobile/src/ui/__tests__/empty-tips.test.tsx` where it asserts the old reader store

**Interfaces:**
- Consumes: `useHint`, `useHintOn`, `hintDid`, `HintBubble`, `HintPulse`, `swiftPulse`, `HINTS`, `hintText`.
- Produces:

```ts
// dock/types.ts, added to ReaderDockProps
/** The control a hint is pointing at; it breathes. */
hinted?: HintAnchor | 'listen' | null;

// dock/anchorX.ts
export type DockSlot = 'first' | 'meaning' | 'play' | 'panel' | 'listen';
/** Centre of a slot, in points from the bar's left edge, for a bar laid out as the docks do:
 *  6 pt padding, 2 pt gaps, Play 60 pt wide, the other slots sharing the rest equally. */
export function dockSlotCenter(slot: DockSlot, slots: readonly DockSlot[], barWidth: number): number | null; // null when the slot is absent

// ReaderTips.tsx
export function ReaderTips(props: {
  quiet: boolean; eligible: readonly HintId[];
  dock: { bottom: number; barWidth: number; slots: readonly DockSlot[]; rail: boolean; micShown: boolean };
  headerBottom: number;
  onHint?(id: HintId | null): void;     // lets ReaderShell pass `hinted` to the dock
}): JSX.Element | null;
```

Decisions:
- **Recording.** `hintDid('reader.ayah')` replaces `markTipSeen('reader')` in `MushafLines.tsx` and `VerseTile.tsx`. In `ReaderShell`'s `dockProps`: `onPlayPause` and `onListen` → `reader.listen`; `onTogglePanel` → `reader.page`; `onMic` → `reader.voice`. Surah name press in both headers → `reader.surah`. `changeReadingMode` in `ReadingModeSwitch.tsx` → `reader.mode` (one place serves both switches).
- **Eligible** (computed in `ReaderShell`): `reader.ayah` always; `reader.listen` always (Play is always drawn); `reader.mode` when the mode switch is drawn for this surface; `reader.surah` when the header (not the folded capsule) is the Reader's own; `reader.page` always; `reader.voice` only when `voiceReady`.
- **Quiet** = the negation of today's `hidden` expression at `ReaderShell.tsx:258`, and also `revealed` and `playState === 'idle'`.
- **Placement.** `aboveDock`: `bottom = dock.bottom + 12`, bubble centred over the bar; arrow `side: 'bottom'` at `dockSlotCenter` for `play`/`panel`, at `barWidth - 22` for `mic` when `micShown`; no arrow when the result is `null` or `dock.rail`. With the rail, the bubble sits bottom-end, left of the 96 pt rail. `underHeader`: `top = headerBottom + 8`, centred; `reader.mode` gets a centred `side: 'top'` arrow, `reader.surah` none. `reader.ayah` gets `motif: 'tap'` and no arrow.
- **Breathing.** `DockItem` and `PlayButton` (`parts.tsx`) wrap in `HintPulse`; `ReaderDockSwift`'s `Item`/`Play`/mic add `swiftPulse(...)` to their modifiers; `ReaderRail` passes through the same way. The headers and mode switches call `useHintOn('reader.surah')` / `useHintOn('reader.mode')` themselves.
- The old `voice`, `hidden`, `style` props of `ReaderTips` go; `ReaderShell` is its only caller.

- [ ] **Step 1: Write the failing tests.** `anchorX.test.ts`: `dockSlotCenter('play', ['first','meaning','play','panel','listen'], 496)` is `248`; with `['first','meaning','play','panel']` the Play centre is left of the middle and equals `6 + 2*w + 2*2 + 30` where `w = (496 - 12 - 60 - 3*2) / 3`; an absent slot → `null`. `readerhints.test.tsx` (render `ReaderTips` and the React Native `ReaderDock` with fake timers, stores reset in `beforeEach`): after `QUIET_MS` the first bubble is `hint-reader.ayah` with the "Tap any ayah" title; `hintDid('reader.ayah')` → tick, then after `DONE_MS + QUIET_MS` `hint-reader.listen` shows and `onHint` was called with `'reader.listen'`; pressing `dock-play` wired as in `ReaderShell` records `reader.listen`; Not now → no bubble for the rest of the mount and `skips['reader.ayah'] === 1`; `eligible` without `reader.voice` never shows it; `quiet: false` → no bubble and no skip counted, back after `QUIET_MS` of quiet (Review Focus 3); `dock.rail: true` → bubble has no `-arrow` (Review Focus 4); `ReaderDock hinted="play"` renders the ring around `dock-play` only.
- [ ] **Step 2: Run** `npx jest src/features/reader/__tests__/readerhints.test.tsx src/features/reader/dock --forceExit` → FAIL.
- [ ] **Step 3: Implement** in this order: `anchorX.ts`; dock `hinted` prop through the three docks; header and mode-switch breathing; recording calls; `ReaderTips`; `ReaderShell` wiring.
- [ ] **Step 4: Run** the two test paths, `npx jest src/ui/__tests__/empty-tips.test.tsx src/features/reader/dock --forceExit`, and `npm run typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(reader): hints point at the control and finish when you use it`.

---

### Task 5: Tafsir and Practice

**Files:**
- Modify: `mobile/src/ui/Tip.tsx`, `mobile/src/features/tafsir/TafsirSheet.tsx:266,408`, `mobile/src/features/practice/AllWords.tsx:97,147`, `mobile/src/features/practice/swift/AllWordsSwift.tsx:70,108`
- Test: `mobile/src/ui/__tests__/empty-tips.test.tsx` (rewrite its Tip cases)

**Interfaces:**
- Consumes: `useHint`, `hintDid`, `HintBubble`, `hintText`.
- Produces: `export function Tip(props: { id: 'tafsir.size' | 'practice.word'; hidden?: boolean }): JSX.Element | null` — same place in each layout as today; `quiet = !hidden`; draws `HintBubble` with no arrow, no dots and no "Skip tips". The unused `reader` entry and the `readerTip…readerTip4` steps leave `Tip.tsx` (the strings stay in `shared/`; removing keys is out of scope).

- [ ] **Step 1: Write the failing tests**: `<Tip id="tafsir.size" />` shows `copy.tafsirTip` after `QUIET_MS`; `hintDid('tafsir.size')` → tick then gone, and a fresh mount shows nothing; `hidden` → nothing; old store `seen: ['practice']` → `<Tip id="practice.word" />` never shows; Not now twice (two mounts) retires it.
- [ ] **Step 2: Run** → FAIL. **Step 3:** rewrite `Tip.tsx`; replace the three `markTipSeen` calls with `hintDid('tafsir.size')` / `hintDid('practice.word')` and the three `<Tip id=…>` ids.
- [ ] **Step 4: Run** `npx jest src/ui/__tests__/empty-tips.test.tsx src/features/hints --forceExit`; `grep -rn "markTipSeen" mobile/src mobile/app` shows only `mobile/src/state/tips.ts` → PASS.
- [ ] **Step 5: Commit** `feat(hints): tafsir and practice hints finish when you use them`.

---

### Task 6: Whole-change checks

- [ ] `cd shared && npm run check && npm test`
- [ ] `cd mobile && npm run typecheck && npx eslint src/features/hints src/features/reader src/ui/Tip.tsx src/features/tafsir src/features/practice src/features/settings`
- [ ] `npx jest --changedSince fix/child-menu-covers-lock --forceExit` — failures only in the known suites listed in Global Constraints.
- [ ] Write the device-check list into the handoff: breathing on the SwiftUI bottom bar and header, bubble position on iPhone / iPad portrait / iPad wide (rail), Reduce Motion, VoiceOver announcement, right-to-left (Arabic interface) arrow side.
