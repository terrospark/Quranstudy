# Recite on the page: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to carry this out task by task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the recite card with recitation on the real mushaf page (the page writes itself as the learner
recites), opened from a small "Recite from memory" panel on the Memorize tab, with Liquid Glass controls on iOS 26.

**Spec:** `docs/superpowers/specs/2026-12-06-recite-on-the-page-design.md` (with the 2026-12-06 addendum below it).
**Prototype (look and motion):** https://claude.ai/artifact/LSM3Xsqs3Cy4R8vahBxjGz, boards "Memorize tab · SwiftUI +
Liquid Glass" and "Recitation · SwiftUI + Liquid Glass" (user chose the glass boards).

**Architecture:** The listening engine and tracker are unchanged except one addition (pauses in audio time). A new
full-screen route `app/recite.tsx` owns the session; the Memorize tab only shows the passage and today's result.
A dedicated, light page renderer draws the QCF V2 page with one memoised cell per word, so a recited word
re-renders itself and the word before it, nothing else. Animations run on the UI thread (Reanimated). On iOS 26
with glass on, the floating controls are SwiftUI islands (`@expo/ui`) using `glassEffect` inside a
`GlassEffectContainer`; elsewhere they use the app's `Glass kind="chrome"` fallback.

**Tech:** Expo 58, React Native (new arch), Reanimated 4.7, react-native-svg 15, `@expo/ui` ~58.0.28
(`GlassEffectContainer`, `glassEffect`, `glassEffectId`), zustand persist + AsyncStorage, React Query, Jest +
Testing Library.

## Decisions from the cross-check (performance first)

1. **Glass on floating controls only.** The glass Memorize board drew the tab's panels as glass. The app's own
   rule (`mobile/src/ui/Glass.tsx`, `SolidCard`: "glass belongs to the bars that float over content") and Apple's
   guidance agree, and a live blur inside a scroll view re-samples what is behind it every frame. So the tab's
   panels stay the solid sky panels; the tab bar already gets system Liquid Glass from `NativeTabs`; glass goes on
   the recite screen's close button, status capsule, style button, dock, star and peek capsule, which float over a
   still page.
2. **The session moves off the tab.** Today `ReciteSection` in `MemorizeOrbits.tsx` runs `useReciteSession`
   whenever the tab is focused, so the model and microphone are prepared while the learner only browses. The
   session now lives only in `app/recite.tsx`; preparing starts on mount and is hidden by the 0.6 s page turn.
3. **A light page renderer, not `MushafLine`.** `MushafLine`/`MushafWord` carry tajweed, marks, glow and highlight
   contexts the recitation does not use. `RecitePage` reuses only the fit maths (`mushafLayout.ts`) and the font
   loader (`qcfFont.ts`).
4. **Cells take plain values.** `useReciteSession` rebuilds the word objects on each shown snapshot (cheap: about
   50 small objects, and snapshots are shown only when the cursor, amber or correcting changes). Keeping old
   objects would need a ref read during render, which the React Compiler lint forbids; instead `ReciteWordCell`
   takes primitive props, so `memo` skips every cell whose word did not change. Locked by a render-count test
   like `features/reader/__tests__/perf.test.tsx`.
5. **Pauses in audio time.** Knots come from the tracker (gap between the previous word's end and this word's
   start in the audio), not from wall-clock gaps between snapshots, which carry the ~0.75 s detection latency.
6. **No continuous animation on the tab.** The prototype's breathing thumbnail is dropped: a forever-loop on a
   tab costs frames and battery for nothing. The star only turns while listening; every loop stops when the screen
   loses focus or reduced motion is on.
7. **No blur filters.** React Native cannot blur text on iOS. Ink-in = opacity 0 to 1 with scale 1.04 to 1
   (0.45 s); the smudge is a soft rounded view; ripples are two scaling rings.
8. **Font fetched once, early.** The panel's thumbnail needs the same QCF page font as the screen, so the tab
   calls `ensureQcfFont(page)` when the panel mounts; the screen then opens with the font ready.
