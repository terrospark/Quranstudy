# Grammar Practice screens (milestone 2) — implementation plan

> For agentic workers: execute task by task (superpowers:subagent-driven-development). Each task ends green
> (`npm test -- <paths>`, `npm run typecheck`) and with one commit. Steps use `- [ ]` checkboxes.

**Goal:** Learners practise Arabic grammar in the Practice tab: a Words | Grammar switch, a Grammar home listing
13 Grammar Topics, a topic page with its Rule Card, a Grammar Drill for all five Grammar Item types, and a
summary. iOS uses native SwiftUI screens; Android and web use React Native screens. Answers are recorded with
the milestone-1 server API.

**Architecture:** Same split as the Words quiz. Pure logic (`drill.ts`) → a hook that returns a phase-by-phase
view model (`useGrammarDrill`) → two thin renderers (RN and SwiftUI) that draw that view model. API access lives
in `mobile/src/api/grammar.ts` and follows `mobile/src/api/vocab.ts` (parsers never throw, `writeOrQueue` for
writes).

**Tech:** Expo ~58, RN 0.88, TypeScript, expo-router, @tanstack/react-query, zustand+AsyncStorage persist,
`@expo/ui/swift-ui`, jest (jest-expo).

**Out of scope (milestone 3):** grammar items in Review, the Next-up hero count, `include=grammar_item` on
`/reviews/due`.

## Baseline (feat/sand-redesign @ 147cf82)

`npm run typecheck` clean. `npx jest`: 8 suites / 18 tests already fail (player, prayer wall, audiopill, reader,
primitives components, settingsrow, app/read, app/tabs-layout). These are not ours; do not fix them, and do not
add new failures. Run the grammar/practice tests by path.

## Server contract (already merged)

- `GET /v1/grammar` → `{ version, topics: Topic[], items: Item[] }`.
  - Topic `{ id, level: 'beginner'|'intermediate', order, title, arabicTerm, transliteration, rule, examples: [{arabic, english}, {arabic, english}] }`.
  - Item base `{ id, topic, prompt, explanation, source: {kind:'invented'} | {kind:'quran', chapter, verse} }` plus by `type`:
    - `multiple_choice`: `arabic?`, `options[2..4]`, `answer`
    - `tap_word`: `words[2..12]`, `answer` (index into words)
    - `choose_ending`: `arabic` (contains `____`), `options`, `answer`
    - `build_sentence`: `english`, `tokens` (in correct order; the client shuffles)
    - `find_root`: `word`, `options`, `answer`
- `GET /v1/learners/:id/grammar/progress` → `{ topics: [{topic, new, learning, mastered}], items: [{item_id, state: 'learning'|'mastered', due_on}] }`.
- `POST /v1/learners/:id/grammar/items/:itemId/review` body `{ correct_first_try, used_hint, request_id, date? }` → `{ item_id, state, due_on, ... }`. 409 when request_id is reused for another item.

## Design requirements (apply to every UI task; checked in Task 9)

From the grilling session (user approved each with "go ahead"):

1. **Use the existing system only.** Themes Noor / Night Gold / Paper via `useJariya()`; AmiriQuran for Arabic,
   CrimsonPro for display/prompt text, Inter for UI. No new colours, no hard-coded hex. Islamic premium = calm
   space, beautiful Arabic, restrained ornament.
2. **Arabic never clips.** AmiriQuran, `writingDirection: 'rtl'`, line height ≥ 1.9 × font size (marks above and
   below), no `numberOfLines` on Arabic, no fixed heights on any text container.
3. **No overflow.** Everything that can grow scrolls or wraps: chips wrap (flex-wrap, `row-reverse` for Arabic),
   Rule Card lives in a scrolling sheet, explanation cards grow. Must hold on 320pt-wide screens at the largest
   accessibility text size, light and dark.
4. **No layout jumps.** The explanation area's space is reserved from the first render of a question (render an
   invisible placeholder of the same card; reveal with opacity), and the Next button is always mounted (disabled
   until answered).
5. **Targets ≥ 44pt**, accessibility labels on every chip/button, answers announced (`accessibilityValue`
   correct/incorrect, like `QuizSwift`).
6. **Haptics** through `mobile/src/haptics.ts` only (they already respect settings): right → `haptics.success()`,
   wrong → `haptics.warn()`, chip tap → `haptics.select()`, drill finished → `haptics.complete()`.
