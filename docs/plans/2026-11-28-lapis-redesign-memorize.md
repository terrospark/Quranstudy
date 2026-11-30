# Lapis Redesign Stage 5: Memorize Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Memorize tab becomes a place to recite: the learner says a passage aloud and each word appears as it is heard, entirely on the device. Progress, target and review move one tap away, in the new layout and in all three languages.

**Architecture:** Two pure modules do the thinking: `arabicMatch.ts` compares what was heard with the ayah's words (comparison only; the displayed text is never altered), and `recitePassage.ts` picks what to recite from the learner's own memorization data. A hook, `useReciteSession`, drives `expo-speech-recognition` through the existing guarded loader and exposes one flat view that the React Native card and its SwiftUI twin both draw. Recognition runs only with `requiresOnDeviceRecognition: true`; where the phone cannot do that for Arabic, the card says so and offers the existing reveal-to-check review instead. The plan, surah grid, target and review screens keep their hooks and server calls; only layout and wording change.

**Tech Stack:** Expo SDK 58, React Native, `@expo/ui` SwiftUI twins, `expo-speech-recognition` 58.0.1 (already installed), TanStack Query, Jest + React Native Testing Library.

**Spec:** Prototype boards Memorize, MemorizeDark, MemPlan, Review, ReviewDark at https://claude.ai/artifact/3BrboNaD6fRTwQDCSK62LP, and the stage table in `docs/plans/2026-11-27-lapis-redesign-foundations.md`.

## Global Constraints

- Change only `mobile/` and `shared/strings/`. No new dependencies, no new server endpoints.
- Quran text is shown exactly as the API returns it. Normalised forms exist only inside `arabicMatch.ts` for comparison and never reach the screen, storage or the network.
- **Nothing leaves the device.** Recognition starts only with `requiresOnDeviceRecognition: true` and `recordingOptions: { persist: false }`. If on-device Arabic is not available, recognition does not start at all. No transcript, audio or result is logged, stored or sent (CONTRIBUTING.md rule 5).
- The app never tells a learner their recitation was wrong. Speech recognition is not a tajwid or accuracy check; it only reveals words it heard. No score, percentage or "mistakes" count is shown.
- Reciting does not change any ayah's memorization status or review schedule. Only the learner's own taps do, as today.
- Nothing invented. Every number on screen comes from data the app already loads; a missing value means the line is left out.
- Every user-visible string goes through `shared/strings/{en,ar,ha}.json` → `npm run gen && npm run check` in `shared/` → a getter in `mobile/src/copy.ts` → sample args in `mobile/src/test-utils/copyFixtures.ts` → golden snapshot `npx jest --ci=false -u src/__tests__/copy.golden.test.ts`. Commit the regenerated `app/lib/l10n/generated/*.arb`. No module reads `copy` at load time (`src/i18n/__tests__/eagerCopy.test.ts`).
- Arabic and Hausa strings must contain the protected renderings in `shared/strings/protected-terms.json`. The Arabic and Hausa wording is the implementer's and needs a speaker's review.
- Where a screen has a SwiftUI twin today (Memorize tab, "Your memorizing"), both change in the same task, each with tests. Screens that are React Native only today stay so (decision 7).
- Contrast at least 4.5:1 in Lapis light and dark and with Increase Contrast. Right, wrong, current and helped states are never colour-only.
- Arabic uses `fontFamily: 'AmiriQuran'`, `writingDirection: 'rtl'`, `accessibilityLanguage="ar"`, and `arabicLineHeight(size)` from `mobile/src/theme/arabicLine.ts`.
- Text scales to `MAX_FONT_SCALE` (2) on a 320 pt wide screen without clipping. Touch targets at least 48 pt.
- One commit per task. Verify each task with its own jest paths and `npm run typecheck` in `mobile/`. Known red before this stage: `src/__tests__/config.test.ts`, `__tests__/app/account.test.tsx`.

## Decisions this plan makes (confirm or change before execution)