9. **Page data from the shared cache.** `useVersesByPage(page)` (React Query) is the reader's own query, so a page
   the learner has read is already cached.
10. **Replay is data, not a re-run.** The finished recitation is a list of marks with audio times; replay walks it
    with one timer, re-rendering one cell per step.

## File structure

| File | Responsibility |
|---|---|
| `mobile/src/features/recite/engine/tracker.ts` (modify) | add `pausedBefore: boolean[]` to `TrackerSnapshot` |
| `mobile/src/features/recite/useReciteSession.ts` (modify) | stable word objects; `paused` per word; `seconds` per word for replay |
| `mobile/src/features/recite/reciteMarks.ts` (new) | pure: marks, summary counts, replay delays |
| `mobile/src/features/recite/page/recitePageModel.ts` (new) | pure: page verses to lines of cells (glyph, passage index, ayah end) |
| `mobile/src/features/recite/page/RecitePage.tsx` (new) | page frame, lines, faint ayat, header and page number |
| `mobile/src/features/recite/page/ReciteWordCell.tsx` (new) | one word: states, ink-in, nib, smudge, ripple, knot, gild |
| `mobile/src/features/recite/page/ReciteThread.tsx` (new) | finished thread (svg), beads, tappable marks |
| `mobile/src/features/recite/controls/ReciteControls.tsx` (new) | close, status, style button, dock, star, peek: fallback (RN + `Glass`) |
| `mobile/src/features/recite/controls/ReciteControlsSwift.tsx` (new) | same API, SwiftUI + Liquid Glass (iOS 26, glass on) |
| `mobile/src/features/recite/controls/RubStar.tsx` (new) | the eight-pointed star (svg) used by both |
| `mobile/src/features/recite/ReciteScreen.tsx` (new) | composes the screen; peek hold; page turn; replay; reduced motion |
| `mobile/app/recite.tsx` (new) | route; `fullScreenModal` in `mobile/app/_layout.tsx` |
| `mobile/src/features/recite/recitedToday.ts` (new) | zustand persist: today's result (marks) per passage |
| `mobile/src/features/recite/RecitePanel.tsx` (new) | Memorize tab panel: thumbnail, title, star, today's thread |
| `mobile/src/features/recite/page/PageThumbnail.tsx` (new) | static mini page (memoised) |
| `mobile/src/screens/practice/MemorizeOrbits.tsx` (modify) | `ReciteSection` renders `RecitePanel`, no session |
| `shared/strings/{en,ar,ha}.json` (modify) | new strings |
| `mobile/src/features/recite/ReciteCard.tsx` (modify) | keep `ReciteWords` (hifz test); remove `ReciteCard` and its Swift twin once unused |

## Task 1: Pauses in the tracker (audio time)

**Files:** modify `mobile/src/features/recite/engine/tracker.ts`; test `mobile/src/features/recite/engine/__tests__/tracker.test.ts`.

- [ ] **Step 1: failing test.** In `tracker.test.ts`, feed the existing helpers a passage where word 2 starts
  2 600 ms after word 1 ends and word 3 follows at once. Expect
  `snapshot().pausedBefore` to be `[false, true, false, …]`. Add a second case: a word credited ahead
  (`creditAhead`) never gets a pause. Use the file's existing event builders; do not invent new fixtures.
- [ ] **Step 2:** `cd mobile && npx jest src/features/recite/engine/__tests__/tracker.test.ts -t pausedBefore` → FAIL.
- [ ] **Step 3: implement.**
  ```ts
  // types: TrackerSnapshot
  /** The learner stopped for KNOT_MS or more (audio time) before saying this word. */
  pausedBefore: boolean[];
  ```
  ```ts
  export const KNOT_MS = 2500; // in reciteTiming (next to PAUSE_MS), tuned on device
  const pausedBefore: boolean[] = new Array(count).fill(false);
  function said(startMs: number, endMs: number) {
    pausedBefore[cursor] = cursor > 0 && lastSaidEndMs !== null && startMs - lastSaidEndMs >= KNOT_MS;
    states[cursor] = tries >= CORRECT_AFTER_TRIES ? 'helped' : 'said';
    // …unchanged
  }
  // caller (word match):  said(heard[pos + seg.from]!.startMs, endMs);
  // snapshot():            pausedBefore: [...pausedBefore],
  // restart/reset:         pausedBefore.fill(false)
  ```