7. **Quran items** show a caption "Al-Fatiha 1:5" style (surah name from `useChapters()`, fall back to
   "Surah 1:5") and a thin accent border; invented sentences have no border.
8. Motion follows `mobile/src/theme/motion.ts` and respects reduce-motion.

## File map

| File | Responsibility |
|---|---|
| `mobile/src/api/grammar.ts` | types, parsers, `useGrammarCatalog`, `useGrammarProgress`, `useReviewGrammarItem` |
| `mobile/src/sync/outbox.ts` | add `'grammar_item_review'` to `OutboxWriteType` |
| `mobile/src/features/grammar/drill.ts` | pure: item selection, shuffling, answer checking, drill reducer, summary |
| `mobile/src/features/grammar/topics.ts` | pure: topic rows (mastery counts, Next tag, mastered star), source caption |
| `mobile/src/features/grammar/useGrammarDrill.ts` | hook → `DrillView` |
| `mobile/src/state/practiceSide.ts` | persisted `'words' | 'grammar'` |
| `mobile/src/features/grammar/*.tsx` | RN: `GrammarHome`, `GrammarTopicScreen`, `GrammarDrill`, `ItemBody`, `RuleCard`, `GrammarSummary` |
| `mobile/src/features/grammar/swift/*.tsx` | SwiftUI equivalents |
| `mobile/app/practice/grammar-topic.tsx`, `mobile/app/practice/grammar-drill.tsx` | routes |
| `mobile/src/copy.ts` | all new strings |

---

## Task 1: API client

**Files:** create `mobile/src/api/grammar.ts`, `mobile/src/api/__tests__/grammar.test.ts`; modify `mobile/src/sync/outbox.ts`.

- [ ] Types mirror the server contract: `GrammarTopic`, `GrammarItem` (discriminated union on `type`),
  `GrammarSource`, `GrammarCatalog {version, topics, items, byId: Map}`, `GrammarProgress {topics: Record<topicId,
  {new, learning, mastered}>, items: Record<itemId, {state, dueOn}>}`.
- [ ] `parseGrammarCatalog(json)` never throws: drops items whose shape is invalid for their type (answer out of
  range, missing fields, unknown type) and topics missing fields; sorts topics by level then `order`.
- [ ] `parseGrammarProgress(json)` never throws; missing → empty.
- [ ] `useGrammarCatalog()` — `useQuery` key `['grammar','catalog']`, staleTime 1 hour (server caches 1h).
- [ ] `useGrammarProgress(learnerId)` — key `['grammar','progress',learnerId]`, `LIVE_STALE_MS`, enabled with learner.
- [ ] `useReviewGrammarItem(learnerId)` — mutation input `{itemId, correctFirstTry, usedHint, requestId}`;
  body `{correct_first_try, used_hint, request_id, date: localDate()}`; `writeOrQueue` with type
  `'grammar_item_review'`, path `/v1/learners/${learnerId}/grammar/items/${encodeURIComponent(itemId)}/review`,
  offline fallback `{}`; onSuccess invalidate `['grammar','progress',learnerId]`. Reuse `createReviewRequestId` from vocab.ts.
- [ ] Tests: valid catalog parses; each invalid item kind is dropped not thrown; topic order; progress parse;
  `null`/garbage input returns empty catalog/progress.
- [ ] Commit `feat(mobile): grammar API client`.

## Task 2: Drill logic (pure)

**Files:** create `mobile/src/features/grammar/drill.ts`, `mobile/src/features/grammar/__tests__/drill.test.ts`.

