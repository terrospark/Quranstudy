# Sand Phase 5: Vocabulary Practice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the Practice tab into vocabulary practice (spec §6.5) on a new per-learner `word_progress` table and quiz routes (§8), with Memorize folded into a card.

**Architecture:** The server owns mastery: a `word_progress` table behind RLS, a summary route, a quiz-builder route that picks words and distractors from `quran_words`, an answer route that moves a word along a five-step ladder, and a paged word list. The mobile side gets `src/api/vocab.ts`, a reworked Practice tab (SwiftUI on iOS, RN fallback gains the same sections), a quiz screen with four-option questions and an audio mode, and three sub-screens.

**Tech Stack:** Fastify + zod + pg (server, vitest against a test Postgres), Expo SDK 58, `@expo/ui/swift-ui`, react-query, zustand, jest + RNTL v14.

**Spec:** `docs/superpowers/specs/2026-11-11-sand-redesign-design.md` §6.5, §8, §4.4, §4.6.

## Global Constraints

- Vocabulary = distinct `lemma` of `quran_words` rows with `pos in ('N','V','ADJ','PN')` and a non-null `gloss` (4,738 in the imported corpus). A word's identity for progress is its **lemma**; `location` is the example shown.
- Learner data only through `db.asUser` + `ownLearner` (RLS); `quran_words` is read as the service role, as the roots routes do.
- Copy in `src/copy.ts`; no "daily portion" in user-visible text; colours from `useJariya()`; type from `type.ts`; no shimmer or loops on the SwiftUI screens (§4.4, §4.6).
- The Practice tab file stays `app/(tabs)/memorize.tsx` (route name `memorize`; label already "Practice").
- Never stage `supabase/config.toml`; never `supabase db reset` (use `supabase migration up`); never print `.env`; commit trailer from the latest reminder; `mobile/` files are never run through `prettier --write`.
- Gate per task: the named tests; last task: full server vitest, full `npx jest`, `tsc`, `eslint`, `expo export --platform ios`.

## Review Focus

1. A quiz request for a surah with fewer than four distinct glosses (e.g. Al-Kawthar): questions must still have four options or the route must say why (Task 1).
2. Answering the same word twice in one session, or after another learner answered it: progress stays per learner and never double-counts (Task 1).
3. A learner with no progress: the summary is `0 · 0 · 4738`, the gauge shows 0.00%, Quick practice still works (Task 1, Task 3).
4. Audio mode when a word has no recording: the question must fall back to a meaning question, not an empty player (Task 4).
5. Deep-linking to `/practice/quiz` with no learner or bad params: a calm message, not a crash (Task 4).

## Rulings recorded up front

- **The ladder:** a correct answer raises `streak` by one; `due_on` = today + {1, 3, 7, 14, 30}[min(streak,5)−1] days; `state` = `learning` until streak reaches 3, then `mastered`. A wrong answer sets streak 0, state `learning`, due tomorrow. A new word first answered correctly starts at streak 1 / learning. Cost if wrong: one function.
- **Question modes:** `meaning` (Arabic lemma → pick the English gloss), `word` (gloss → pick the Arabic), `audio` (play the word, pick the gloss), `review` (due words, meaning mode). Distractors: three other lemmas with the same `pos`, distinct cleaned glosses, from the whole corpus (not just the range), picked with the server's RNG.
- **Memorize card:** the existing Memorize gauge, counts, target and review button move under one **Memorize** card at the end of the Practice list; the star sky moves to a pushed screen `/memorize/sky` opened from that card. Cost if wrong: the sky returns to the tab.
- **Arabic prompt** is the lemma (`quran_words.lemma`), since `quran_words` has no Uthmani token text; the example location is kept for audio and for "see in context".
- **RN fallback** of the Practice tab gets the same sections built from `Card`/`Row`, so Android and jest route tests cover the flow; iPad columns per §5 (narrow).

---

### Task 1: Server — `word_progress`, ladder, summary, quiz, answer, words

**Files:**
- Create: `supabase/migrations/20261113000001_word_progress.sql`, `server/src/progress/vocab.ts`, `server/src/progress/ladder.ts`
- Modify: `server/src/progress/routes.ts` (register `vocabRoutes` next to `readingRoutes`), `server/src/account/routes.ts` (export includes `word_progress`)
- Test: `server/test/progress/ladder.test.ts`, `server/test/progress/vocab.test.ts`