- [ ] **Step 4:** run the tracker tests and the stream fixtures: `npx jest src/features/recite/engine` → PASS.
- [ ] **Step 5:** commit `feat(recite): tracker notes pauses before words in audio time`.

## Task 2: Stable word objects and per-word data in the session

**Files:** modify `mobile/src/features/recite/useReciteSession.ts`, `engine/tracker.ts`; tests beside them.

- [x] Done differently (see decision 4): words carry `paused` and `corrected` (tracker `corrected[]`: said for
  the learner after three tries, as opposed to a peek). (Original steps below kept for reference.)
- [ ] **Step 1: failing tests.** `words[i].paused` mirrors `pausedBefore`; `corrected` set only by a correction.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: implement.** Add `paused: boolean` to the word type. Replace the `words` memo with a reducer
  that keeps a ref to the previous array and reuses an entry when `state`, `slipped` and `paused` are unchanged:
  ```ts
  const prevWords = useRef<ReciteView['words']>([]);
  const words = useMemo(() => {
    const prev = prevWords.current;
    const next = flat.map((w, i) => {
      const state = wordState(snap, i);
      const slipped = snap?.slipped[i] ?? false;
      const paused = snap?.pausedBefore[i] ?? false;
      const old = prev[i];
      return old && old.key === w.key && old.state === state && old.slipped === slipped && old.paused === paused
        ? old
        : { ...w, state, slipped, paused };
    });
    prevWords.current = next;
    return next;
  }, [flat, snap]);
  ```
  Also return `tries` (from the snapshot) for the smudge depth.
- [ ] **Step 4:** `npx jest src/features/recite` → PASS. **Step 5:** commit `perf(recite): keep unchanged word objects between snapshots`.

## Task 3: Marks, summary and replay (pure)

**Files:** create `mobile/src/features/recite/reciteMarks.ts`; test `mobile/src/features/recite/__tests__/reciteMarks.test.ts`.

- [ ] **Step 1: failing tests** for:
  ```ts
  export type MarkKind = 'pause' | 'slip' | 'peek' | 'saidForYou';
  export interface ReciteMark { index: number; kind: MarkKind }
  /** One mark per kind per word, in passage order. 'helped' after a correction is saidForYou, else peek. */
  export function marksOf(words: ReciteView['words'], corrected: ReadonlySet<number>): ReciteMark[];
  export function countMarks(marks: readonly ReciteMark[]): Record<MarkKind, number>;
  /** Replay pace: 230 ms per fluent word, 800 ms for helped or said-for-you, 1 100 ms after a pause. */
  export function replayDelays(words: ReciteView['words'], corrected: ReadonlySet<number>): number[];
  ```
  Cases: no marks; the prototype's run (2 pauses, 1 slip, 2 peeks, 1 said for you); a word both paused and
  slipped yields two marks.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement (the session records `corrected` indices when the snapshot's
  `correcting` flips on; add that set to the view in this task). **Step 4:** PASS. **Step 5:** commit.

## Task 4: Strings

**Files:** `shared/strings/en.json`, `ar.json`, `ha.json`; copy fixtures in `mobile/src/__tests__` (the existing
copy fixture pattern, see `reciteCorrectWord`).

- [ ] Add, with ICU plurals where counted: `reciteOpenPage` "Open the page and recite", `recitePanelTitle`
  "Recite from memory", `recitePanelBody` "{n} ayat you know. Say them aloud and the page fills in.",
  `recitePanelPlace` "{surah} {from}–{to}, page {page}", `reciteListeningAyah` "Listening, ayah {n}",
  `recitePaused` "Paused. Tap the star to carry on.", `reciteTakeYourTime` "Take your time.",
  `reciteJoining` "Joining ayah {from} to {to}. Take your time.", `reciteNotQuite` "Not quite. Say that word again.",
  `reciteOnceMore` "Once more.", `reciteListen` "Listen. The reciter is saying the word.", `recitePeek`
  "Press and hold to peek", `reciteWatch` "Watch your recitation", `reciteDoneClean` "Recited from memory, with
  nothing missed.", `reciteDoneSummary` (pauses, slips, peeks, said-for-you, each pluralised, joined),
  `reciteRecitedToday` "Recited today.", mark labels `reciteMarkPause` "You paused before {word}" etc.,
  `reciteStyle` "Mushaf style".