```ts
export type DrillScope = { kind: 'topic'; topic: string } | { kind: 'mixed' };
export const DRILL_SIZE = 10;

/** Unseen items first, then items whose last result put them back in learning and are due, then the rest by due date. Mixed = topics the learner has started (any item with progress); empty list if none. Deterministic given `random`. */
export function pickDrillItems(catalog: GrammarCatalog, progress: GrammarProgress, scope: DrillScope, today: string, random: () => number, size = DRILL_SIZE): GrammarItem[];

export function shuffle<T>(xs: readonly T[], random: () => number): T[]; // Fisher–Yates, returns a copy

/** Per-question answer state. `answer` = what the learner has chosen so far. */
export type Answer =
  | { kind: 'choice'; picked: number | null }            // multiple_choice, choose_ending, find_root, tap_word
  | { kind: 'build'; order: number[]; pool: number[] };  // indices into the shuffled token list

export type QuestionState = {
  item: GrammarItem;
  /** build_sentence only: tokens in display order (shuffled, guaranteed not already correct when length > 1). */
  shuffled?: string[];
  answer: Answer;
  attempts: number;            // checks made
  firstTryCorrect: boolean | null; // set on the first check only
  usedHint: boolean;           // hint opened before the first check
  solved: boolean;
};

export type DrillState = { questions: QuestionState[]; index: number; finished: boolean };
export type DrillAction =
  | { type: 'pick'; option: number }       // choice types: picks + checks at once
  | { type: 'place'; token: number }       // build: pool → order
  | { type: 'unplace'; position: number }  // build: order → pool
  | { type: 'check' }                      // build: only when pool is empty
  | { type: 'hint' }
  | { type: 'retry' }                      // clears a wrong answer so the learner can try again
  | { type: 'next' };

export function initialDrillState(items: GrammarItem[], random: () => number): DrillState;
export function drillReducer(s: DrillState, a: DrillAction): DrillState;
export function isCorrect(q: QuestionState): boolean; // build: joined order equals tokens joined
export function drillSummary(s: DrillState): { correct: number; total: number; missed: QuestionState[]; byTopic: Record<string, number> };
```

Rules (each gets a test):
- [ ] `pick` on an unsolved choice question records it; first check sets `firstTryCorrect`; a wrong pick leaves
  `solved=false`; `retry` clears `picked`; a later right pick sets `solved=true` without changing `firstTryCorrect`.
- [ ] `pick` after `solved` is ignored.
- [ ] `hint` sets `usedHint` only if `firstTryCorrect === null` (hint after the first check does not change grading).
- [ ] build: `place`/`unplace` move indices; `check` is ignored while the pool is not empty; tapping placed
  tokens returns them in original pool position order.
- [ ] build shuffle never equals the correct order when tokens are not all identical (re-shuffle, max 10 tries,
  then rotate by one).
- [ ] `next` only advances when solved; past the last question sets `finished`.
- [ ] `pickDrillItems`: unseen before learning before mastered; never more than `size`; topic scope stays in
  topic; mixed only from started topics; mixed with no started topics → `[]`.
- [ ] Commit `feat(mobile): grammar drill logic`.

## Task 3: Topic list logic + practice side store + copy

**Files:** create `mobile/src/features/grammar/topics.ts` (+ test), `mobile/src/state/practiceSide.ts`; modify `mobile/src/copy.ts`.

- [ ] `topicRows(catalog, progress)` → per level, rows `{topic, total, mastered, started, complete, isNext}`.
  `total` = items in catalog for that topic (bank + corpus). `isNext` = first not-complete topic in list order
  (exactly one row, none if all complete). `complete` = mastered === total && total > 0.
- [ ] `sourceCaption(source, chapterName?)` → `"Al-Fatiha 1:5"` / `"Surah 1:5"` / `null` for invented.
- [ ] `practiceSide` zustand persist (`name: 'jariya.practiceSide'`, version 1) `{side: 'words'|'grammar', setSide}`, default `'words'`. Add to `mobile/src/state/reset.ts` if that file resets all stores (check it).
- [ ] Copy (all in `copy.ts`, English): `practiceWords`, `practiceGrammar`, `grammarMixedTitle` ("Mixed practice"),
  `grammarMixedBody` ("10 questions across topics you've started"), `grammarBeginner`, `grammarIntermediate`,
  `grammarMastered(n, total)` ("4 of 14 mastered"), `grammarNext` ("Next"), `grammarPractise` ("Practise this topic"),
  `grammarHint` ("Hint"), `grammarCheck` ("Check"), `grammarTryAgain` ("Try again"), `grammarNextQuestion` ("Next"),
  `grammarProgress(i, n)` ("3 of 10"), `grammarScore(c, n)` ("8 of 10"), `grammarRevisit` ("To revisit"),
  `grammarNewlyMastered(topic, n)`, `grammarTopicMastered(topic)` ("Mā shā' Allāh — you mastered Idafa!"),
  `grammarDone`, `grammarAgain` ("Practise again"), `grammarEmpty`, `grammarRuleTitle` ("The rule"),
  `grammarExamples` ("Examples"), a11y strings for chips ("Word 2 of 5: ٱلْحَمْدُ"), `grammarBuildAnswer`
  ("Your sentence"), `grammarRootLabel`.