1. **The device spike is replaced by a runtime check, and the device test is owed.** The stage table asks for a spike on a mid-range Android phone first. No phone is available to the implementer, so the feature is built to ask the phone at run time (`isRecognitionAvailable()`, `supportsOnDeviceRecognition()`, and an Arabic locale in `getSupportedLocales().installedLocales`) and to stay off when any answer is no. Whether Arabic recitation is recognised well enough to be useful can only be judged on real phones before release. If it is not, `inMvp('recite')` switches the card off and nothing else in this stage depends on it.
2. **Recitation is hidden behind a new `inMvp('recite')` flag, on by default.**
3. **Where on-device Arabic is missing, the card explains and points to Review.** On Android it also offers "Download Arabic for offline use" (`androidTriggerOfflineModelDownload({ locale: 'ar-SA' })`), which is the system's own download. No cloud fallback exists.
4. **What the card asks the learner to recite comes from their own data:** the surah of the first ayah due today, else of the first ayah marked Learning, and within it the unbroken run of that learner's Learning or Memorized ayat starting there, at most 10 ayat. A learner with nothing marked gets Al-Fatihah 1–7, the prototype's passage. The 10-ayah limit is a design choice, not data.
5. **Matching is forgiving and forward-only.** Heard words are compared after stripping marks and unifying letter forms; a word is revealed when the next expected word, or one of the two after it, is heard (so a word the recogniser dropped does not stall the learner; skipped words are revealed with it). Nothing is ever un-revealed. "Show a word" reveals the next word and marks it as helped.
6. **The microphone permission text changes** in `mobile/app.json` to cover recitation. This is native configuration, so it takes effect in the next build, not over the air.
7. **Review, the surah ayah grid and the target form stay React Native on iOS,** as they are today. They are restyled and translated; no new SwiftUI twins are written for them in this stage.
8. **Review answers read "I struggled" and "I remembered"** in place of Hard and Good. The values sent to the server are unchanged.
9. **`/hifz` and `/memorize` keep working** and both show "Your memorizing". The Memorize tab itself now leads with the recite card, then two rows: "Your memorizing" and "Review and strengthen".
10. **The voice-command sheet is not touched** (it is behind "Voice commands" in the reader and still English); translating it is listed as a deferred minor.

## Review Focus

1. Recognition unavailable, permission denied, no on-device Arabic, or Expo Go (module absent): no crash, no recognition started, the card explains in words and Review still works.
2. Nothing leaves the device: every `start()` call carries `requiresOnDeviceRecognition: true` and `persist: false`; no transcript is stored, logged or sent; reciting changes no status.
3. Displayed Quran text is byte-for-byte what the API returned, including after matching, peeking and restarting; a repeated word in an ayah (for example in 1:1 and 1:3) reveals the right occurrence.
4. Font scale 2.0 at 320 pt, light and dark, Arabic and Hausa: the recite card, word blanks, the microphone and side buttons, the ayah grid and review buttons wrap and never clip; Arabic keeps its line height.
5. A learner with nothing memorized, nothing due, no target, or data that fails to load: no zero tiles, no "undefined", no invented passage beyond decision 4, and every error offers a retry.

---

### Task 1: Comparing heard words with the ayah

**Files:**
- Create: `mobile/src/features/recite/arabicMatch.ts`
- Test: `mobile/src/features/recite/__tests__/arabicMatch.test.ts`

**Interfaces:**
- `normaliseArabic(text: string): string` removes Quranic and ordinary marks (U+0610–061A, U+064B–065F, U+0670, U+06D6–06ED, tatweel U+0640), maps ٱ أ إ آ → ا, ى → ي, ة → ه, ؤ → و, ئ → ي, drops a standalone ء, and collapses whitespace.
- `heardWords(transcript: string): string[]` normalises then splits on whitespace, dropping empties.
- `advance(expected: readonly string[], from: number, heard: readonly string[], lookahead = 2): number` returns the new count of revealed words (≥ `from`, ≤ `expected.length`). `expected` is already normalised.
- `LOOKAHEAD = 2`.

- [ ] **Step 1: Write failing tests.** Marks are stripped from `بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ` to `بسم الله الرحمن الرحيم`; alif, ya and ta-marbuta forms unify; `advance` moves one word per matching heard word; an unrelated heard word moves nothing; a heard word matching the word two ahead reveals up to and including it; a heard word three ahead moves nothing; never goes past the end or below `from`; with `الرحمن الرحيم` appearing twice in the expected list, hearing it early does not jump to the later occurrence; an empty transcript returns `from`.
- [ ] **Step 2: Run** `npx jest --ci src/features/recite` and confirm the tests fail because the module is missing.
- [ ] **Step 3: Implement** the three functions as pure code with no imports from React or the API.
- [ ] **Step 4: Run** `npx jest --ci src/features/recite` and `npm run typecheck`.
- [ ] **Step 5: Commit** `feat(mobile): compare recited words with an ayah, on the device`.