- [ ] Arabic and Hausa written by hand (no machine-translation placeholders); run
  `node shared/scripts/strings.mjs` then `node shared/scripts/strings.mjs --check`; update the copy golden with
  `npx jest copy -u` and check the diff adds only these keys. Commit `feat(recite): strings for reciting on the page`.

## Task 5: Page model (pure)

**Files:** create `mobile/src/features/recite/page/recitePageModel.ts`; test `.../page/__tests__/recitePageModel.test.ts`.

- [ ] **Step 1: failing tests** with page 3 verses (fixture saved from `api.quran.com /api/v4/verses/by_page/3`
  with `code_v2,line_number`, words of 2:6–2:16, kept small: glyph, line, verse key, char type):
  ```ts
  export interface PageCell { key: string; glyph: string; verseKey: string; end: boolean; passageIndex: number | null }
  export interface PageModel { page: number; lines: PageCell[][]; centered: boolean[]; ayahEnds: Record<string, string> }
  export function recitePageModel(verses: readonly Verse[], page: number, passageKeys: readonly string[]): PageModel;
  /** The pages a passage touches, in order. */
  export function passagePages(passage: RecitePassage): number[];
  ```
  Expect 15 lines; passage indices 0…50 in reading order exactly over 2:8–2:12 word cells; end markers have
  `passageIndex: null`; `passagePages` of 2:8–2:12 is `[3]`; a passage over pages 3–4 gives `[3, 4]`.
- [ ] Use `codeV2`/`v2Page` and `lineNumber`; centred lines from `isMushafLineCentered` (`MushafLines.tsx`).
- [ ] **Step 2–5:** FAIL, implement, PASS, commit.

## Task 6: The page and its word cells

**Files:** create `page/RecitePage.tsx`, `page/ReciteWordCell.tsx`; test `page/__tests__/recitePage.test.tsx`.

- [ ] **Failing tests first:** (a) other ayat render at 18% ink; hidden passage words render no glyph text (the
  accessibility label holds only recited text); (b) **render count**: mock `ReciteWordCell`'s inner render the way
  `features/reader/__tests__/perf.test.tsx` counts word cells; saying one word re-renders exactly 2 cells; a status
  change re-renders 0 cells; (c) reduced motion renders no `Animated` entering props.
- [ ] `RecitePage` props: `model`, `words` (session words by passage index), `style` (`getMushafStyle`), `fit`
  (from `mushafLayout.ts` with the QCF glyph widths, font loaded via `ensureQcfFont`), `focusIndex`, `gilded`
  (set of finished ayat), `onLongPressStart/End`. Frame: double rule border in `style.rule`, header row with
  surah name and juz, page number below; paper grain is a single tiled PNG asset (not per-cell).
- [ ] `ReciteWordCell` = `memo` with primitive props only: `glyph, family, fontSize, lineHeight, ink, accent,
  rule, state, paused, tries, faint, gild, focus, reduced`. Behaviour per the spec table: said = `FadeIn`-style
  entering (opacity, scale 1.04 to 1, 450 ms); thread = 1.5 px bottom border in `rule` at 55%; current = nib
  (6 px dot, one looping `withRepeat` opacity, started only when `state === 'current'`); retry = smudge view with
  opacity `0.12 * tries`; correcting = two rings (`withTiming` scale 0.6 to 2.2, staggered 300 ms) then the
  glyph in `accent`; helped = glyph in `accent`; paused = 7 px hollow ring on the thread at the cell's right edge;
  gild = one-shot background glow, delay `0.06 s * position in ayah`.
