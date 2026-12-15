# Arabic Ladder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the 24-chapter "Madinah Route" into the Arabic Ladder: four levels, a rebuilt Learn tab, review across days, a reading level, a placement check, and the chapters of Books 2 and 3.

**Architecture:** Client only (`mobile/`). `route.ts` gains levels and stays the single ordered list; content is split per level under `features/grammar/content/`; `routeStore` moves to version 2 with review times. The chapter player, voice pipeline and `/practice/grammar*` paths are unchanged.

**Tech Stack:** Expo / React Native, expo-router, zustand persist, jest-expo, shared strings generator (`shared/`).

**Spec:** `docs/superpowers/specs/2026-12-15-arabic-ladder-design.md`

## Global Constraints

- Work only in the worktree `Quranstudy-ladder` on `feat/arabic-ladder`. Commit by explicit file path.
- No Quran text typed anywhere. Ladder Arabic is plain, fully vowelled, labelled "not from the Quran".
- Rung ids `b1-01 … b1-23` never change. Store name `jariya-grammar-route` never changes.
- Strings go in `shared/strings/{en,ar,ha}.json`, then `cd shared && npm run gen && npm run check && npm test`. New ar/ha strings are listed in `docs/review/new-strings-ar-ha.tsv`.
- No "Madinah Route", "Madinah Book" in anything a Learner reads. The credit to Dr. V. Abdur Rahim's course stays.
- Every rung always open. No locks, no red, no streaks.
- After each task: `npx jest src/features/grammar app/practice __tests__/app --forceExit`, `npm run typecheck`, `npx eslint <changed dirs>` in `mobile/`.
- Tap targets at least 44 pt. Checked at 320 and 390 px wide, light and dark, in the browser.

## Review Focus

1. A Learner with version 1 progress opens the app after the update: their done rungs are still done and at most five are due for steadying on the first day. (Task 3 migration test.)
2. No Learner chosen (signed-in adult before the family loads, or offline): Learn tab and ladder still draw, Climb opens the rung, nothing is recorded and nothing crashes. (Task 2 screen test.)
3. Every rung done: the Today card says so and offers steadying or nothing, never a missing rung. (Task 2.)
4. A level with content not yet written (Levels 2 and 3 before Tasks 6 and 7): its rungs are not listed as openable; the level says "coming". (Task 1 `levelRungs` test, Task 2.)
5. Phone clock moved backwards or far forwards: due is computed from stored times without negative or NaN intervals; a rung is never due more than once a session. (Task 3.)

---

### Task 1: Levels, the new name, strings and docs

**Files:** Modify `mobile/src/features/grammar/route.ts`, `chapters.ts`, `practice.ts`, their tests, `GrammarRoute.tsx`, `swift/GrammarRouteSwift.tsx`, `mobile/app/practice/grammar*.tsx`, `shared/strings/*.json`, `CONTEXT.md`, `CLAUDE.md`, `docs/USER_GUIDE.md`, `docs/ARCHITECTURE.md`, `docs/store/*.md`, `tools/voice/README.md`, `server/src/progress/target.ts` (comment only), settings and teacher text. Create `docs/adr/0022-the-arabic-ladder.md`, `mobile/src/features/grammar/content/level1.ts` (the 24 chapters moved), `content/level1Practice.ts`.

**Interfaces (produces):**
- `type LevelId = 0 | 1 | 2 | 3`
- `interface Waypoint { id: string; level: LevelId; lesson: number; part?: 'A' | 'B'; point: string; review?: boolean }`
- `interface Level { id: LevelId; reviewed: boolean }` and `LEVELS: readonly Level[]`
- `levelRungs(level: LevelId): readonly Waypoint[]`, `levelTally(level, done): { done: number; total: number }`, `levelOf(done): LevelId` (the level of `nextChapter`, or the last level when all are done)
- `ROUTE` = every rung that has a chapter, in order.

