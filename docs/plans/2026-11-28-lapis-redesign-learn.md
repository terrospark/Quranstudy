# Lapis Redesign Stage 4: Learn Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Learn tab becomes one clear path: four stages of short lessons, with Words and Grammar one tap away, and every lesson, quiz and drill screen in the new layout and in all three languages.

**Architecture:** The Learn tab stops switching between a "Words" side and a "Grammar" side. It shows the lesson path (every stage, every lesson) built from the curriculum the server already sends, plus two entry tiles. Words and Grammar each become a pushed screen that reuses today's components (`VocabHeader`, `PracticeRows`, `GrammarHome`). A new pure function `learnPath()` turns the curriculum and progress into the view both the React Native and SwiftUI screens draw. The lesson, quiz and drill screens keep their hooks; only their layout and wording change.

**Tech Stack:** Expo SDK 58, React Native, `@expo/ui` SwiftUI twins, zustand, TanStack Query, Jest + React Native Testing Library.

**Spec:** Prototype boards Learn, LearnDark, Lesson, LessonDark, Words, Grammar at https://claude.ai/artifact/3BrboNaD6fRTwQDCSK62LP, and the stage table in `docs/plans/2026-11-27-lapis-redesign-foundations.md`.

## Global Constraints

- Change only `mobile/` and `shared/strings/`. No new dependencies, no new server endpoints.
- Quran text is shown exactly as the API returns it. Never edit, trim or re-join it.
- Nothing invented. Every number on screen (lesson counts, minutes, coverage, occurrences, topics) comes from data the app already loads. If the data is missing, the line is left out.
- Every user-visible string goes through `shared/strings/{en,ar,ha}.json` → `npm run gen && npm run check` in `shared/` → a getter in `mobile/src/copy.ts` → sample args in `mobile/src/test-utils/copyFixtures.ts` → golden snapshot `npx jest --ci=false -u src/__tests__/copy.golden.test.ts`. Commit the regenerated `app/lib/l10n/generated/*.arb`.
- Arabic and Hausa strings must contain the protected renderings in `shared/strings/protected-terms.json` (ayah, ayat, surah, Qur'an, Hifz, juz, Mushaf, Khatmah). The Arabic and Hausa wording is the implementer's and needs a speaker's review.
- React Native and SwiftUI twins both change in the same task, each with tests.
- Contrast at least 4.5:1 in Lapis light and dark and with Increase Contrast. Glass only when `useGlassOn()`.
- Arabic uses `fontFamily: 'AmiriQuran'`, `writingDirection: 'rtl'`, `accessibilityLanguage="ar"`, line height at least 2.25× the font size.
- Text scales to `MAX_FONT_SCALE` (2) on a 320 pt wide screen without clipping. Touch targets at least 44 pt.
- Features kept exactly as they work today: Word Path, All words, Words by surah, word detail, quiz length (`app/practice/word-path.tsx`, `words.tsx`, `surah.tsx`, `word.tsx`, `length.tsx`), mixed grammar practice, audio questions, review.
- Playground stays hidden behind `inMvp('playground')`.
- One commit per task. Verify each task with its own jest paths and `npm run typecheck` in `mobile/`. Known red before this stage: `src/__tests__/config.test.ts`, `__tests__/app/account.test.tsx`.

## Decisions this plan makes (confirm or change before execution)

1. **The Words / Grammar switch on the Learn tab is removed.** Learn shows the lesson path; Words and Grammar open as their own screens from two tiles. `usePracticeSide` stays in the code only if something else still reads it; otherwise it is deleted with its test.
2. **Two new routes:** `/practice/vocabulary` (Words home) and `/practice/grammar` (Grammar home). Existing routes are unchanged, so saved links keep working.
3. **All four stages show at once**, each with its lessons, instead of stage pills and a "Show all lessons" toggle. Lessons are not locked: any lesson can be opened, as today. The next lesson is marked.
4. **The intro line is counted, not written.** "Four stages, eleven short lessons" becomes `{stages} stages, {lessons} short lessons` from the curriculum. "13 topics" is counted from the topic list.
5. **"Unlocked in Reader" chips and the "Surah Comprehension" card leave the Learn tab.** The ayat a lesson opens are shown on the lesson's completion screen, where the board has them. Surah comprehension percentages are not shown anywhere in this stage (they return with the completion ring in Stage 6).
6. **The lesson completion screen shows only real numbers.** `fallbackImpact` in `useLessonSession.ts` currently invents figures when the server sends none (`?? 420`, `teach.length * 450`). Those defaults are removed; the occurrences tile shows only when every taught word has a real `rootOccurrences`.
7. **The "Today's practice" card leaves the Learn tab.** Today already has the next-lesson and reviews-due cards (Stage 2). Learn shows a single "reviews due" row only when something is due.
8. **Closing a lesson, quiz, drill or topic with no screen behind it goes to `/learn`**, not `/memorize` (the minor deferred from Stage 1).
9. **The guest Learn tab keeps its "try Lesson 1" card**, restyled and translated, with the lesson's title and minutes read from the curriculum rather than typed in.
10. **Translation credit:** the lesson's "read it in an ayah" step shows the translation's name only if the lesson data carries it; no credit text is hard-coded.

## Review Focus

1. Curriculum fails to load, or loads with no lessons: Learn still shows the Words and Grammar tiles and a retry, never an empty path or a zero count.
2. Every lesson complete: no "Next" mark, no "Start" card, each stage reads as done; nothing points at a lesson that does not exist.
3. Font scale 2.0 at 320 pt, light and dark, Arabic and Hausa: stage headers, lesson rows, answer options and the completion buttons wrap and never clip; Arabic lesson text keeps its 2.25× line height.
4. A lesson whose data lacks minutes, coverage, root or occurrences: those lines are absent, with no "0", "undefined" or invented number.
5. Leaving a lesson, quiz or drill half-way and returning: progress recorded so far is unchanged, and close lands on Learn (or the screen behind), never on Memorize.

---

### Task 1: The lesson path view

**Files:**
- Create: `mobile/src/features/lessons/learnPath.ts`
- Create: `mobile/src/features/lessons/useLearnPath.ts`
- Test: `mobile/src/features/lessons/__tests__/learnPath.test.ts`, `mobile/src/features/lessons/__tests__/useLearnPath.test.tsx`

**Interfaces:**
- Produces `learnPath(curriculum: QuranLessonCurriculum, completed: ReadonlySet<string>): LearnPath` where `LearnPath = { stageCount: number; lessonCount: number; nextLessonId: string | null; stages: LearnStage[] }` and `LearnStage = { stage: number; title: string; coverageLabel: string | null; done: number; total: number; lessons: { id: string; order: number; title: string; arabicTitle: string | null; minutes: number | null; completed: boolean; isNext: boolean }[] }`.
- Produces `useLearnPath(): { status: 'loading' | 'error' | 'ready'; path: LearnPath | null; dueCount: number; retry: () => void }`, built on the same queries `usePracticeLessons` uses.

- [ ] **Step 1:** Write failing tests for `learnPath`: stages in stage order and lessons in `order`; a stage with no lessons is dropped; `nextLessonId` is the first uncompleted lesson across all stages and only that lesson has `isNext`; all complete gives `nextLessonId: null`; an empty `coverageLabel`, missing `estimatedMinutes` or empty `arabicTitle` become `null`; counts match.
- [ ] **Step 2:** Run them and confirm they fail because the module does not exist.
- [ ] **Step 3:** Implement `learnPath` as a pure function.
- [ ] **Step 4:** Write failing tests for `useLearnPath`: loading, error with a working `retry`, ready; an empty curriculum is `ready` with `stages: []`; `dueCount` is the same number `usePracticeLessons` reports.
- [ ] **Step 5:** Implement the hook; run `npx jest --ci src/features/lessons` and typecheck.
- [ ] **Step 6:** Commit `feat(mobile): lesson path view for the Learn tab`.

### Task 2: Learn tab shows the path

**Files:**
- Create: `mobile/src/features/lessons/LearnPathList.tsx`, `mobile/src/features/lessons/swift/LearnPathListSwift.tsx`
- Modify: `mobile/src/screens/learn/LearnNative.tsx`, `mobile/src/screens/learn/LearnSwift.tsx`, `mobile/src/features/guest/GuestTabs.tsx` (the `GuestPractice` card only)
- Delete when unused: `mobile/src/features/lessons/LessonsSection.tsx`, `TodaysPracticeHero.tsx`, their SwiftUI twins (`swift/LessonsSectionSwift.tsx`, `swift/TodaysPracticeHeroSwift.tsx`) and `mobile/src/features/lessons/__tests__/hero.test.tsx`; `mobile/src/state/practiceSide.ts` with `mobile/src/state/__tests__/practiceSide.test.ts` and `mobile/src/features/practice/__tests__/practiceside.test.tsx`, plus any strings only they used (decision 1)
- Modify: `shared/strings/{en,ar,ha}.json`, `mobile/src/copy.ts`, `mobile/src/test-utils/copyFixtures.ts`
- Test: `mobile/src/features/lessons/__tests__/learnpathlist.test.tsx`, `mobile/__tests__/app/learn.test.tsx` (exists; rewrite the parts that test the switch), guest tab test

**Strings:** `learnIntro` "{stages, plural, one {# stage} other {# stages}}, {lessons, plural, one {# short lesson} other {# short lessons}}. Each one opens real ayat you can then understand."; `learnWordsTile` "Words"; `learnWordsTileSub` "Quick practice"; `learnGrammarTile` "Grammar"; `learnGrammarTileSub` "{n, plural, one {# topic} other {# topics}}"; `stageNumber` "Stage {n}"; `stageProgress` "{done} of {total}"; `stageDone` "Stage complete"; `startHere` "Start here"; `lessonMinutes` "{n, plural, one {# minute} other {# minutes}}"; `startLesson` "Start lesson"; `lessonDone` "Done"; `lessonNext` "Next"; `learnNoLessons` "Lessons couldn't load"; `learnAddProfile` (replaces the literal "Add a profile in Family to track memorization."); `guestTryEyebrow`, `guestTryTitle`, `guestTryBody`, `guestTryLesson` "Try lesson 1: {title}". Reuse `dueCount`, `reviewAndStrengthen`, `retry`.

- [ ] **Step 1:** Write failing tests: intro line counts come from the path; two tiles push `/practice/vocabulary` and `/practice/grammar`; each stage shows its number, title, `coverageLabel` when present and "done of total"; the next lesson renders as the larger card with Arabic title, minutes when present and "Start lesson", pushing `/practice/lesson?id=…`; other lessons are 48 pt rows that push the same route; completed rows carry the spoken "Done"; all complete → no card and no "Next"; error → tiles plus `learnNoLessons` and a retry; reviews row only when `dueCount > 0`, pushing `/practice/length?mode=review`; no English text outside `copy`; guest card reads title and minutes from the curriculum and shows no minutes when absent.
- [ ] **Step 2:** Confirm they fail.
- [ ] **Step 3:** Add the strings, generate, add getters and fixtures, update the golden snapshot.
- [ ] **Step 4:** Build `LearnPathList` and its SwiftUI twin; wire both Learn screens; restyle and translate the guest card.
- [ ] **Step 5:** Remove the components that no longer have a caller (grep `src`, `app` and both test trees first).
- [ ] **Step 6:** Run `npx jest --ci src/features/lessons src/features/guest src/screens __tests__/app/learn.test.tsx` and typecheck.
- [ ] **Step 7:** Commit `feat(mobile): Learn tab is one path of stages and lessons`.

### Task 3: Words home

**Files:**
- Create: `mobile/app/practice/vocabulary.tsx`, `mobile/src/features/practice/WordsHome.tsx`, `mobile/src/features/practice/swift/WordsHomeSwift.tsx`
- Modify: `mobile/src/features/practice/PracticeSections.tsx` (layout only), `mobile/app/_layout.tsx` only if practice routes are listed there
- Test: `mobile/src/features/practice/__tests__/wordshome.test.tsx`, `mobile/__tests__/app/vocabulary.test.tsx`

**Strings:** `wordsHomeTitle` "Words"; `wordsHomeSub` "The words of the Quran, a few at a time"; `quickPracticeBody` "See the word, choose its meaning."; `allWords` "All words" if no getter exists. Reuse `quickPractice`, `customPractice`, `practiceSectionLabel`, `wordPathTitle`, `wordPathSubtitle`, `wordsBySurah`, `audioQuestions`, `reviewAndStrengthen`, `wordsCardTitle`, `wordsCoverageLine`, `practiceEmptyTitle`.

- [ ] **Step 1:** Write failing tests: title and subtitle; the hero's button pushes `/practice/length?mode=meaning`; the five rows push word-path, surah, `length?mode=audio`, `length?mode=review`, words, exactly as the Learn tab does today; the coverage card shows when a summary exists and is absent while it loads or fails; the empty state for a learner with no words is unchanged; back returns to Learn; guest opening the route sees the sign-in prompt the other practice routes use.
- [ ] **Step 2:** Confirm they fail.
- [ ] **Step 3:** Add strings; build the screen from `VocabHeader` and `PracticeRows`, moving the route wiring out of `LearnNative`.
- [ ] **Step 4:** Run `npx jest --ci src/features/practice __tests__/app/vocabulary.test.tsx` and typecheck.
- [ ] **Step 5:** Commit `feat(mobile): Words has its own home screen`.

### Task 4: Grammar home and topic

**Files:**
- Create: `mobile/app/practice/grammar.tsx`
- Modify: `mobile/src/features/grammar/GrammarHome.tsx`, `GrammarTopicScreen.tsx`, `RuleCard.tsx`, `swift/GrammarHomeSwift.tsx`, `swift/GrammarTopicSwift.tsx`
- Test: `mobile/src/features/grammar/__tests__/screens.test.tsx`, `swift.test.tsx`, `mobile/__tests__/app/grammar.test.tsx`

**Strings:** `grammarHomeTitle` "Grammar"; `grammarHomeSub` "{n, plural, one {# topic} other {# topics}}, one small rule at a time"; `grammarTheRule` "The rule"; `grammarExamples` "Examples"; `grammarPractiseTopic` "Practise this topic"; plus one string for each remaining English literal in the three files (8, 6 and 6 found by grep).

- [ ] **Step 1:** Write failing tests: the home has a title, a counted subtitle and a back button; topic rows show number, English title, Arabic name and "N of M mastered", 48 pt high; the first unfinished topic carries "Next"; the topic screen shows "The rule", "Examples" and the practise button; the Playground card stays absent; nothing outside `copy` in either screen.
- [ ] **Step 2:** Confirm they fail.
- [ ] **Step 3:** Add strings; add the route; restyle both screens and twins.
- [ ] **Step 4:** Run `npx jest --ci src/features/grammar __tests__/app/grammar.test.tsx` and typecheck.
- [ ] **Step 5:** Commit `feat(mobile): Grammar home and topic in the new layout`.

### Task 5: Lesson screen — teach, practise, read

**Files:**
- Modify: `mobile/src/features/lessons/QuranLessonScreen.tsx`, `mobile/src/features/lessons/swift/QuranLessonSwift.tsx`
- Test: `mobile/src/features/lessons/__tests__/lessonscreen.test.tsx` (create), existing SwiftUI lesson tests

**Strings:** `lessonTeachStep` "Learn · {n} of {total}"; `lessonPracticeStep` "Practise · {n} of {total}"; `lessonReadStep` "Now read it in an ayah"; `lessonReadBody` "{ref}. The gold words are the ones you just learned."; `lessonRoot` "Root"; `lessonRootOccurs` "Words from this root appear {n, plural, one {# time} other {# times}} in the Quran."; `lessonNextWord` "Next word"; `lessonStartPractice` "Start practice"; `lessonReadInAyah` "Read it in an ayah"; `lessonComplete` "Complete lesson"; `lessonSaving` "Saving…"; `lessonNotFound` "Lesson not found."; `lessonListen` "Listen to {ref}"; `lessonPause` "Pause recitation"; `lessonKnown`, `lessonUpcoming`, `lessonLearnedHere`, `lessonPreviewWord`. Reuse `readerClose`, `grammarTryAgain`, `grammarNextQuestion`, `grammarRetry`.

- [ ] **Step 1:** Write failing tests for each phase from a fixture lesson: the step header with counter; a teach card shows Arabic, meaning, transliteration, segments and note, and the root line and occurrences line only when the data has them; answer options are at least 48 pt and wrap; a wrong answer shows the explanation and "Try again"; the read step marks learned words (4.5:1 against the card in light and dark) and shows the translation; a progress bar reflects position across all three phases; no English text outside `copy`.
- [ ] **Step 2:** Confirm they fail.
- [ ] **Step 3:** Add strings; restyle the three phases; replace every literal (36 found by grep).
- [ ] **Step 4:** Mirror in the SwiftUI twin with its tests.
- [ ] **Step 5:** Run `npx jest --ci src/features/lessons` and typecheck.
- [ ] **Step 6:** Commit `feat(mobile): lesson screen in the new layout`.

### Task 6: Lesson complete, with real numbers only

**Files:**
- Modify: `mobile/src/features/lessons/useLessonSession.ts`, `QuranLessonScreen.tsx` (done phase), `swift/QuranLessonSwift.tsx`, `mobile/app/practice/lesson.tsx`, `quiz.tsx`, `grammar-drill.tsx`, `grammar-topic.tsx`, `playground.tsx`
- Test: `mobile/src/features/lessons/__tests__/useLessonSession.test.tsx`, `lessonscreen.test.tsx`, route tests for the five close targets

**Strings:** `lessonCompleteTitle` "Lesson complete"; `lessonCompletePlace` "Lesson {n} of {total} in {stage}."; `lessonAyatOpen` "{n, plural, one {This ayah is now open to you.} other {These # ayat are now open to you.}}"; `lessonItemsAdded` "{n, plural, one {# word added to your review} other {# words added to your review}}"; `lessonOccurrences` "{n, plural, one {# place in the Quran} other {# places in the Quran}}"; `readSurah` "Read {surah}"; `backToLessons` "Back to lessons".

- [ ] **Step 1:** Write failing tests: with no server impact and a taught word lacking `rootOccurrences`, the occurrences tile is absent (today it shows an invented figure); with real data it shows the sum; `itemsEnrolled` falls back to the count of taught words, which is real; the place line uses the lesson's order and its stage's lesson count; each unlocked ayah shows its Arabic exactly as received; "Read {surah}" opens the reader at the first unlocked ayah and is absent when none; "Back to lessons" calls `finish`; the five routes fall back to `/learn`.
- [ ] **Step 2:** Confirm they fail.
- [ ] **Step 3:** Make `corpusOccurrences` nullable in the session view and remove the `420` and `450` defaults; rebuild the done phase on both twins; change the five fallbacks.
- [ ] **Step 4:** Run `npx jest --ci src/features/lessons __tests__/app` and typecheck.
- [ ] **Step 5:** Commit `feat(mobile): lesson completion shows what opened, with real numbers`.

### Task 7: Quiz and grammar drill

**Files:**
- Modify: `mobile/src/features/practice/QuizCard.tsx`, `QuizSession.tsx`, `QuizSummary.tsx`, `swift/QuizSwift.tsx`, `mobile/src/features/grammar/GrammarDrill.tsx`, `GrammarSummary.tsx`, `ItemBody.tsx`, `swift/GrammarDrillSwift.tsx`, `swift/GrammarSummarySwift.tsx`
- Test: `mobile/src/features/practice/__tests__/quizsession.test.tsx`, `quizswift.test.tsx`, `mobile/src/features/grammar/__tests__/screens.test.tsx`, `swift.test.tsx`

**Strings:** `quizProgress` "{n} of {total}"; `practiceAgain` "Practice again"; `quizNotQuite` "Not quite"; `quizRightAnswer` "Here's the right answer"; `quizAllDone` "All done — well done!"; `morePractice` "More practice"; plus one string per remaining literal (QuizCard 3, QuizSession 5, QuizSummary 2, GrammarDrill 9, GrammarSummary 12, ItemBody 10). Reuse `done`, `grammarNextQuestion`.

- [ ] **Step 1:** Write failing tests: both screens share one question layout (progress bar, prompt, Arabic at 2.25×, options at least 48 pt); a wrong answer shows "Not quite", the right answer and the explanation; the summary shows the real score and the two buttons; answer colours meet 4.5:1 and are never the only signal (icon or text too); nothing outside `copy`.
- [ ] **Step 2:** Confirm they fail.
- [ ] **Step 3:** Add strings; restyle; mirror in the twins.
- [ ] **Step 4:** Run `npx jest --ci src/features/practice src/features/grammar` and typecheck.
- [ ] **Step 5:** Commit `feat(mobile): quiz and grammar drill share the new question layout`.

### Task 8: Word path, all words, words by surah in three languages

**Files:**
- Modify: `mobile/src/features/practice/WordPathScreen.tsx`, `AllWords.tsx`, `WordsBySurah.tsx`, `swift/WordPathSwift.tsx`, `swift/AllWordsSwift.tsx`, `swift/WordsBySurahSwift.tsx`
- Test: `mobile/src/features/practice/__tests__/subscreens.test.tsx`, `swiftscreens.test.tsx`

- [ ] **Step 1:** List every English literal in the six files (grep found 43, 9 and 11 in the React Native ones) and write a failing "nothing outside `copy`" test per screen that renders the real child components, not mocks.
- [ ] **Step 2:** Add one string per literal, reusing existing getters where the wording already exists.
- [ ] **Step 3:** Replace the literals; apply the Lapis card, row (48 pt) and header styles; change no behaviour. Existing tests must pass unchanged apart from text lookups.
- [ ] **Step 4:** Run `npx jest --ci src/features/practice` and typecheck.
- [ ] **Step 5:** Commit `feat(mobile): word screens in the new layout and three languages`.

---

## After this stage

- Stage 5, Memorize: plan, review and recite aloud. It starts with the on-device Arabic speech recognition spike.
- Stage 6, Personal: onboarding, settings, prayer settings, Qibla, sign-in placement and the completion ring (where surah comprehension returns).
- Still owed from earlier stages: the device check for Stages 1–3, and the deferred minors listed at the end of Stage 3.