- [ ] Run `npx jest src/features/recite/page` → PASS; commit `feat(recite): the mushaf page that writes itself`.

## Task 7: Controls (fallback and SwiftUI glass)

**Files:** create `controls/RubStar.tsx`, `controls/ReciteControls.tsx`, `controls/ReciteControlsSwift.tsx`;
tests `controls/__tests__/controls.test.tsx` and a fidelity test beside `mobile/src/ui/swift/__tests__/fidelity.test.tsx`.

- [ ] One props type for both:
  ```ts
  export interface ReciteControlsProps {
    status: string; listening: boolean; finished: boolean; stuck: boolean; peeking: boolean;
    ayat: { label: string; state: 'todo' | 'current' | 'done' }[];
    accent: string; dark: boolean; reduced: boolean;
    onClose(): void; onStar(): void; onStyle(): void; onPeekIn(): void; onPeekOut(): void; onWatch(): void;
  }
  ```
- [ ] `ReciteControlsSwift`: `Host` islands. Top: glass circle close (`glassEffect({ glass: { variant: 'regular',
  interactive: true }, shape: 'circle' })`), status in a glass capsule, "Aa" glass circle. Bottom:
  `GlassEffectContainer` holding the dock capsule (ayah markers + tinted-glass star) and, when `stuck`, the peek
  capsule with `glassEffectId('peek', ns)` so it morphs out of the dock; when `finished`, "Watch your recitation"
  takes the markers' place. Star: `glassEffect` tinted with `accent`, the rub el hizb drawn by `RubStar` in an
  `RNHostView`, rotation via `rotationEffect` animated only while `listening && !reduced`.
- [ ] `ReciteControls` (fallback): same layout with `Glass kind="chrome"` (`mobile/src/ui/Glass.tsx`), the star as
  a solid accent `RubStar`, Reanimated rotation only while listening.
- [ ] Choice in the screen: `useLiquidGlass() ? ReciteControlsSwift : ReciteControls`.
- [ ] Tests: labels and roles (buttons named "Close", "Mushaf style", "Start reciting"/"Pause"), peek button only
  when stuck, watch button only when finished, status is a live region. Commit.

## Task 8: The finished thread and replay

**Files:** create `page/ReciteThread.tsx`; test `page/__tests__/reciteThread.test.tsx`.

- [ ] Svg path across the width (`x = right - i/(n-1) * width`, gentle sine `y`), stroke `rule`, draw-in by
  animating `strokeDashoffset` (Reanimated `useAnimatedProps`, 1.6 s; none when reduced). Beads at each ayah start
  with the Arabic numeral (Readex Pro). Marks from `marksOf`: pause = hollow knot, slip = tick below, peek = accent
  dot above, said for you = accent ring. Each mark is a `Pressable` (44 pt hit slop) labelled with its string;
  pressing calls `onFocus(index)` and the page pulses that cell twice.
- [ ] Test: mark count and labels from the prototype run; pressing a mark calls `onFocus` with its index. Commit.

## Task 9: The screen and route

**Files:** create `ReciteScreen.tsx`, `mobile/app/recite.tsx`; modify `mobile/app/_layout.tsx` (add
`<Stack.Screen name="recite" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />` next to
`hifz-test`); test `__tests__/reciteScreen.test.tsx`.

- [ ] `ReciteScreen` takes the passage from `useRecitePassage()`, runs `useReciteSession(passage, isFocused)`,
  loads `useVersesByPage` for `passagePages(passage)`, shows the page holding the cursor word (page turn with
  Reanimated `rotateY` from the right edge, 0.6 s, on mount and when the cursor crosses a page), and wires the
  controls. Status line from the view: listening/paused/stuck/joining/retry/correcting/finished strings (Task 4).
- [ ] Peek: long press on the page (or the peek capsule) shows the cursor glyph at 55% accent; release calls the
  session's `peek()`. Allowed only while paused or stuck.