- [ ] Test: ids of Level 1 equal the 24 old ids in the old order; `levelRungs(2)` is empty until Task 6; `levelOf([])` is the first level with rungs.
- [ ] Test (copy): no generated English string contains "Madinah Route" or "Madinah Book"; the credit string still contains "Abdur Rahim".
- [ ] Implement, move content, regenerate strings, update snapshots.
- [ ] Docs and ADR 0022 (supersedes the naming in 0013; keeps its rules).
- [ ] Verify, commit `feat(ladder): the Arabic Ladder name and levels`.

### Task 2: Learn tab and the ladder screen

**Files:** Create `mobile/src/features/grammar/ladder/TodayCard.tsx`, `LadderLevel.tsx`, `LadderRungs.tsx`, `today.ts`, tests. Modify `mobile/src/screens/learn/LearnNative.tsx`, `mobile/src/features/lessons/LearnPathList.tsx`, `GrammarRoute.tsx`, the SwiftUI variants.

**Interfaces (produces):** `todayPlan(done: readonly string[], due: readonly string[]): { kind: 'steady'; count: number } | { kind: 'climb'; rung: Waypoint } | { kind: 'top' }`

- [ ] Tests for `todayPlan` (due first, then next rung, then top) and for the screen with no Learner, with all done, with an empty level.
- [ ] Build the hero card, level cards (own level open, others folded), the small "what you can say now" sentence, Al-Fātiḥah card below.
- [ ] Browser check at 320 and 390, light and dark. Commit `feat(ladder): Learn tab built around the ladder`.

### Task 3: Steadying

**Files:** Modify `mobile/src/features/grammar/routeStore.ts`. Create `mobile/src/features/grammar/steady.ts`, `SteadyScreen.tsx`, `mobile/app/practice/grammar-steady.tsx`, tests.

**Interfaces (produces):**
- Store v2: `climbs: Record<learnerId, Record<rungId, { at: number; n: number }>>`, `done` kept as derived selector `useDone(learnerId): string[]`.
- `STEADY_DAYS = [1, 3, 7, 21]`, `dueRungs(climbs, now: number, cap = 5): string[]` (oldest first), `steadyQuestions(rungIds, seed): Drill[]` (five, mixed), `steadied(learnerId, rungId, right: boolean, now)`.

- [ ] Tests: interval table; a miss keeps `n`; `n` 4 rests; migration from v1 gives `n: 0` and caps due at five; clock backwards gives no negative; persisted v1 JSON loads.
- [ ] Implement, wire the Today card and the ladder marks. Commit `feat(ladder): steadying, rungs come back after 1, 3, 7 and 21 days`.

### Task 4: The Ground

**Files:** Create `content/ground.ts`, `content/groundPractice.ts`; extend `route.ts`; content tests.

- [ ] Rungs `g-01 …`: letter families, short vowels, sukūn, shaddah, tanwīn, long vowels, joining, sun and moon letters. At least four drills each, "which do you hear" where a clip exists.
- [ ] "I can read Arabic" marks the level done (one tap, undoable).
- [ ] Export voice lines; awaiting list updated. Commit `feat(ladder): the Ground, reading the script`.

### Task 5: Find your rung

**Files:** Create `placement.ts`, `PlacementScreen.tsx`, `mobile/app/practice/grammar-placement.tsx`, tests.

**Interfaces:** `placementQuestions(): Drill[]` (one per three rungs, in order), `placedAt(answers: boolean[]): string | null` (the rung before the second miss).

- [ ] Tests, screen, offer to mark rungs below as done. Commit.

### Task 6: Level 2 content, and Level 1 lesson 11 brought back to the book

- [ ] Read `research_notes/Arabic curriculum for Jariya grammar/books_2_3_lesson_map.md`. Write `content/level2.ts` and `level2Practice.ts`, one rung per lesson in order, verified lessons first; five drills each.
- [ ] Content tests pass for the level (taught before used, one right answer, fully vowelled, clip or awaiting).
- [ ] Independent read by a fresh reviewer agent for Arabic errors; fix; commit.

### Task 7: Level 3 content

- [ ] As Task 6 for `content/level3.ts`.

### Task 8: Finish

- [ ] Whole-branch review by a fresh reviewer; fix findings.
- [ ] Handoff note; report to the owner what is waiting on them (voice clips, teacher review, native string review).
