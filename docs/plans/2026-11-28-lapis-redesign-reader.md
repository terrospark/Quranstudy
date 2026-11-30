# Lapis Redesign Stage 3: Reader Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The reader switches between Study, Mushaf and Free roam in one tap, a touched word lights every word from its root, and the word, Listen, reciter, ayah and root screens match the prototype using only data the app already has.

**Architecture:** No new endpoints or stores of server data. One small in-memory store holds the touched word; each mounted ayah tile asks for its own roots (the existing `ayahRootsQuery`) only while a word is selected. Every other task restyles an existing screen and moves its hard-coded English into `shared/strings`.

**Tech Stack:** Expo SDK 58, React Native, `@expo/ui` SwiftUI twins, zustand, TanStack Query, Jest + React Native Testing Library.

**Spec:** prototype boards Reader, Root, Listen, Tafsir, Ayah, Reciters, States at https://claude.ai/artifact/3BrboNaD6fRTwQDCSK62LP, and the stage table in `docs/plans/2026-11-27-lapis-redesign-foundations.md`.

## Global Constraints

- Work only in `mobile/` and `shared/strings/`. No new dependencies, no new endpoints.
- Quran text is exactly what the API returns (`Verse.textUthmani`, word `textUthmani`), never truncated, never altered.
- Nothing invented: a number or label is shown only when the app has the data. Where the board shows something the app cannot know, leave it out.
- Mushaf and Free roam pages are not changed. Only Study, and the way to switch.
- Every user-facing string goes through `shared/strings/{en,ar,ha}.json`, then `npm run gen && npm run check` in `shared/`, a getter in `mobile/src/copy.ts`, sample args in `mobile/src/test-utils/copyFixtures.ts`, and the golden snapshot (`npx jest --ci=false -u src/__tests__/copy.golden.test.ts`).
- React Native and SwiftUI twins both change, each with tests.
- Contrast at least 4.5:1 in Lapis light and dark and with Increase Contrast; glass only when `useGlassOn()`.
- Arabic: `fontFamily: 'AmiriQuran'`, rtl, `accessibilityLanguage="ar"`, line height at least 2.25 times the size.
- Text scales to `MAX_FONT_SCALE` (2) at 320 pt wide without clipping. Touch targets at least 44 pt.
- One commit per task. Verify each with its own jest paths plus `npm run typecheck`.

## Decisions this plan makes (confirm or change before execution)