### Task 2: Choosing the passage

**Files:**
- Create: `mobile/src/features/recite/recitePassage.ts`, `mobile/src/features/recite/useRecitePassage.ts`
- Test: `mobile/src/features/recite/__tests__/recitePassage.test.ts`, `mobile/src/features/recite/__tests__/useRecitePassage.test.tsx`

**Interfaces:**
- `pickPassage(progress: readonly AyahProgress[], due: readonly string[]): { chapter: number; from: number; to: number }` following decision 4. `MAX_PASSAGE_AYAT = 10`. With nothing marked: `{ chapter: 1, from: 1, to: 7 }`.
- `useRecitePassage(): { status: 'loading' | 'error' | 'ready'; passage: RecitePassage | null; retry: () => void }` where `RecitePassage = { chapter: number; surahName: string; from: number; to: number; ayat: { verseKey: string; number: number; words: { text: string; key: string }[] }[] }`. Words come from the verses query the reader already uses (`mobile/src/api/types.ts` `Word`), keeping only real words (no end-of-ayah markers), with `text` untouched.
- Uses `useHifz`, `useHifzDue` (`mobile/src/api/hifz.ts`), the chapters query and the existing verses-by-chapter query. Read those files for exact names before writing the test mocks.

- [ ] **Step 1: Write failing tests.** `pickPassage`: first due ayah's surah wins over a Learning one elsewhere; the run stops at the first ayah marked New or absent; the run is capped at 10; with no due ayat the first Learning ayah starts it; nothing marked gives Al-Fatihah 1–7. Hook: loading until progress and verses arrive; error with a retry that refetches the failed query; ready carries words exactly as the API sent them (assert string identity on a word with marks) and excludes the end marker; a guest (no learner) gets Al-Fatihah without waiting for progress.
- [ ] **Step 2: Run** `npx jest --ci src/features/recite` and confirm the new tests fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx jest --ci src/features/recite` and `npm run typecheck`.
- [ ] **Step 5: Commit** `feat(mobile): choose what to recite from the learner's own memorizing`.

### Task 3: The recite session

**Files:**
- Create: `mobile/src/features/recite/useReciteSession.ts`, `mobile/src/features/recite/reciteSupport.ts`
- Modify: `mobile/src/features/mvp.ts` (add `'recite'`, on), `mobile/app.json` (permission wording)
- Test: `mobile/src/features/recite/__tests__/useReciteSession.test.tsx`, `mobile/src/features/recite/__tests__/reciteSupport.test.ts`, `mobile/src/features/__tests__/mvp.test.ts` (or wherever `inMvp` is tested)

**Interfaces:**
- `reciteSupport(): Promise<'ready' | 'needs-download' | 'unavailable'>` using `loadSpeechRecognitionRuntime()` from `mobile/src/features/reader/speechRecognitionRuntime.ts`. `unavailable` when the loader returns null, `isRecognitionAvailable()` is false, `supportsOnDeviceRecognition()` is false, or any call throws. `needs-download` on Android when no installed locale starts with `ar`. `RECITE_LOCALE = 'ar-SA'`.
- `useReciteSession(passage: RecitePassage | null): ReciteView` with
  `ReciteView = { support: 'checking' | 'ready' | 'needs-download' | 'unavailable' | 'denied'; listening: boolean; words: { key: string; text: string; ayah: number; state: 'hidden' | 'current' | 'said' | 'helped' }[]; said: number; total: number; helped: number; complete: boolean; toggle: () => void; peek: () => void; restart: () => void; download: () => void }`.
- `start()` is called with exactly `{ lang: RECITE_LOCALE, interimResults: true, continuous: true, requiresOnDeviceRecognition: true, addsPunctuation: false, recordingOptions: { persist: false } }`.
- Each result event re-runs `advance` over the whole current transcript from the count held when listening started, so interim results that are later revised cannot double-count. `end` and `error` events set `listening` false. Unmount and passage change call `abort()`.
- `app.json`: microphone text "Jariya uses the microphone only while you speak a voice command or recite aloud. Nothing is recorded or sent." and speech text "Jariya uses on-device speech recognition for voice commands and to follow your recitation."