- [ ] Commit `feat(mobile): grammar topic rows, practice side, copy`.

## Task 4: useGrammarDrill hook

**Files:** create `mobile/src/features/grammar/useGrammarDrill.ts` (+ test with mocked API hooks, like
`mobile/src/features/practice/__tests__/hooks.test.tsx`).

`DrillView` phases: `nolearner | loading | empty | error{retry} | question{...} | summary{...}`.
- question: `{index, total, question: QuestionState, caption: string|null, topic: GrammarTopic, answered, wasRight,
  dispatch helpers pick/place/unplace/check/hint/retry/next, hintOpen, closeHint, saveFailed, retrySave}`.
- [ ] On the first check of each question, call `useReviewGrammarItem` once with `{correctFirstTry, usedHint}`;
  never again for retries. Haptics: success/warn on every check; complete on finish.
- [ ] Save failures do not block the drill; `saveFailed` + `retrySave` resend with the same requestId.
- [ ] summary: `{correct, total, missed: {arabic, prompt, rightAnswer}[], newlyMastered: {topic, count}[],
  topicMastered: GrammarTopic[], done, practiceAgain}`. Newly mastered = compare progress snapshot at drill start
  with refetched progress after the last save settles.
- [ ] `rightAnswer` text: choice types → the option/word; build → tokens joined with spaces.
- [ ] Commit `feat(mobile): grammar drill hook`.

## Task 5: React Native screens (Android/web)

**Files:** create in `mobile/src/features/grammar/`: `GrammarHome.tsx`, `GrammarTopicScreen.tsx`, `RuleCard.tsx`,
`GrammarDrill.tsx`, `ItemBody.tsx`, `GrammarSummary.tsx`, tests in `__tests__/screens.test.tsx`; routes
`mobile/app/practice/grammar-topic.tsx` (`?id=`) and `mobile/app/practice/grammar-drill.tsx` (`?topic=` or
`?mixed=1`), each picking `swiftUIScreens() ? Swift : RN` (Swift components land in Task 6; until then import
the RN one for both).

- **GrammarHome** (embedded in the Practice tab, not a route): Mixed practice card (only when any topic started)
  → section headers "Beginner"/"Intermediate" → topic rows. Row: Arabic term (AmiriQuran 22, rtl, right-aligned)
  above English title (Inter-Medium 16), slim progress bar in `j.accent` (height 4, rounded), "4 of 14 mastered",
  "Next" pill on `isNext`, filled eight-point star glyph (`✦`-style shape drawn with react-native-svg, not an emoji)
  when complete. Whole row is one pressable (≥ 56pt) → `/practice/grammar-topic?id=`.
- **GrammarTopicScreen**: header with Arabic term (AmiriQuran 32) + transliteration + English title; `RuleCard`;
  primary button "Practise this topic" → `/practice/grammar-drill?topic=`.
