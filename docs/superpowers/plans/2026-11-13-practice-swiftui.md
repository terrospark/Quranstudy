# Practice SwiftUI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On iOS, draw the vocabulary quiz, Words by surah, the practice-length sheet and All words in SwiftUI, with the existing React Native screens kept as the fallback.

**Architecture:** A new `SwiftPage` base (top row, body, optional pinned footer, narrow column) for pushed routes; `SwiftSheet` (from the Reader work) for the length sheet. Each screen's state moves into a hook that both renderers use (`useQuizSession`, `useWordsBySurah`, `useAllWords`), so behaviour is written once. Route files switch on `swiftUIScreens()`.

**Tech Stack:** Expo SDK 58, `@expo/ui/swift-ui` 58.0.27 (Host, VStack/HStack/ZStack, ScrollView, LazyVStack, Button, Image, Text, TextField, Picker, ProgressView; modifiers `onAppear`, `font`, `frame`, `background`), jest + RNTL v14 with the mock in `jest.setup.ts`.

**Spec:** `docs/superpowers/specs/2026-11-13-practice-swiftui-design.md`.

## Global Constraints

- The data layer (`src/api/vocab.ts`), `quiz.ts` (reducer), the server and the ladder do not change.
- Fallback: every Phase 5 React Native screen stays and renders from the same hooks; its existing tests (`quizsession`, `subscreens`, `practice-quiz`, `sections`) pass unchanged.
- Same accessible labels as the RN screens: "Close", "Back", "Start practice", "10 words"/"20 words", "Search words", filter radios "All/New/Learning/Mastered", "Decrease surah"/"Increase surah"/"…from ayah"/"…to ayah", option text, "Play", "Next", "Retry", "Done", "Practice again".
- Native facts to keep: label-less `Button` ignores `systemImage` (use `SwiftIconButton hitArea` for icon buttons, 44 pt); `glassEffect` needs `cornerRadius`; a `Host` needs an exact size or `matchContents`; `ProgressView` value is 0–1; container labels need `accessibilityElement('ignore')` (`tappable()` does it); `frame` cannot mix `height` with `maxWidth` in one call.
- Colours from `useJariya()`, fonts through `swiftFont` or `font({ family, size })` with names from `src/theme/type.ts` / `fonts.ts`.
- `mobile/` is never run through `prettier --write`; never stage `supabase/config.toml`; commit trailer from the latest reminder.
- Gate per task: the named tests with `--runInBand`; last task: full `npx jest --runInBand`, `tsc`, `eslint`, `expo export --platform ios`.

## Review Focus

1. A tap on an option twice, or on two options quickly: only the first counts and the answer is sent once (locked after the first pick, native and RN).
2. All words with 4,738 rows: no render of all rows at once; paging requests the next page once per last-row appearance, not repeatedly.
3. Search typed fast: one request per pause, the list never shows rows from a stale query.
4. The pinned Start button and the iPhone home indicator: the footer sits above the bottom safe area and never over the last card.
5. Deep link to `/practice/quiz` with no learner or a bad mode: the same calm states as the RN screen, no crash.

## Rulings recorded up front

- **Steppers are icon-button rows** (as `PlaybackSheetSwift`), not the native `Stepper`: same look as the React Native steppers, one jest mock, labels the existing tests expect. Cost if wrong: swap the control.
- **The route-level switch lives in each `app/practice/*.tsx`**, as the Reader's sheets do.
- **`QuizSession` keeps its file and its `Frame`**; only its logic moves out, so its tests do not change.

---

### Task 1: `SwiftPage` and the `TextField` mock

**Files:**
- Create: `mobile/src/ui/swift/SwiftPage.tsx`
- Modify: `mobile/src/ui/swift/index.ts`, `mobile/jest.setup.ts` (add `TextField`; make `onAppear` observable)
- Test: `mobile/src/ui/swift/__tests__/page.test.tsx`

**Interfaces:**
- Produces: `SwiftPage({ leading?, middle?, trailing?, footer?, column?: 'wide' | 'narrow', scroll?: boolean, testID?, children })`. `column` defaults `'narrow'` here (Practice) and behaves like `SwiftScreen`'s cap (`frame({ maxWidth: columnWidth + 2*margin })` then `frame({ maxWidth: Infinity, alignment: 'center' })`). `scroll` defaults true; false renders the body without a `ScrollView`. Test ids: `swift-page-top`, `swift-page-scroll`, `swift-page-content`, `swift-page-footer`.
- Mock: `TextField` renders an RN `TextInput` with `accessibilityLabel` from the modifier, `placeholder`, `value`, and forwards `onTextChange` to `onChangeText`. The modifiers mock already returns `{ $type, params }`; the `onAppear` handler is read from `params[0]` by tests.