1. **The mode switch sits under the reader header in all three modes**, and hides with the header when the Mushaf chrome hides. The Layout row in reader settings stays.
2. **The word panel stays a sheet** (`/reader/word`), redrawn to the board. The board draws it inline over the page; the sheet already carries practice, known-word, highlight and tafsir actions.
3. **Root threads light only the ayat on screen.** Asking for roots of all 286 ayat of Al-Baqarah on one tap is too many requests. So the board's "N more in this surah" line is left out; the root row shows the Quran-wide count the API gives.
4. **The thread stays lit after the sheet closes**, until another word is touched, the same word is touched again, the mode changes or the reader closes.
5. **The Listen / Tafsir / Ayah pill row is not built.** The floating toolbar already has Audio, the header already has Tafsir, and a long press already opens ayah actions. The toolbar's "Audio" becomes "Listen".
6. **"Meanings" in the header toggles word meanings** (`showWordMeanings`), replacing nothing; the translation toggle stays on the toolbar.
7. **Root counts read "N words in M ayat" only on the root screen**, where the app has every occurrence. Elsewhere the existing "N times" stays.
8. **No "I have read today's portion" button.** The app marks ayat as they are read; a button would be a second, competing way.
9. **Left as they are in this stage:** reader settings sheet (it already has the ReaderSettings board's preview, four sections and every row), Tajweed legend, Choose Mushaf, Offline Mushaf, reader map, surah info, recall mode, voice commands, Now Playing pill. Loading and no-connection states already match the States board (`ShimmerList`, `ErrorCard` with `copy.errorVerses`).
10. **The Study page ends with a credit line** naming the translation actually shown (`translations[0].resourceName` from the API) and the Quranic Arabic Corpus for word meanings and roots. With translation hidden, only the Corpus half shows.
11. **The "Touch any word" hint shows once**, above the first ayah in Study, until the learner first touches a word (remembered in reader settings).
12. **Arabic and Hausa wording for new strings is the implementer's** and needs a speaker's review.

## Review Focus

1. A word with no root (particle, pronoun) is touched: no thread lights, no request per tile, the sheet says it has no root and offers no "See all" button.
2. Roots service down or offline: touching a word still plays it and opens the sheet; no error card appears in the page, nothing stays lit.
3. Mode switched while audio plays or a thread is lit: audio keeps its place, the thread clears, the reader opens the same ayah in the new mode.
4. Font scale 2.0 at 320 pt, Arabic and Hausa labels: the three mode labels and the sheet's root row wrap or shrink, never clip.
5. A root with one occurrence, and a root with thousands (for example ا ل ه): the root screen reads "1 word in 1 ayah" correctly and the long one scrolls without freezing.

---

### Task 1: Reading mode switch

**Files:**
- Create: `mobile/src/features/reader/ReadingModeSwitch.tsx`, `mobile/src/features/reader/swift/ReadingModeSwitchSwift.tsx`
- Modify: `mobile/src/features/reader/ReaderHeader.tsx`, `mobile/src/features/reader/swift/ReaderHeaderSwift.tsx`, `mobile/src/features/reader/ReaderScreen.tsx`, `shared/strings/{en,ar,ha}.json`, `mobile/src/copy.ts`
- Test: `mobile/src/features/reader/__tests__/readingmode.test.tsx`, `mobile/src/features/reader/__tests__/chromeswift.test.tsx`, `mobile/src/features/reader/__tests__/reader.test.tsx`

**Interfaces:**
- Produces: `ReadingModeSwitch()` and `ReadingModeSwitchSwift()` (no props; read and write `useReaderSettings` `layout` / `setLayout`); `export const MODE_SWITCH_HEIGHT = 52` from `ReadingModeSwitch.tsx`; strings `readingMode` "Reading mode", `readerModeStudy` "Study", `readerModeFreeroam` "Free roam" (Mushaf reuses `readerLayoutMushaf`).
- Order and values: Study → `'wordByWord'`, Mushaf → `'mushaf'`, Free roam → `'freeroam'`.

- [ ] **Step 1: Failing tests.** `readingmode.test.tsx`: "shows Study, Mushaf and Free roam with the current one selected" (`accessibilityState.selected`); "choosing Mushaf sets the layout to mushaf"; "the group is labelled Reading mode"; "labels carry no line limit and each cell is at least 44 pt high". `reader.test.tsx`: "the switch is under the header in every layout"; "content starts below the header and the switch" (top inset includes `MODE_SWITCH_HEIGHT`). `chromeswift.test.tsx`: the Swift header renders the switch and hides it when `revealed` is false.
- [ ] **Step 2: Run** `npx jest --ci src/features/reader/__tests__/readingmode.test.tsx` — FAIL, module not found.
- [ ] **Step 3: Implement.** RN: reuse `mobile/src/ui/Segmented.tsx` if it accepts three options and wraps; otherwise three equal `Pressable` cells in a row, container radius 24, padding 4, gap 4, selected cell on `j.card`. Swift: `Picker` with segmented style. Render it from both headers directly below the bar; add `MODE_SWITCH_HEIGHT` to every place `ReaderScreen.tsx` uses `HEADER_HEIGHT` for content inset.
- [ ] **Step 4: Run** `npx jest --ci src/features/reader` and `npm run typecheck` — PASS.
- [ ] **Step 5: Commit** `feat(mobile): switch between Study, Mushaf and Free roam from the reader`.

### Task 2: Root threads

**Files:**
- Create: `mobile/src/features/reader/rootThread.ts`, `mobile/src/features/reader/StudyNotes.tsx`
- Modify: `mobile/src/features/reader/VerseTile.tsx`, `mobile/src/features/reader/ReaderScreen.tsx`, `mobile/src/features/reader/readerSettings.ts`, `shared/strings/{en,ar,ha}.json`, `mobile/src/copy.ts`
- Test: `mobile/src/features/reader/__tests__/rootthread.test.tsx`, `mobile/src/features/reader/__tests__/wordcell.test.tsx`

**Interfaces:**
- Produces, in `rootThread.ts`:
  - `useRootThread`: zustand store `{ loc: string | null; touch(loc: string): void; clear(): void }`; `touch` on the current `loc` clears it. Not persisted.
  - `useThreadLetters(): string | null` — `useWordRoot(loc).data?.root?.letters ?? null`, disabled when `loc` is null.
  - `useThreadedLocations(verseKey: string): ReadonlySet<string>` — locations in that ayah whose `root?.letters` equals the thread letters; calls `useAyahRoots(verseKey, letters !== null)`; returns a shared empty set otherwise.

- Produces, in `StudyNotes.tsx`: `ThreadHint()` (string `rootThreadIntro` "Touch any word. Every word that grows from the same root lights up with it."; hidden once `useReaderSettings` `threadHintSeen` is true, which `touch` sets) and `StudyCredit({ translation }: { translation: string | null })` (strings `creditTranslation` "Translation: {name}.", `creditWordsAndRoots` "Word meanings and roots: Quranic Arabic Corpus."). Both render in Study only, as the list's header and footer.

- [ ] **Step 1: Failing tests.** In `reader.test.tsx`: "the hint shows above the first ayah until a word is touched, then never again"; "the credit names the translation the API returned, with footnote markup stripped"; "with translation hidden the credit names only the Corpus"; "neither shows in Mushaf or Free roam". `rootthread.test.tsx`: "touching a word lights the words in the ayah that share its root" (mock `useWordRoot` → letters `ع و ن`, `useAyahRoots` → two matching, one not); "a word with no root lights nothing and asks for no ayah roots" (`useAyahRoots` called with `enabled` false); "a failed roots request lights nothing and shows no error"; "touching the same word again clears the thread"; "clear() is called when the layout changes and when the reader unmounts". `wordcell.test.tsx`: "a threaded word is drawn with the gold thread style and says so to a screen reader" (accessibility hint from new string `rootThreadHint` "Shares a root with the word you touched"); "recall mode and pronounce-on-tap do not start a thread".
- [ ] **Step 2: Run** `npx jest --ci src/features/reader/__tests__/rootthread.test.tsx` — FAIL.
- [ ] **Step 3: Implement.** In `WordCell.onPress`, on the path that opens `/reader/word`, call `useRootThread.getState().touch(word.location)` first. The tile reads `useThreadedLocations(verseKey)` once and passes `threaded` to each cell. Thread style: background `j.goldFaint`, radius 8, the touched word additionally `j.accent` text; check both against 4.5:1 with the existing contrast helper. In `ReaderScreen`, clear on unmount and when `layout` changes.
- [ ] **Step 4: Run** `npx jest --ci src/features/reader` and typecheck — PASS.
- [ ] **Step 5: Commit** `feat(mobile): a touched word lights every word from its root`.

### Task 3: Word sheet to the board

**Files:**
- Modify: `mobile/src/features/reader/WordSheet.tsx`, `mobile/src/features/roots/WordRootSection.tsx`, `shared/strings/{en,ar,ha}.json`, `mobile/src/copy.ts`
- Test: `mobile/src/features/reader/__tests__/wordroot.test.tsx`, `mobile/src/features/reader/__tests__/wordsheet.test.tsx` (create if absent)

**Interfaces:**
- Consumes: `useWordRoot`, `useWordGrammar` (`line`), existing `copy.noRoot`, `copy.countTimes`.
- Produces: string `seeRootWords` "See all {n} {n, plural, one {word} other {words}} from this root".

- [ ] **Step 1: Failing tests.** "order is meaning, transliteration, Arabic, grammar line, root row, actions"; "the root row shows the spaced letters and `copy.countTimes(occurrences)`"; "the button reads See all 11 words from this root and opens /root/<letters>" (encoded); "a word with no root shows `copy.noRoot` and no button"; "when roots are unavailable the root row is absent and the rest of the sheet is intact"; "the Playground button is absent while `inMvp('playground')` is false".
- [ ] **Step 2: Run** the two test files — FAIL.
- [ ] **Step 3: Implement.** Values from the board: meaning 20/700; Arabic 40 px `j.accent`, line height 90; root row background `j.goldFaint`, radius 20, padding 16; button height 50, radius 25. Existing actions (known word, practice, highlight, tafsir) stay below under `copy.wordActionsTitle`.
- [ ] **Step 4: Run** `npx jest --ci src/features/reader src/features/roots` and typecheck — PASS.
- [ ] **Step 5: Commit** `feat(mobile): the word sheet leads with meaning and root`.

### Task 4: Header and toolbar wording

**Files:**
- Modify: `mobile/src/features/reader/ReaderHeader.tsx`, `mobile/src/features/reader/swift/ReaderHeaderSwift.tsx`, `mobile/src/features/reader/ReaderToolbar.tsx`, `mobile/src/features/reader/swift/ReaderToolbarSwift.tsx`, `shared/strings/{en,ar,ha}.json`, `mobile/src/copy.ts`
- Test: `mobile/src/features/reader/__tests__/readertoolbar.test.tsx`, `mobile/src/features/reader/__tests__/chromeswift.test.tsx`, `mobile/src/features/reader/__tests__/reader.test.tsx`

**Interfaces:**
- Produces strings: `readerMeanings` "Meanings"; `readerPortionProgress` "Today's portion: {done} of {total} read"; `listen` "Listen"; `showTranslation` / `hideTranslation` (reuse if already present); `bookmarkSave` "Save" (reuse if present); `back` (reuse if present).
- Header props gain nothing; the toggle reads `useReaderSettings` `showWordMeanings` / its setter directly.

- [ ] **Step 1: Failing tests.** "the header has a Meanings toggle whose checked state follows showWordMeanings, in Study only"; "pressing it flips the setting"; "the portion chip's spoken label comes from copy" (no literal "Today’s portion"); "the toolbar's centre button reads Listen and opens /reader/playback"; "no hard-coded English labels remain in the toolbar" (assert each label equals its `copy` value under a non-English fixture locale if the test utils support it, otherwise equality with `copy.*`).
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** in both twins. The Meanings toggle is a 44 pt control with `accessibilityRole="switch"`; when the header would not fit at 320 pt, the tafsir button stays and Meanings moves into the More menu via `readerMenuItems`.
- [ ] **Step 4: Run** `npx jest --ci src/features/reader` and typecheck — PASS.
- [ ] **Step 5: Commit** `feat(mobile): Meanings toggle and translated reader controls`.

### Task 5: Listen and Reciter sheets

**Files:**
- Modify: `mobile/src/features/reader/PlaybackSheet.tsx`, `mobile/src/features/reader/swift/PlaybackSheetSwift.tsx`, `mobile/src/features/reader/ReciterSheet.tsx`, `mobile/src/features/reader/swift/ReciterSheetSwift.tsx`, `mobile/src/features/reader/readerMenu.ts`, `shared/strings/{en,ar,ha}.json`, `mobile/src/copy.ts`
- Test: `mobile/src/features/reader/__tests__/playbacksheet.test.tsx`, `mobile/src/features/reader/__tests__/sheetsswift.test.tsx`, `mobile/src/features/reader/__tests__/readermenu.test.ts`

**Interfaces:**
- Consumes: `copy.listen` (Task 4), `usePlaybackSheet()` unchanged.
- Produces strings: `listenSubtitle` "{surah}, each word lights as it is recited"; `reciterSubtitle` "Choose whose recitation you hear". `readerPlayback`'s English value becomes "Listen".

- [ ] **Step 1: Failing tests.** "the sheet is titled Listen with the surah subtitle"; "the subtitle is left out when word highlighting is off" (the setting that draws the highlight box or glow); "order: Reciter, Play, Playback speed, Repeat each ayah, Repeat the range, English translation audio, When surah finishes, Sleep timer"; "every option that existed still exists" (range from/to included); reciter sheet: "title Reciter, subtitle from copy, the chosen reciter is marked selected"; same assertions on the Swift twins.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** Reorder and restyle only; no option is added or removed.
- [ ] **Step 4: Run** `npx jest --ci src/features/reader` and typecheck — PASS.
- [ ] **Step 5: Commit** `feat(mobile): Listen and Reciter sheets in the new layout`.

### Task 6: Ayah actions and Study this ayah

**Files:**
- Modify: `mobile/src/features/reader/AyahActions.tsx`, `mobile/src/features/tafsir/AyahStudy.tsx`, `shared/strings/{en,ar,ha}.json`, `mobile/src/copy.ts`
- Test: `mobile/src/features/reader/__tests__/ayahactions.test.tsx` (extend the existing ayah-actions test file if it has another name), `mobile/src/features/tafsir/__tests__/ayahstudy.test.tsx`

**Interfaces:**
- Produces strings: `ayahActionsTitle` "What you can do with this ayah"; `playFromHere` "Play from here"; `copyShareText` "Copy / share text"; `shareAyah` "Share ayah"; `markDone` "Mark done"; `rootsTab` "Roots"; `studyThisAyah` "Study this ayah" (reuse any that exist).

- [ ] **Step 1: Failing tests.** "the sheet is headed What you can do with this ayah"; "Practice Ayah in Playground is absent while `inMvp('playground')` is false and present when it is true" (mock `inMvp`); "order: highlight, Play from here, Words and roots, Tafsir, memorisation status, Copy / share text, Share ayah, Mark done"; "every label equals its copy value"; AyahStudy: "the third tab's label is `copy.rootsTab`"; "a root row shows the word, its meaning, the spaced root letters and `copy.countTimes(occurrences)`"; "a word with no root has no letters and no count".
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** Rows 48 pt high; no behaviour change beyond the Playground gate. The sheet's top shows the surah name and ayah number, the ayah's Arabic and its translation when those are already loaded. Move every remaining English literal in `AyahActions.tsx` (memorisation labels, recall ratings and their spoken labels included) into `shared/strings`; add to Step 1 a test that renders the sheet and finds no text outside `copy`.
- [ ] **Step 4: Run** `npx jest --ci src/features/reader src/features/tafsir` and typecheck — PASS.
- [ ] **Step 5: Commit** `feat(mobile): ayah actions and ayah study in the new layout`.

### Task 7: Root screen

**Files:**
- Create: `mobile/src/features/roots/rootSummary.ts`
- Modify: `mobile/src/features/roots/RootScreen.tsx`, `shared/strings/{en,ar,ha}.json`, `mobile/src/copy.ts`
- Test: `mobile/src/features/roots/__tests__/rootSummary.test.ts`, `mobile/src/features/roots/__tests__/rootscreen.test.tsx`

**Interfaces:**
- Produces: `rootSummary(detail: RootDetail): { words: number; ayat: number; surahs: number; perSurah: number[]; max: number; top: [chapter: number, count: number][] }` — `words` = `detail.occurrences`; `ayat` = distinct `verseKey` across all forms; `perSurah` has 114 entries; `top` is the five largest, ties by surah number. It replaces the `distribution` memo.
- Produces strings: `rootWordsInAyat` "{words} {words, plural, one {word} other {words}} in {ayat} {ayat, plural, one {ayah} other {ayat}}"; `rootEveryPlace` "Every place this root appears in the Quran"; `rootAcrossSurahs` "Across the 114 surahs"; `rootTheWords` "The {n} {n, plural, one {word} other {words}}"; `rootInItsAyat` "In its ayat"; `rootsCredit` "Roots: Quranic Arabic Corpus."; `back` (reuse).

- [ ] **Step 1: Failing tests.** `rootSummary.test.ts`: one occurrence → `{ words: 1, ayat: 1, surahs: 1 }`; two occurrences in one ayah count one ayah; a `verseKey` with a chapter outside 1–114 is ignored in `perSurah` but not in `words`; 5,000 occurrences complete (no assertion on time, just correctness). `rootscreen.test.tsx`: "the heading shows the letters and 1 word in 1 ayah for a single occurrence"; "sections appear in order: Across the 114 surahs, The N words, In its ayat"; "no hard-coded English: Back, Occurrences, Forms, Surahs, Go to …, Root meanings come from copy"; "the map has one spoken summary, not 114 elements"; "the credit line is shown"; "the unavailable and error states are unchanged".
- [ ] **Step 2: Run** `npx jest --ci src/features/roots` — FAIL.
- [ ] **Step 3: Implement.** Keep the forms and their ayah rows (`RootFormCard`); the list of forms must stay virtualised or rendered lazily for long roots — if it is a plain `ScrollView` of every occurrence today, render each form's first 20 ayat with a "Show more" row (`copy.showMore`, reuse or add).
- [ ] **Step 4: Run** `npx jest --ci src/features/roots` and typecheck — PASS.
- [ ] **Step 5: Commit** `feat(mobile): root screen shows where a root lives across the Quran`.

---

## After this stage

Stage 4 Learn screens, Stage 5 Memorize and recite aloud (starts with the on-device Arabic speech spike), Stage 6 profile, settings, onboarding and the completion ring. A device check is still owed for Stages 1 and 2 and will be owed for this one.