**Interfaces:**
- Produces:
  - Table `word_progress (learner_id uuid fk learners cascade, lemma text, state text check in ('learning','mastered'), due_on date, streak int, example text, updated_at timestamptz, primary key (learner_id, lemma))`, RLS policy `word_progress_owner` like the others, grants like `memorization_targets`.
  - `applyWordAnswer(prev: {streak:number}|null, correct: boolean, today: string): {state:'learning'|'mastered'; streak:number; due_on:string}` in `ladder.ts`.
  - `VOCAB_TOTAL_SQL` = the vocabulary count query; `GET /v1/learners/:id/vocab/summary` → `{ mastered, learning, remaining, total, due }`.
  - `GET /v1/learners/:id/vocab/quiz?mode=meaning|word|audio|review&count=10|20&chapter=&from=&to=` → `{ questions: [{ lemma, location, pos, prompt, options: string[4], answer: 0..3, state }] }`; `from`/`to` are verse numbers inside `chapter`; `review` ignores the range and takes due words (due_on ≤ today) first, then learning, then new; a range with fewer eligible lemmas than `count` returns fewer; fewer than 4 distinct glosses in the whole pos → 400 `{code:'too_few_words'}`.
  - `POST /v1/learners/:id/vocab/answer` body `{ lemma, correct: boolean, date? }` → `{ lemma, state, streak, due_on }`.
  - `GET /v1/learners/:id/vocab/words?state=all|new|learning|mastered&q=&chapter=&cursor=&limit=50` → `{ words: [{ lemma, gloss, pos, state, streak, due_on, example }], next: string|null, total }` ordered by lemma, cursor = last lemma.

- [ ] **Step 1: Write the failing tests.** `ladder.test.ts`: null+correct → learning/1/+1 day; streak 2 + correct → mastered/3/+7; streak 5 + correct → due +30 and streak 6; any + wrong → learning/0/+1. `vocab.test.ts` (Postgres, pattern of `reading.test.ts` + the roots fixture import of `MINI_CORPUS` plus enough inserted N-words for four glosses): summary for a new learner is `{mastered:0, learning:0, remaining:total, due:0}`; a `meaning` quiz of count 10 for chapter 1 returns ≤10 questions each with 4 distinct options containing the correct gloss at `answer`; `word` mode's options are Arabic lemmas; `review` mode with nothing due returns new words; answering `correct:true` three times moves the lemma to mastered and the summary to `mastered:1`; user B's summary is unaffected; answering a lemma not in the vocabulary → 404; `words?state=mastered` lists it with `streak 3`; `q=alla` (case-insensitive gloss or lemma match) finds it; `chapter=2` filters by example chapter; the export contains `word_progress`.
- [ ] **Step 2: Run them to see them fail.** Run: `cd server && npx vitest run test/progress/ladder.test.ts test/progress/vocab.test.ts`. Expected: FAIL, modules missing.
- [ ] **Step 3: Implement.** Migration (apply with `supabase migration up`), `ladder.ts`, `vocab.ts` (its own `vocabRoutes(app, { db, ownLearner, resolveToday })`), register, export.
- [ ] **Step 4: Run to see them pass,** then `npx vitest run test/progress`. Expected: PASS.
- [ ] **Step 5: Commit.** `git add supabase/migrations/20261113000001_word_progress.sql server && git commit -m "feat(server): vocabulary progress, quiz builder and answer ladder"`

### Task 2: Mobile data — `src/api/vocab.ts`

**Files:**
- Create: `mobile/src/api/vocab.ts`
- Modify: `mobile/src/api/queries.ts` (`LEARNER_KEYS` gains `'vocab-summary'`, `'vocab-words'`), `mobile/src/copy.ts`
- Test: `mobile/src/api/__tests__/vocab.test.ts`

**Interfaces:**
- Produces: types `VocabSummary`, `QuizMode`, `QuizQuestion`, `VocabWord`, `WordState`; parsers `parseVocabSummary`, `parseQuiz`, `parseWords` (never throw; defaults); hooks `useVocabSummary(learnerId)`, `useQuizQuestions(learnerId, params, enabled)` (`staleTime: 0`, `gcTime: 0` — a quiz is fetched once per session), `useAnswerWord(learnerId)` (mutation; invalidates `vocab-summary`, `vocab-words`), `useVocabWords(learnerId, filter)` (infinite query on `next`); `VOCAB_KEYS`; `coveragePercent(summary): string` giving `"4.74%"` with two decimals.