- **RuleCard**: card with rule text (CrimsonPro 18, line height 1.5), "Examples" with each example's Arabic
  (AmiriQuran 26) and English. Rendered inline on the topic screen and inside a bottom sheet for Hint (use the
  app's existing RN sheet/modal pattern; find it with `grep -rn "Modal\|BottomSheet" mobile/src/ui`). Sheet content scrolls.
- **GrammarDrill**: top bar close (×) / "3 of 10" / Hint button; `ItemBody`; reserved explanation card; bottom
  row: "Try again" when wrong, "Check" for build (disabled until pool empty), "Next" when solved.
- **ItemBody** per type (Design requirements 2–4):
  - Arabic sentence card (`j.card`, radius as `Card` primitive); `____` rendered as a dotted-underline slot
    (split on `____`, render a `View` with dashed bottom border, width ~ 3em, inline in an rtl flex-wrap row);
    caption + accent border for Quran.
  - multiple_choice / choose_ending / find_root: full-width option buttons; Arabic options (detect Arabic letters
    `/[؀-ۿ]/`) in AmiriQuran 24, English in Inter 17; colours `j.chipOn` right / `j.error` wrong.
    find_root shows `word` large above options.
  - tap_word: chips in `flexDirection: 'row-reverse', flexWrap: 'wrap'`, each AmiriQuran 24.
  - build_sentence: English meaning (CrimsonPro italic 18) on top; answer row (min height 56, dashed border,
    row-reverse wrap) with placed chips; pool chips below; tap moves between them with `haptics.select()`.
- **GrammarSummary**: eight-point star outline (svg, accent stroke, scale-in 0.8→1 over motion duration, static
  under reduce-motion), score in CrimsonPro-SemiBold 34, newly-mastered lines, topic-mastered praise line, "To
  revisit" list (Arabic + right answer), Done / Practise again.
- [ ] Tests (react-native testing library, mocking API hooks): home renders both levels and Next tag; mixed
  card hidden with no progress; each item type renders and a right pick shows the explanation; build check
  disabled until all placed; summary lists missed items.
- [ ] Commit `feat(mobile): grammar practice screens (React Native)`.

## Task 6: SwiftUI screens (iOS)

**Files:** `mobile/src/features/grammar/swift/{GrammarHomeSwift,GrammarTopicSwift,GrammarDrillSwift,GrammarSummarySwift}.tsx`
(+ `__tests__/swift.test.tsx` mirroring `mobile/src/features/practice/__tests__/quizswift.test.tsx`); switch the two
routes to choose Swift on iOS.

- Same view model and design as Task 5, built from `mobile/src/ui/swift` (`SwiftPage`, `SwiftCard`, `SwiftButton`,
  `SwiftIconButton`, `SwiftChips`, `SwiftSheet`, `swiftFont`) and `@expo/ui/swift-ui`.
- Arabic text, chip rows and the `____` slot are RN views inside `SwiftRNHostView` (as `QuizSwift` does for
  Arabic) so wrapping/rtl behave exactly like Android. Options use SwiftUI bordered buttons like `QuizSwift`.
- Hint opens the Rule Card in a native sheet using `SwiftSheet`.
- GrammarHomeSwift is a section that `PracticeSwift` renders (Task 7), not a route.
- [ ] Commit `feat(mobile): grammar practice screens (SwiftUI)`.

## Task 7: Words | Grammar switch in the Practice tab

**Files:** modify `mobile/src/screens/practice/PracticeSwift.tsx`, `mobile/app/(tabs)/memorize.tsx`
(`MemorizeNative`), tests in `mobile/src/features/practice/__tests__/sections.test.tsx` / `swiftscreens.test.tsx`.

- [ ] Under the header and Next-up card, a segmented control Words | Grammar bound to `practiceSide`.
  iOS: SwiftUI `Picker` with `pickerStyle('segmented')` (as in `AllWordsSwift.tsx:79`). RN: `Segmented` from
  `mobile/src/ui/Segmented`.
- [ ] Words shows today's content unchanged; Grammar shows GrammarHome(Swift). Next-up card stays as is
  (grammar count is milestone 3). Guest practice (`GuestPractice`) is unchanged.
- [ ] Existing Practice tests still pass; new test: switching shows grammar topics and persists.
- [ ] Commit `feat(mobile): Words | Grammar switch in Practice`.

## Task 8: Docs

- [ ] Amend `docs/superpowers/specs/2026-11-17-practice-tab-redesign-design.md` with an addendum: Practice now has
  Words and Grammar sides (link ADR 0002 and this plan).
- [ ] Commit `docs: practice tab grammar addendum`.

## Task 9: Visual QA and design review (blocking)

- [ ] Run the app (iOS simulator + Android emulator; use the `run` skill / existing scripts in `mobile/scripts`).
  If a simulator is unavailable, say so and fall back to web for RN layout checks; do not claim iOS was checked.
- [ ] Screenshot matrix: smallest phones (iPhone SE 3rd gen; Android 360dp or narrower), largest accessibility
  text size, light + dark, each of: Grammar home, topic page with longest Rule Card (verb-tenses / kana-sisters),
  Hint sheet, one question of each type with the longest content (idafa.07 options, gender.10 Arabic,
  nominal-sentence.05 long token, idafa.13 7 tokens, naat.06 explanation), wrong + retry state, summary.
- [ ] Check every Design requirement; list failures and fix them; re-screenshot.
- [ ] Separate design review pass (reviewer subagent with the screenshots) judging: overflow/clipping, smoothness
  (no jumps), consistency with the Words quiz and sand design, "Islamic premium" restraint.
- [ ] Save the final screenshots under the scratchpad and report paths; do not commit them.