- [ ] **Step 1: Write failing tests** with the runtime loader mocked. Support: null runtime → unavailable; no on-device → unavailable; Android without Arabic installed → needs-download; a throwing call → unavailable. Session: `toggle` asks permission, then starts with the exact options above; permission refused → `support: 'denied'` and `start` never called; unavailable → `toggle` does nothing and `start` is never called; a result event reveals words and moves `current`; a revised interim result does not double-count; `peek` reveals one word as `helped` and counts it; `restart` hides everything and stops listening; reaching the last word sets `complete` and calls `stop()`; unmount calls `abort()`; no storage, network or logging mock is called at any point; the hifz mutation mock is never called.
- [ ] **Step 2: Run** `npx jest --ci src/features/recite src/features/__tests__` and confirm the new tests fail.
- [ ] **Step 3: Implement.** Subscribe with the module's `addListener` as `VoiceCommandSheet.tsx` does; read that file for the event names and shapes.
- [ ] **Step 4: Run** the same jest paths and `npm run typecheck`.
- [ ] **Step 5: Commit** `feat(mobile): follow a recitation with on-device speech recognition`.

### Task 4: The Memorize tab leads with reciting

**Files:**
- Create: `mobile/src/features/recite/ReciteCard.tsx`, `mobile/src/features/recite/swift/ReciteCardSwift.tsx`
- Modify: `mobile/app/(tabs)/memorize.tsx`, `mobile/src/screens/practice/MemorizeSwift.tsx` (tab use only), `mobile/src/features/guest/GuestTabs.tsx` if the guest Memorize text needs a string
- Test: `mobile/src/features/recite/__tests__/recitecard.test.tsx`, `mobile/__tests__/app/memorize.test.tsx`, `mobile/__tests__/app/memorize-swift.test.tsx`

**Interfaces:**
- `ReciteCard({ view, passage, onReview }: { view: ReciteView; passage: RecitePassage; onReview: () => void })` and the same props for `ReciteCardSwift`. Pure: no hooks that fetch.
- The tab screens call `useRecitePassage()` and `useReciteSession()` and draw: title, recite card (when `inMvp('recite')`), row "Your memorizing" → `/memorize`, row "Review and strengthen" → `/review`.

**Strings:** `reciteIntro` "{surah}. Recite aloud and each word appears as you say it.", `reciteReady` "Ready when you are", `reciteTapMic` "Tap the microphone and begin", `reciteListening` "Listening", `reciteProgress` "{said} of {total} words recited", `reciteHelped` "{n, plural, one {# word shown with help} other {# words shown with help}}", `reciteNoHelp` "Without any help", `reciteAllDone` "{n, plural, one {# ayah recited} other {All # ayat recited}}", `reciteStart` "Start reciting", `reciteStop` "Stop listening", `reciteShowWord` "Show a word", `reciteStartAgain` "Start again", `reciteHiddenWord` "Word {n}, hidden", `reciteHelpedWord` "shown with help", `reciteUnavailable` "This phone can't follow recitation on the device. You can still review from memory.", `reciteNeedsDownload` "Arabic speech isn't on this phone yet.", `reciteDownload` "Download Arabic for offline use", `reciteDenied` "Jariya needs the microphone to follow your recitation. You can allow it in Settings.", `reciteOpenSettings` "Open Settings", `recitePrivacy` "Your voice stays on this phone.", `yourMemorizing` "Your memorizing". Reuse `memorizeRowSubtitle`, `reviewAndStrengthen`, `tabMemorize`.

