# Learn tab redesign: general Arabic roadmap (Phase 1 plan)

Status: draft for review. No code changed yet.
Branch: `feat/marhaba-roadmap`, worktree `Quranstudy-wt-roadmap`, based on `feat/arabic-ladder` (ec7dd3b5).

## 1. Source

- Roadmap: `arabic-in-one-year-roadmap-9ee21e0e1e.pdf` (21 pages, scanned). OCR'd with tesseract 5.5.6 (eng+ara) at 200 dpi. Arabic script OCR is imperfect; every Arabic form must be checked by a human before it ships.
- Marketing page: `marhaba!, Authentic Arabic, simplified..html`. Used for the level and milestone names only.
- Decision (user): teach general Arabic, the six levels and word milestones. Write all lessons and wording fresh. Do not copy the roadmap's text.

## 2. What the roadmap contains (from the OCR)

- Six levels, named on the marketing page: 1 Reader (letters, sounds, first words), 2 Student (core vocabulary, sentence structure), 3 Intermediate (grammar, morphology), 4 Advanced (case endings, complex texts), 5 Fluent (rhetoric), 6 Native (full command). The PDF does not say which rule block belongs to which level. This is an open question (see section 9).
- 110 grammar rules in four blocks, from the PDF's timeline: al-Ajurrūmiyya's 27 basic rules (months 3 to 6), its 43 case rules (rules 28 to 70, months 6 to 7), 27 sarf rules on word shape (months 7 to 8), and the last 13 rules (months 9 to 12).
- Word lists: 1,200 words in 13 topics, from 340 roots (PDF page 4). About 1,210 words in total are listed.
- Word milestones: 1, 150, 500, 1,000 and 2,500 words (marketing page). The roadmap's word list has only about 1,210 words, so the 2,500 milestone cannot be reached from this content alone. It must not be shown as attainable until more words exist.
- Quran coverage figures in the PDF (53.8% for the 1,200 words; about 81% for the Quran's own 500 most common words) describe the Quran, not this course. They are not used in the app.
- A root dictionary ("look up the root", "read the family"), and a notebook by root.
- Review by FSRS spaced repetition. Each word is a flashcard, timed by FSRS.
- Verify the level counts and the rule numbers again against the PDF page images once the Arabic is proofed.

## 3. Current state (feat/arabic-ladder)

| Area | Where | Today |
|---|---|---|
| Learn tab | `mobile/app/(tabs)/learn.tsx`, `src/screens/learn/LearnNative.tsx` | Shows Arabic Ladder, Al-Fātiḥah card, Review and practice doors |
| Ladder | `src/features/grammar/ladder/*`, `route.ts`, `chapters.ts`, `content/ground.ts, level1.ts, level2{,a,b,c}.ts, level3{,a,b,c}.ts` | 99 rungs, from `ROUTE` in `route.ts`: Ground 10 (`g-`), level 1 24 (`b1-`), level 2 31 (`b2-`), level 3 34 (`b3-`). The first draft of this plan said 34; that was only Ground plus level 1 |
| Progress | `routeStore.ts` (zustand persist, per learner, version 2 with `migrateRoute`) | `done` and `climbs` per learner |
| Steadying | `steady.ts`, `steadyDays.ts` | Reminders after 1, 3, 7, 21 days; not part of Review |
| Vocabulary API | `src/api/vocab.ts`, server `progress/vocab*.ts` | Word summary, quiz, answer, word states, due words |
| Roots API | `src/api/roots.ts`, server `roots/*` | Quran root data, not general Arabic |
| Server grammar | `server/src/grammar/*` | Grammar Items scheduled in the shared FSRS Review queue (ADR 0002) |
| Decisions | ADR 0010 (Al-Fātiḥah), ADR 0022 (Arabic Ladder) | Both describe the current Learn tab |

Baseline checks on the worktree: `npm run typecheck` passes. `npm run lint` has 1 existing error in `src/platform/WebColumn.web.tsx` (not ours) and 87 warnings. Targeted Jest run (grammar, fatihah, vocab API, app routes): 68 suites, 821 tests, all passing. Dart is not installed, so `app/` cannot be checked here.

## 4. Gap analysis

| Roadmap item | Have | Gap |
|---|---|---|
| Six levels, a level map | 3 levels in the Ladder | Add levels 4 to 6; a new screen structure for levels |
| 110 grammar rules | 99 rungs, of which only some are grammar rules | Gap to be measured rule by rule once the rule manifest exists. Rungs reuse is possible where content matches; the earlier "roughly 3x" estimate was based on the wrong rung count |
| About 1,200 topic words with root and plural | Quran vocab only; Ladder words are per rung | General-Arabic word bank, with topic, root, plural; no server data yet |
| Word milestones (1, 150, 500, 1,000, 2,500) | None for general Arabic | New progress counter and milestone screen |
| Root dictionary and root notebook | Quran roots only | New general-Arabic root index and notebook |
| FSRS flashcards for words | Server FSRS exists for Quran words and Grammar Items | Decision needed: see Q1 |
| Learn tab layout | Three sections (Ladder, Fātiḥah, doors) | Redesign around levels and milestones; keep Fātiḥah as its own card |
| Existing Ladder progress | Per-learner rungs on phone (`jariya-grammar-route`, version 2) | Left untouched. The new store seeds itself once per learner from it (see section 6) |

## 5. Proposed screen structure

Learn tab home: a header with the current level and a milestone progress bar, then "Today" (due cards and the next unit), then the level list (six cards, each showing units done), then the Fātiḥah card and the Review and practice doors.

- Level screen: its units in order, each with grammar rules, a word list, and a unit check.
- Unit screen: teach text, rule examples, drills (reusing the existing drill and quiz code).
- Words screen: all words, filter by topic, root, and status; milestone counter.
- Root notebook: words grouped by root.
- Milestone screen: word-count milestones and what each unlocks.

## 6. Proposed data model

Content (static, in the app, versioned):
- `Level { id, number, title, units[] }`
- `Unit { id, levelId, title, rules[], wordTopicIds[], checkId }`
- `Rule { id, unitId, teach[], examples[] }` (one rule per roadmap grammar rule)
- `Word { lemma, arabic, english, topic, root, plural?, levelId }`

Progress (per learner, phone, zustand persist, new version with a migration):
- `rulesDone: Record<learnerId, string[]>` (progress is per rule; units and levels are derived, so this replaces an earlier `unitsDone` line)
- `wordState: Record<learnerId, Record<lemma, { at, n, again? }>>` (the same shape as `Climb`, so `steady.ts` logic is reused)
- `milestone: derived from count of words in state` (thresholds from line 17: `seedFromRoute`'s `milestoneFor` in `progress.ts`)

Migration (revised after advisor review):
- The old store `jariya-grammar-route` stays at version 2 and is never written by the new code. Older builds keep working, and the original data stays recoverable.
- The new store has its own key (`jariya-roadmap`). Once per learner, after both stores have hydrated, it seeds from the old store and sets a per-learner `seeded` flag, so the seeding runs once and is idempotent.
- Progress is tracked per rule, not per unit or level. Units and levels are derived from rule progress.
- A map `rungId -> ruleId[]` plus an explicit "no match" list. Tests check that every `ROUTE` id is in the map or on the list, and that every target rule exists.
- Carried over from a rung: its `at`, `n` and `again` values. A rung in `done` with no climb stays done with no climb, so it is never steadied.

## 7. Files likely to change

- New: `src/features/learnRoadmap/` (content, progress store, screens, tests); new ADR `docs/adr/0023-general-arabic-roadmap.md` that supersedes ADR 0010 and 0022 in part.
- ADR 0023 supersedes ADR 0022 in full (the Ladder becomes the six levels), and ADR 0010 in part only (the Al-Fātiḥah card stays on the Learn tab).
- Changed: `mobile/app/(tabs)/learn.tsx`, `src/screens/learn/LearnNative.tsx`, `LearnPathNative.tsx`, `LearnPathSwift.tsx` (iOS/Android/Swift variants), `src/copy.ts`, `routeStore.ts` (migration), `src/features/grammar/ladder/*` (replaced by the new home).
- Old Ladder code is removed only after nothing references it (Phase 5).
- Server: no change expected for the first version. Word states stay on the phone. Syncing general-Arabic progress to the server would be a later step.

## 8. Phases and acceptance criteria

- **Phase 2, foundation:** content types, the progress store with the migration, and tests for the migration and milestone counts. Acceptance: tests pass; migration test covers every old rung id.
- **Phase 3, vertical slice:** Level 1 end to end (home, level screen, one unit with rules, words and a check) run in the app. Acceptance: the unit can be completed, the progress saves and survives an app restart, and the Learn tab still shows Fātiḥah and doors.
- **Phase 4, expansion:** levels 2 to 6 in groups of two, with build and tests after each group. Acceptance: every roadmap rule and word list appears once in the content and has a test that counts it.
- **Phase 5, finish:** loading, empty, error and offline states; accessibility labels and font scaling; phone and tablet sizes; regression pass on Home, Practice, Reader; remove old Ladder code only when unreferenced. Acceptance: typecheck, lint (no new errors) and the whole mobile Jest suite pass.

## 9. Decisions and open questions

- **Decided (Q1, user):** General-Arabic word flashcards use the phone's own spaced-repetition schedule (the steadying logic), kept separate from the Quran Review queue. No server work for the first version.
- **Decided (Q2, user):** The six new levels replace the three Ladder levels. Existing rungs are kept only where their content matches a new unit; the rest of the progress is migrated, not deleted.
- **Decided (Q2a, user):** Level mapping: Level 1 Reader = the Ground letters; Level 2 Student = the 1,200-word vocabulary and sentence structure; Level 3 Intermediate = the 27 basic rules plus the 27 sarf rules; Level 4 Advanced = the 43 case-ending rules; Level 5 Fluent = the last 13 rules; Level 6 Native = no content yet (stays empty).
- **Open (Q3):** Arabic text from the OCR must be human-proofed before it ships. Who checks it?
- **Resolved (Q4):** All 110 rule titles were recovered from the PDF pages at 400 dpi, cropped and read again by column. The manifest is in `mobile/src/features/learnRoadmap/rules.ts`, with tests in `__tests__/rules.test.ts` (5 passing). Titles are English only; `proofed` is false for all rules.
- **Open (Q4a):** Rule 105 is unclear in the OCR. Its English title is a placeholder ("I‘mal and ilgha' (title to be proofed)") and must be checked against the PDF page 13.
- **Open (Q4b):** The Arabic terms for every rule still need a human proof before release (Q3).


## Status (Phase 3, English-only screens)

Done: Level 1 units are the ten Ground chapters (`learnRoadmap/levels.ts`). The roadmap store records finished units per Learner and carries over old Ground completions once. The chapter screen takes `onComplete`, so a unit writes only to the roadmap store.

Screens, English only for now (`learnRoadmap/labels.ts`): the roadmap home (six levels; Level 1 lists its ten units; others say "Not written yet"), reached from the Learn tab card and `/practice/roadmap`. A unit opens at `/practice/roadmap-unit?unit=g-01`. Both routes and the card are off unless `EXPO_PUBLIC_ROADMAP=1`.

Still open before release: move the labels into `shared/strings` in en, ar and ha, which needs a human check of the Arabic and Hausa wording (Q3); Levels 2 to 6 (Phase 4).