- [ ] **Step 1: Write the failing tests.** Parsers accept the Task 1 shapes and default a missing field; `coveragePercent({mastered:225,total:4745,…})` is `"4.74%"`, `0/4738` is `"0.00%"`; `useAnswerWord` posts `{lemma, correct}` and invalidates both keys (mock `api`).
- [ ] **Step 2: Run to see them fail.** Run: `npx jest src/api/__tests__/vocab.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run to see them pass.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): vocabulary api, parsers and hooks"`

### Task 3: Practice tab (SwiftUI and RN), Memorize card, sky screen

**Files:**
- Create: `mobile/src/screens/practice/PracticeHeaderSwift.tsx` (gauge + stats + buttons), `mobile/src/screens/practice/PracticeListSwift.tsx` (Words card, Practice rows, Memorize card), `mobile/src/features/practice/MemorizeCard.tsx` (RN), `mobile/src/features/practice/PracticeSections.tsx` (RN header + rows), `mobile/app/memorize/sky.tsx`, `mobile/src/features/practice/wordsIllustration.tsx` (three stacked rounded cards drawn with `react-native-svg`)
- Modify: `mobile/src/screens/practice/PracticeSwift.tsx` (title "Practice"; composes the two new files; Memorize content moves into `PracticeListSwift`'s card), `mobile/app/(tabs)/memorize.tsx` (`MemorizeNative` → `PracticeNative`, same sections), `mobile/app/_layout.tsx` (register `memorize/sky` and the Task 4/5 routes), `mobile/src/copy.ts`
- Test: `mobile/__tests__/app/practice-swift.test.tsx` (extend), `mobile/__tests__/app/memorize.test.tsx` (extend), `mobile/src/features/practice/__tests__/sections.test.tsx`

Content and labels (both paths):
1. Header: a `Gauge` (SwiftUI) / `ProgressRing` (RN) at 0..1 = mastered/total, label `"{coveragePercent} of the Qur'an's vocabulary covered"`, text "Vocabulary practice" and the percent inside, "Qur'an covered" under it.
2. Stats row text: `"{mastered} mastered · {learning} learning · {remaining} remaining"` (one accessible element).
3. Buttons: "Custom practice" (outlined → `/practice/surah`), "Quick practice" (filled → `/practice/length?mode=meaning`).
4. Words card: the illustration, "Words", `"{total} words"`, → `/practice/words`.
5. "Practice" label; rows "Audio questions" → `/practice/length?mode=audio`, "Review and strengthen" (subtitle `"{due} due"` when > 0) → `/practice/length?mode=review`, "Words by surah" → `/practice/surah`.
6. Memorize card: existing gauge + "Memorized" line, the three counts, the target line, "Start review (N due)" button, and a row "Star sky" → `/memorize/sky`.

- [ ] **Step 1: Write the failing tests.** On both paths (mock `swiftUIScreens` as the other tab tests do): the header's accessible label contains `4.74%` for `{mastered:225,total:4745}`; the stats line is exact; each of the five navigations above pushes its route; the Memorize card still shows "Start review (78 due)" and the sky row opens `/memorize/sky`; the sky route renders `QuranSky` (mock) with a close button; with `summary.error` the header shows the error card and the rows still render.
- [ ] **Step 2: Run to see them fail.** Run: `npx jest __tests__/app/practice-swift.test.tsx __tests__/app/memorize.test.tsx src/features/practice`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run to see them pass,** then `npx jest __tests__/app`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): Practice tab with the vocabulary header, practice list and the Memorize card"`

### Task 4: Quiz screen

**Files:**
- Create: `mobile/app/practice/quiz.tsx`, `mobile/src/features/practice/QuizSession.tsx`, `mobile/src/features/practice/QuizCard.tsx`, `mobile/src/features/practice/QuizSummary.tsx`, `mobile/src/features/practice/quiz.ts` (reducer: index, answers, correct count; `pickOption`, `next`)
- Modify: `mobile/app/_layout.tsx`, `mobile/src/copy.ts`
- Test: `mobile/src/features/practice/__tests__/quiz.test.ts`, `mobile/src/features/practice/__tests__/quizsession.test.tsx`, `mobile/__tests__/app/practice-quiz.test.tsx`

