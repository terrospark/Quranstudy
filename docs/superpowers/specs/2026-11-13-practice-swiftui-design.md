# Practice SwiftUI: the quiz and every Practice sub-screen, fully native

## 1. Decisions (agreed with the user, 2026-11-12 and 2026-11-13)

The user asked to use SwiftUI "all through the Reader and Practice." The Reader half shipped first
(`2026-11-12-reader-swiftui-design.md`). This is the Practice half. Agreed:

1. **Everything under Practice becomes SwiftUI on iOS:** the quiz (all four modes and its
   summary), Words by surah, the practice-length sheet, and All words. The Practice tab itself
   is already SwiftUI.
2. **Every screen keeps its React Native version as the Android/web/jest fallback**, switched at
   runtime by `swiftUIScreens()`. Nothing built in Phase 5 is deleted.
3. **Shape:** a new pushed-screen base, `SwiftPage`, the counterpart to `SwiftScreen` (tabs) and
   `SwiftSheet` (sheets). Practice is the first user of it; spec §5 gives Practice flows a centred
   column about 608 pt wide on a tablet.
4. **Order:** after the Reader chrome was built; the user's device check of the Reader and this
   spec's own device gate (§8) still apply.

## 2. `SwiftPage`

`src/ui/swift/SwiftPage.tsx`, for a pushed or full-screen route that has no tab bar and no large
title:

- `View flex:1` in the page colour → `Host` (fills, `colorScheme`, `seedColor = accent`) →
  a `VStack` of: a fixed **top row**, then the **body**, then an optional **footer**.
- **Top row** (min height 52, built from scratch, not the system nav bar): `leading`, `middle`,
  `trailing` props. Back is a `SwiftIconButton` (`chevron.left`) with a 44 pt hit area; a close
  button is `xmark`. Props are nodes, so each screen decides.
- **Body**: a `ScrollView` painted with the page colour (`background(..., ignoresSafeAreaEdges:
  'all')`), content in a padded `VStack` with `column="narrow"` capping a 608 pt column on a
  tablet exactly as `SwiftScreen` does. `scroll={false}` gives a body that does not scroll, for
  a screen whose content is its own list.
- **Footer**: a pinned bar above the bottom safe area (Words by surah's Start button), outside the
  scroll view.
- No `NavigationStack`: expo-router's stack already owns navigation, and the system large title is
  wrong for these screens.

The sheets (`practice/length`) reuse `SwiftSheet` from the Reader work.

## 3. Shared logic

Each screen's state and actions move into a hook that both versions render from, as
`usePlaybackSheet` did for the Reader. The React Native screens become thin renderers of the same
hook, and keep all their existing tests.

- `useQuizSession(params)` (from `QuizSession.tsx`): the questions query, the reducer state, the
  answer mutation with its failure set and retry, the mastered count, audio lookup and autoplay,
  and the `restart`/`next`/`pick`/`retry` actions. Returns a small state machine:
  `{ phase: 'nolearner' | 'error' | 'loading' | 'empty' | 'question' | 'summary', … }`.
- `useWordsBySurah()` (from `WordsBySurah.tsx`): recent readings, the chosen range and the
  clamped custom steppers.
- `useAllWords()` (from `AllWords.tsx`): the debounced search, the filter, the paged list, `total`
  and `loadMore()`.

## 4. The screens

- **`QuizSwift`** (`/practice/quiz`, full-screen modal): `SwiftPage` with Close on the left and
  "N of M" in the middle. The question card is native: the prompt (`Text` with the app's own
  fonts through `font({ family, size })`: Amiri Quran 34 for an Arabic prompt, Crimson Pro 24 for
  an English one), four option `Button`s (bordered; after an answer the right one is prominent in
  `chipOn`, a wrong pick is outlined in the error colour, all disabled), and for audio a 64 pt
  circular play `Button` that stands in for the prompt when the word has a recording. Next is a
  `SwiftButton`. A failed save shows "Couldn't save this answer" with Retry. The summary is
  native: score, "+N mastered", Done and Practice again. Loading is a `ProgressView`; an error
  or an empty quiz is a `ContentUnavailableView`-style `SwiftError`.
- **`WordsBySurahSwift`** (`/practice/surah`): `SwiftPage` (Back, narrow column), the title and
  intro, "Choose from recent readings" cards (`SwiftCard`, selected = accent outline and the
  `isSelected` trait), "or choose a custom range" with the surah/from/to steppers, and the pinned
  Start practice button in the footer, outlined and disabled until a choice exists.
- **`LengthSheetSwift`** (`/practice/length`): `SwiftSheet` with the heading and two `SwiftButton`s.
- **`AllWordsSwift`** (`/practice/words`): `SwiftPage` (Back, title) with Custom practice and Quick
  practice, a native `TextField` (placeholder "Search words", `onTextChange`, 300 ms debounce as
  now), a segmented `Picker` for All/New/Learning/Mastered, the count, and the words as a
  `LazyVStack.ForEach` of rows (Arabic lemma, gloss, state chip). Paging: the last row carries an
  `onAppear` that calls `loadMore()`; 50 words a page is well within what a lazy stack handles.

## 5. Data and state

Unchanged: `src/api/vocab.ts`, the server routes, the ladder, the quiz reducer (`quiz.ts`), every
hook of the data layer. This is a presentation swap behind two extracted hooks.

## 6. Testing

- The extracted hooks keep their behaviour: the existing `quizsession`, `subscreens` and
  `practice-quiz` tests run unchanged against the React Native renderers.
- Each native screen gets the same route-level tests its RN twin has, driving the jest mock of
  `@expo/ui/swift-ui`, plus fidelity cases for what is new here: `SwiftPage`'s top row and footer,
  the option states, and the `TextField` and `onAppear` paging (the mock gains `TextField`, and
  `onAppear` is invoked by the test like `onTapGesture`).
- Native-only facts from the Reader work apply and are asserted where they can be: icon buttons
  get a 44 pt hit area (`SwiftIconButton hitArea`), a `Host` is given an exact size or
  `matchContents`, glass has a corner radius.

## 7. Out of scope, and why

- The Practice tab itself (already SwiftUI), the data layer, the ladder and the server.
- A native Arabic text surface: Quran text in the prompt and the lemma rows is a native `Text`
  set in Amiri Quran. Only Practice's own words are shown; no verse layout is rebuilt.
- The star sky and Memorize section, which stay as the tab already has them.

## 8. Execution

One plan, in this order:

1. `SwiftPage`, with fidelity tests; the `TextField` mock.
2. Extract `useQuizSession`, `useWordsBySurah`, `useAllWords`; the RN screens render from them
   with their tests unchanged.
3. `LengthSheetSwift` and `WordsBySurahSwift`.
4. `AllWordsSwift`.
5. `QuizSwift`.
6. Docs, the full gate and the device checklist.

**Device gate:** `QuizSwift` (task 5) is checked on the iPhone and iPad before the work is called
done. It is the screen with the most native state (locked options, audio, retry), and its first
build comes after `SwiftPage` has been seen working in tasks 3 and 4.

## 9. Rulings made while building

- `SwiftPage` insets its host from React Native by the safe areas; the SwiftUI side adds none, so nothing is counted twice.
- `useQuizSession` guards `pick()` with a per-question ref, so a double tap sends one answer.
- A shared `SwiftStepper` (also used by the Reader playback sheet) and a `selected` prop on `SwiftCard`.
- The All words search field is uncontrolled (placeholder + `onTextChange`).