- [ ] **Step 1: Write the failing tests.** The top row holds `leading`, `middle` and `trailing` in that order and is outside the scroll view; the body is inside `swift-page-scroll` painted with the page colour and `ignoresSafeAreaEdges: 'all'`; the footer is outside the scroll view and above the bottom safe-area padding; `column="narrow"` adds the two frame modifiers on a 1194 pt window and `"wide"` none; `scroll={false}` has no `swift-page-scroll`.
- [ ] **Step 2: Run to see them fail.** `npx jest src/ui/swift/__tests__/page.test.tsx`. Expected: FAIL, module missing.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run to see them pass,** then `npx jest src/ui/swift`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): SwiftPage, the pushed-screen base"`

### Task 2: Extract the three hooks

**Files:**
- Create: `mobile/src/features/practice/useQuizSession.ts`, `useWordsBySurah.ts`, `useAllWords.ts`
- Modify: `QuizSession.tsx`, `WordsBySurah.tsx`, `AllWords.tsx` (render from the hooks; markup and styles unchanged)
- Test: `mobile/src/features/practice/__tests__/hooks.test.tsx`; the existing practice suites pass unchanged

**Interfaces:**
- `useQuizSession(params: { mode: QuizMode; count: number; chapter?: number; from?: number; to?: number }): QuizView` where
  `QuizView = { phase: 'nolearner' } | { phase: 'loading' } | { phase: 'empty' } | { phase: 'error'; error: Error; retry(): void } | { phase: 'summary'; correct: number; total: number; masteredCount: number; practiceAgain(): void } | { phase: 'question'; index: number; total: number; question: QuizQuestion; picked: number | null; answered: boolean; arabicPrompt: boolean; audioUrl: string | null | undefined; pick(option: number): void; next(): void; saveFailed: boolean; retrySave(): void; playAudio(): void }`. It also pauses the chapter player on mount and autoplays an audio question's word once. `audioUrl` is `undefined` outside audio mode.
- `useWordsBySurah(): { recents: { read: ChapterRead; name: string; selected: boolean; choose(): void }[]; custom: { chapter: number; from: number; to: number; versesCount: number; setChapter(n); setFrom(n); setTo(n) }; chosen: Choice | null; start(): void; canStart: boolean; back(): void }`.
- `useAllWords(): { query: string; setQuery(q: string): void; filter: WordsFilter['state']; setFilter(f): void; words: VocabWord[]; total: number; error: Error | null; retry(): void; loadMore(): void; back(): void }` (`loadMore` is a no-op without a next page or while fetching).

- [ ] **Step 1: Write the failing tests** for the hooks with `renderHook`: quiz phases for no learner, loading, error, empty, question, summary after the last Next; a second pick of the same question is ignored and `mutate` runs once; a failed save sets `saveFailed` and `retrySave` re-sends; audio mode autoplays once per word and `audioUrl` is `undefined` in other modes; `useWordsBySurah` clamps from ≤ to ≤ versesCount and `start()` pushes `/practice/length?mode=meaning&chapter=&from=&to=`; `useAllWords` debounces `query` 300 ms, `loadMore` calls `fetchNextPage` once per page and not while fetching.
- [ ] **Step 2: Run to see them fail.** Expected: FAIL, modules missing.
- [ ] **Step 3: Extract** the logic from the three components into the hooks; the components render from them.
- [ ] **Step 4: Run to see them pass,** then `npx jest src/features/practice __tests__/app/practice-quiz.test.tsx --runInBand`. Expected: PASS, existing tests untouched.
- [ ] **Step 5: Commit.** `git commit -m "refactor(mobile): practice screens render from shared hooks"`

### Task 3: Length sheet and Words by surah

**Files:**
- Create: `mobile/src/features/practice/swift/LengthSheetSwift.tsx`, `WordsBySurahSwift.tsx`
- Modify: `mobile/app/practice/length.tsx`, `mobile/app/practice/surah.tsx` (switch)
- Test: `mobile/src/features/practice/__tests__/swiftscreens.test.tsx`

**Interfaces:**
- `LengthSheetSwift`: `SwiftSheet` with the heading `Text` and two `SwiftButton`s ("10 words", "20 words", `fill={false}` in an `HStack`); pushes `/practice/quiz?mode=…&count=…&chapter=&from=&to=` from the route params exactly as `LengthSheet` does.
- `WordsBySurahSwift`: `SwiftPage` (Back leading, narrow column) with the title, intro, "Choose from recent readings" `SwiftCard` rows (label `"{name}, Verses 1-N, {relative day}"`, selected = accent outline plus the `isSelected` trait), "or choose a custom range", three steppers (`SwiftIconButton hitArea` minus/plus around "Surah 7", "From ayah 3", "To ayah 6"), and the footer `SwiftButton` "Start practice", outlined and disabled until `canStart`.

- [ ] **Step 1: Write the failing tests** (the cases `subscreens.test.tsx` covers for the RN versions, against the mocked native tree): Start disabled until a recent card is chosen, then pushes the length sheet with that range; the custom steppers clamp; Back with no history replaces with `/memorize`; the footer is outside the scroll view; "20 words" pushes the quiz with the incoming params; "10 words" with none defaults the mode to meaning.
- [ ] **Step 2: Run to see them fail.** Expected: FAIL.
- [ ] **Step 3: Implement** and switch the two routes.
- [ ] **Step 4: Run to see them pass,** then `npx jest src/features/practice --runInBand`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): length sheet and Words by surah in SwiftUI"`