- [ ] Finished: saves `recitedToday` (Task 10), shows `ReciteThread`, "Watch your recitation" replays with
  `replayDelays` (one `setTimeout` chain, cleared on blur/unmount), the star restarts (`restart()`).
- [ ] Accessibility: the page is one element labelled with the recited text so far; status `accessibilityLiveRegion="polite"`
  and `AccessibilityInfo.announceForAccessibility` on change (iOS). Reduced motion from `useReducedMotion()`.
- [ ] The style button opens the existing `/mushaf-style` route; the page follows `useReaderSettings` style.
- [ ] Android: `support === 'unavailable'` keeps today's unavailable state and review button.
- [ ] Tests: opening shows the passage title; saying words (mocked session as in `useReciteSession.test.tsx`)
  inks cells; finishing shows the summary string and the thread; unmount clears timers (fake timers, no
  pending). Commit `feat(recite): recite on the page screen`.

## Task 10: The Memorize tab panel

**Files:** create `recitedToday.ts`, `RecitePanel.tsx`, `page/PageThumbnail.tsx`; modify
`mobile/src/screens/practice/MemorizeOrbits.tsx`; tests `__tests__/recitePanel.test.tsx`, update `recitecard.test.tsx`.

- [ ] `recitedToday` (zustand `persist`, AsyncStorage, same pattern as `features/memorize/memorizeReciter.ts`):
  `{ date: string; passageId: string; marks: ReciteMark[]; total: number } | null`, `save()`, `forPassage(id)`
  returning the entry only if `date` is today (local).
- [ ] `PageThumbnail`: `memo`, static, 124 pt wide, the same `recitePageModel` drawn at ~6.9 pt with the page font;
  passage cells blank (or inked with thread and accent peeks once recited today). No running animation.
- [ ] `RecitePanel`: solid sky panel (decision 1), thumbnail on the right overhanging the top by 30 pt, title,
  place line, body, star button (gold, `RubStar`), then today's thread (small `ReciteThread`, no draw-in) and
  "Recited today." summary when recited. Pressing the thumbnail or star pushes `/recite`. Calls
  `ensureQcfFont(page)` on mount (decision 8).
- [ ] `ReciteSection` renders `RecitePanel` with `useRecitePassage()` only; remove `useReciteSession` from the tab.
- [ ] Remove `ReciteCard`, `ReciteCardSwift` and their tests once nothing imports them; keep `ReciteWords`
  (used by `features/hifzTest/HifzTestSession.tsx`) by moving it to `features/recite/ReciteWords.tsx`.
- [ ] Tests: panel shows place and body; after `save()` shows "Recited today." with the counts; pressing opens
  `/recite`; the tab no longer mounts the session (spy on `useReciteSession`). Commit.

## Task 11: Verify and measure

- [ ] `cd mobile && npm run typecheck && npm run lint && npx jest` → all pass, except the two failures already known
  before this work (`ui/__tests__/nowplaying.test.tsx`, and reader `perf.test.tsx` only in a full run); state
  them if they still fail.
- [ ] `node shared/scripts/strings.mjs --check` passes.
- [ ] Build: push and tag `ios-build/dev-3` (GitHub macOS workflow), install, and check on the phone with the
  React Native perf monitor: UI and JS at 60 fps (120 on ProMotion) while reciting a 5-ayah passage; no frame
  drops on page turn; tab scroll smooth; Fatihah latency unchanged (~0.75 s median); battery: mic released on close.
- [ ] Tune `KNOT_MS` from a real recitation. Update the handoff note.

## Self-review

- Spec coverage: screen, word states, knots, ayah complete, peek, stuck, thread, replay, reduced motion,
  accessibility, strings, unchanged grading, Android, glass (addendum), Memorize panel (addendum). Open question 1
  (two pages) resolved: page turn when the cursor crosses (Task 9). Open question 2: `KNOT_MS` 2 500, tuned in Task 11.
- Types used across tasks: `ReciteView['words']` gains `paused` (Task 2) before Tasks 3, 6, 9 use it;
  `ReciteMark` (Task 3) before Tasks 8, 10; `PageModel` (Task 5) before Tasks 6, 10.