**Interfaces:**
- Consumes Task 2's `useQuizQuestions`, `useAnswerWord`; `usePlayer.playWord`; `useVerses(chapter)` to find the word's `audioUrl` by `location`.
- Produces: route `/practice/quiz?mode=&count=&chapter=&from=&to=`; the `Frame` pattern of `ReviewSession` (close button, progress "3 of 10", banner slot); a card with the prompt (Arabic lemma in `AmiriQuran` 34 for `meaning`/`audio`, the gloss in `reading` 24 for `word`), four option buttons (min 52 pt, `chipOn` for the right one after a tap, `destructive` tint for a wrong tap, the right one then also highlighted), a "Next" button after an answer; `audio` mode shows a 64 pt play button that calls `playWord(audioUrl)` on mount and on tap, and falls back to the `meaning` layout when `audioUrl` is null; the summary shows "N of M correct", "+X mastered" when any moved, and **Done** (→ back) and **Practice again** (refetch).

- [ ] **Step 1: Write the failing tests.** Reducer: picking an option records correctness and locks further picks; `next` advances; last `next` ends. Session: renders question 1 of 2 with four options; a correct tap calls `useAnswerWord` with `{lemma, correct:true}`, shows Next; a wrong tap marks the right option; Done leaves; audio mode calls `playWord` with the word's url on mount; a word with no url shows the meaning layout and no play button; route with `mode=nonsense` or no learner shows "Nothing to practise yet" and a Close button; a `too_few_words` error shows its message.
- [ ] **Step 2: Run to see them fail.** Run: `npx jest src/features/practice __tests__/app/practice-quiz.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** The session pauses the chapter player on mount like `ReviewSession`.
- [ ] **Step 4: Run to see them pass.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): vocabulary quiz with meaning, word and audio questions"`

### Task 5: Sub-screens — Words by surah, practice length, All words

**Files:**
- Create: `mobile/app/practice/surah.tsx`, `mobile/app/practice/length.tsx`, `mobile/app/practice/words.tsx`, `mobile/src/features/practice/WordsBySurah.tsx`, `mobile/src/features/practice/LengthSheet.tsx`, `mobile/src/features/practice/AllWords.tsx`
- Modify: `mobile/app/_layout.tsx` (`practice/length` is a formSheet with detent 0.4; the others are pushed screens), `mobile/src/copy.ts`
- Test: `mobile/src/features/practice/__tests__/subscreens.test.tsx`

**Interfaces:**
- *Words by surah* (`column` narrow, back + close): title, "Practice vocabulary from a specific surah", "Choose from recent readings" cards from `recentReads(useReadingStats)` (badge, name, `"Verses a–b"`, `relativeDay`), "or choose a custom range" row → inline surah `Picker`/`SegmentedControl`-free: a surah row opening the existing `SurahList` in a sheet is out of scope; use three steppers (surah, from, to) under the row; **Start practice** pinned at the bottom, disabled (outlined, muted) until a choice exists → `/practice/length?mode=meaning&chapter=&from=&to=`.
- *Length sheet*: "Choose a practice length", two pills "10 words" and "20 words" → `/practice/quiz?...&count=`.
- *All words*: back, "All words", Custom/Quick buttons, a search field (debounced 300 ms), a filter `SegmentedControl` All / New / Learning / Mastered, `"{total} words"`, a `FlashList` of rows (lemma in `AmiriQuran`, gloss, state chip), paged with `useVocabWords`.

- [ ] **Step 1: Write the failing tests.** Words by surah: Start is disabled until a recent card is chosen, then pushes the length sheet with that chapter and range; the custom steppers clamp from ≤ to ≤ versesCount. Length: "20 words" pushes the quiz with `count=20` and the incoming params. All words: typing "mercy" refetches with `q=mercy` after the debounce; the filter pushes `state=mastered`; the count line shows the total; the end of the list fetches the next page.
- [ ] **Step 2: Run to see them fail.** Run: `npx jest src/features/practice/__tests__/subscreens.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run to see them pass,** then `npx jest src/features/practice __tests__/app`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): words by surah, practice length and all-words screens"`

### Task 6: Docs, device checklist and the full gate

- [ ] **Step 1:** README section "Practice (phase 5, spec §6.5)"; spec §6.5 gains the rulings above and §11 phase 5 is marked *Shipped, awaiting the device check*; PRIVACY.md mentions vocabulary progress (lemma, state, streak, due date) as data stored per learner.
- [ ] **Step 2: Full gate.** `cd server && npx vitest run`; `cd mobile && npx jest && npx tsc --noEmit && npx eslint src __tests__ app && npx expo export --platform ios`. Expected: all green.
- [ ] **Step 3: Commit.** `git commit -m "docs: Practice phase notes and rulings"`
- [ ] **Step 4: Device checklist for the handover:** the gauge and percent on the iPhone and iPad; Quick practice → 10 questions, answers register; Audio questions play; Words by surah from a recent reading; All words search; the Memorize card's review button; the sky screen.