### Task 4: All words

**Files:**
- Create: `mobile/src/features/practice/swift/AllWordsSwift.tsx`
- Modify: `mobile/app/practice/words.tsx` (switch)
- Test: add to `swiftscreens.test.tsx`

**Interfaces:**
- `AllWordsSwift`: `SwiftPage` (Back leading, title "All words" middle, `scroll` true) with Custom practice and Quick practice `SwiftButton`s (`fill={false}`), a native `TextField` (placeholder and accessibility label "Search words", `onTextChange` → `setQuery`), a segmented `Picker` (label "Filter words", options All/New/Learning/Mastered), the count text, then `LazyVStack.ForEach` rows (Arabic lemma in Amiri Quran 20, gloss, state chip; one accessible element `"{lemma}, {gloss}, {State}"`); the last row has an `onAppear` that calls `loadMore()`.

- [ ] **Step 1: Write the failing tests:** shows the total and the words; typing "mercy" yields one `useVocabWords` call with `q: 'mercy'` after the debounce; choosing Mastered requests `state: 'mastered'`; invoking the last row's `onAppear` calls `loadMore` once; an error shows the retry; the buttons push `/practice/surah` and `/practice/length?mode=meaning`.
- [ ] **Step 2: Run to see them fail.** Expected: FAIL.
- [ ] **Step 3: Implement** and switch the route.
- [ ] **Step 4: Run to see them pass,** then `npx jest src/features/practice --runInBand`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): All words in SwiftUI"`
- [ ] **Step 6: Device gate.** Warm the bundle and hand over for the iPhone/iPad check of Words by surah and All words (the first uses of `SwiftPage`) before Task 5 is treated as done.

### Task 5: The quiz

**Files:**
- Create: `mobile/src/features/practice/swift/QuizSwift.tsx`
- Modify: `mobile/app/practice/quiz.tsx` (switch inside the valid-mode branch; the "nothing to practise" state is shared)
- Test: add to `swiftscreens.test.tsx`; the route test `practice-quiz.test.tsx` gains a case with `swiftUIScreens` true

**Interfaces:**
- `QuizSwift({ mode, count, chapter?, from?, to?, onClose })`: renders from `useQuizSession`. `SwiftPage` (Close leading, "N of M" middle, narrow, scrolling body). Phases: `nolearner`/`empty` → centred "Nothing to practise yet"; `loading` → `SwiftLoading`; `error` → `SwiftError` with retry; `question` → the prompt (`Text`, Amiri Quran 34 right-to-left for an Arabic prompt, Crimson Pro 24 otherwise) or, when `audioUrl` is a string, a 64 pt circular play `Button` (label "Play"); four option `Button`s (label = option text; bordered; once `picked !== null` all are disabled, the answer is `borderedProminent` in `chipOn`, a wrong pick keeps `bordered` tinted `j.error`); when `saveFailed`, the text "Couldn't save this answer" with a "Retry" `SwiftButton`; Next as a `SwiftButton` once answered; `summary` → score "N of M correct", "+N mastered" when any, Done and Practice again.

- [ ] **Step 1: Write the failing tests** (the cases `quizsession.test.tsx` covers, against the native tree): pauses the player on mount; question 1 of 2 with four options; a correct tap sends `{ lemma, correct: true }` once and shows Next; a second tap on any option does nothing and does not resend; a wrong tap outlines the chosen option and highlights the answer; Next advances and the last Next shows the summary "2 of 2 correct"; audio mode plays the word once on mount, the play button replays it, and a word with no recording shows the Arabic prompt and no play button; a failed save shows the message and Retry re-sends the same answer; no learner and a too-few-words error show the calm states; Close calls `onClose`.
- [ ] **Step 2: Run to see them fail.** Expected: FAIL.
- [ ] **Step 3: Implement** and switch the route.
- [ ] **Step 4: Run to see them pass,** then `npx jest src/features/practice __tests__/app/practice-quiz.test.tsx --runInBand`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): the vocabulary quiz in SwiftUI"`

### Task 6: Docs, device checklist and the full gate

- [ ] **Step 1:** README "Practice in SwiftUI" section; the Practice spec gains the rulings above; the Sand spec §4.6 scope line notes the Practice screens.
- [ ] **Step 2: Full gate.** `npx jest --runInBand && npx tsc --noEmit && npx eslint src __tests__ app && npx expo export --platform ios`. Expected: all green.
- [ ] **Step 3: Commit.** `git commit -m "docs: Practice SwiftUI notes"`
- [ ] **Step 4: Device checklist for the handover:** quiz in all four modes (audio plays, options lock, wrong answer shows the right one, retry on a dropped connection), Words by surah (recent card, steppers, pinned Start above the home indicator), the length sheet, All words (search, filter, scrolling the full list), iPad column width, dark mode.