- [ ] **Step 1: Write failing tests**, `describe.each` over both twins. Hidden words show as blanks named by `reciteHiddenWord` and their Arabic is absent from the tree; said words show the exact API text; the current blank is marked in its spoken label, not only by colour; helped words carry `reciteHelpedWord`; status and sub lines for ready, listening, mid-way with and without help, complete; the microphone button is named Start/Stop and calls `toggle`; side button is "Show a word" then "Start again" when complete; unavailable, needs-download (button calls `download`) and denied (button opens settings) each show their text, no microphone, and a Review button calling `onReview`; the privacy line shows whenever the microphone does; Arabic line height ≥ 2.25×; all buttons ≥ 48 pt. Route tests: the tab shows the card and both rows; rows push `/memorize` and `/review`; with `inMvp('recite')` off there is no card and no recognition call; a guest still sees the guest screen.
- [ ] **Step 2: Run** `npx jest --ci src/features/recite __tests__/app/memorize.test.tsx __tests__/app/memorize-swift.test.tsx` and confirm they fail.
- [ ] **Step 3: Implement** both cards and the tab. In the twin, host the wrapping Arabic word row through `SwiftRNHostView` as the lesson screen does. Add the strings.
- [ ] **Step 4: Run** the same jest paths and `npm run typecheck`.
- [ ] **Step 5: Commit** `feat(mobile): Memorize opens on reciting aloud`.

### Task 5: Your memorizing

**Files:**
- Modify: `mobile/src/screens/practice/MemorizeWorkspaceNative.tsx`, `mobile/src/screens/practice/MemorizeSwift.tsx`, `mobile/src/features/memorize/SummaryChips.tsx`, `mobile/src/features/memorize/TargetCard.tsx`, `mobile/src/features/memorize/QuranSky.tsx`, `mobile/src/api/hifz.ts` (`targetLabel`), `mobile/app/memorize/index.tsx`, `mobile/app/hifz.tsx`
- Test: `mobile/src/features/memorize/__tests__/memorize.test.tsx`, `mobile/src/screens/practice/__tests__/` (existing twin tests), `mobile/__tests__/app/memorize*.test.tsx`

**Interfaces:**
- `targetLabel(t, chapters)` returns its text through `copy.targetJuz(n)` / `copy.targetSurahs(from, to)` / `copy.targetSurah(name)`; callers unchanged.
- Screen order: title and subtitle, target card (or "Set a memorization target"), tiles Memorized and Learning (each only when its number is known), the sky with its caption, "Start review" when something is due.

**Strings:** `memorizingSub` (reuse `memorizeRowSubtitle`), `setTarget` "Set a memorization target", `setTargetBody` "Choose a juz or a range of surahs, and a weekly pace.", `targetLabelTitle` "Target", `targetJuz` "Juz {n}", `targetSurah` "Surah {name}", `targetSurahs` "{from} to {to}", `tileLearning` "Learning", `skyCaption` "One star for each surah. Memorized surahs shine brightest.", `startReviewDue` "Start review ({n} due)". Reuse `journeyMemorized`, `hifzDueToday`, `reviewEmptyTitle`, `learnAddProfile`, `errorMemorize`, `grammarLoading`, `retry`.

- [ ] **Step 1: Write failing tests** for both twins: title and subtitle; no target → set-target card opening `/family/target`; a target → its label and progress, pace line only when `paceStatus` is set; tiles absent while the summary is unknown and present with real numbers, zero shown as 0 only when the server said 0; star press opens `/memorize/surah/n`; nothing due → no review button; due → button with the count opening `/review`; error → `errorMemorize` with a retry; no English literal outside `copy` (render in `ha` and assert the old phrases are gone); back falls to `/memorize` tab.
- [ ] **Step 2: Run** `npx jest --ci src/features/memorize src/screens/practice __tests__/app` and confirm they fail.
- [ ] **Step 3: Implement.** The SwiftUI target card opens `/family/target` like the native one (today it pushes `/family/${learnerId}`).
- [ ] **Step 4: Run** the same jest paths and `npm run typecheck`.
- [ ] **Step 5: Commit** `feat(mobile): Your memorizing in the new layout and three languages`.

### Task 6: Surah ayah grid and target sheet

**Files:**
- Modify: `mobile/app/memorize/surah/[id].tsx`, `mobile/src/features/memorize/SurahGrid.tsx`, `mobile/src/features/family/TargetForm.tsx`, `mobile/app/family/target.tsx`
- Test: `mobile/src/features/memorize/__tests__/memorize.test.tsx`, `mobile/src/features/family/__tests__/` (existing target form test), `mobile/__tests__/app/` route tests that cover them

**Strings:** `ayahGridHint` "Tap an ayah to change it: New → Learning → Memorized", `ayahCell` "Ayah {n}, {status}", `targetSheetTitle` "Memorization target", `targetKind` "Target", `targetKindJuz` "Juz", `targetKindSurahs` "Surah range", `targetJuzField` "Juz (1–30)", `targetFromSurah` "From surah", `targetToSurah` "To surah", `targetPace` "New ayat a week (optional)", `targetPaceHint` "Leave empty for no pace", `saveTarget` "Save target", `clearTarget` "Clear target". Reuse `hifzStatus`, `surahNumber`, `done`, `grammarLoading`.

- [ ] **Step 1: Write failing tests.** Grid: title is the surah's name from the chapters data (the number alone while it loads, through `copy.surahNumber`); each cell is at least 44 pt (the grid is the one place the 48 pt rule yields, so 286 ayat stay scannable; record it as a ruling), named `ayahCell` with its status in words, and its status is shown by a mark as well as colour; a tap cycles the status through the existing mutation; hint line present. Target form: every label above; Juz and Surah range switch fields; an out-of-range juz or a "to" before "from" cannot be saved and says why through existing validation text (translate it if it is a literal); Save posts what it posts today; Clear only when a target exists. No English literal outside `copy`.
- [ ] **Step 2: Run** `npx jest --ci src/features/memorize src/features/family __tests__/app` and confirm they fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same jest paths and `npm run typecheck`.
- [ ] **Step 5: Commit** `feat(mobile): ayah grid and target sheet in the new layout`.

### Task 7: Review

**Files:**
- Modify: `mobile/src/features/review/ReviewCard.tsx`, `mobile/src/features/review/ReviewSession.tsx`, `mobile/src/features/review/ReviewSummary.tsx`, `mobile/app/review.tsx`
- Test: `mobile/src/features/review/__tests__/review.test.tsx`, `review-audio.test.tsx`, `mobile/__tests__/app/review.test.tsx`, `review-session.test.tsx`, `mobile/__tests__/app/close-routes.test.tsx`

**Strings:** `reviewTitle` "Review", `reviewPosition` "Ayah {n} of {total}", `reviewAyahTitle` "{surah}, ayah {n}", `reciteFromMemory` "Recite from memory", `reviewPrompt` "Say the ayah aloud, then reveal it to check yourself.", `reveal` "Reveal", `reviewStruggled` "I struggled", `reviewRemembered` "I remembered", `reviewScore` "You remembered {good} of {total}", `reviewSummaryBody` "Ayat you struggled with come back sooner. The ones you remembered rest for longer.", `reviewEndTitle` "End review?", `reviewEndBody` "Your answers so far are saved.", `reviewKeepGoing` "Keep going", `reviewEnd` "End review", `reviewSaveError` "Couldn't save. Try again", `reviewClose` "Close review", `playAyah` "Play {ref}". Reuse `startAgain` if it exists else add `reviewStartAgain` "Start again", `done`, `reviewEmptyTitle`, `reviewEmptyMessage`, `errorReview`.

- [ ] **Step 1: Write failing tests.** Position line and a progress bar with a spoken value; the ayah title uses the surah's name; before reveal the Arabic and translation are absent from the tree; after reveal the Arabic is the API text with line height ≥ 2.25× and the two answer buttons appear at 48 pt or more; "I struggled" sends `hard` and "I remembered" sends `good`, as now; a failed save shows `reviewSaveError` and keeps the card; the summary shows the real score and body, "Start again" only when the queue can be restarted as today, and Done; the end-review alert is translated; exit with nothing behind lands on `/memorize`; the body text appears only if the server's scheduling does what it says (read `mobile/src/api/hifz.ts` and the server handler it calls; if "come back sooner / rest for longer" is not true, leave the body out and record a ruling). No English literal outside `copy`.
- [ ] **Step 2: Run** `npx jest --ci src/features/review __tests__/app` and confirm they fail.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same jest paths and `npm run typecheck`.
- [ ] **Step 5: Commit** `feat(mobile): review in the new layout and three languages`.

## After this stage

- Device test of recitation on at least one mid-range Android phone and one iPhone, with on-device Arabic installed and not installed, before the `recite` flag ships on. This is the spike the stage table asked for.
- A new native build is needed for the changed permission text.
- Stage 6 (Personal): onboarding and settings customisation, prayer settings, Qibla, sign-in placement.
