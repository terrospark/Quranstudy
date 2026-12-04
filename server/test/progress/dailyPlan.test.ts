import { describe, expect, it } from 'vitest';
import {
  generateDailyPlan,
  TIME_POLICY,
  type DailyPlanInput,
} from '../../src/progress/dailyPlan.js';
import type { ContextualPractice } from '../../src/progress/contextualAyahs.js';
import { DEFAULT_HABIT_RULES } from '../../src/progress/habit.js';
import { DEFAULT_WORKLOAD } from '../../src/progress/workload.js';

const ctx: ContextualPractice = { verseKey: '2:1', lemmas: ['عِلْم'], reason: 'due' };

const base = (over: Partial<DailyPlanInput> = {}): DailyPlanInput => ({
  date: '2026-11-19',
  algorithmVersion: '1.0.0',
  flags: { contextual_reinforcement: true, adaptive_reading_goals: true, backlog_management: true },
  habitDays: [],
  habitRules: DEFAULT_HABIT_RULES,
  goal: { unit: 'ayahs', amount: 5, fixedGoal: false, maxDailyTarget: null },
  inactivityDays: null,
  dueReviews: 0,
  preferredNewWords: 5,
  workload: DEFAULT_WORKLOAD,
  newCandidates: [
    { lemma: 'عِلْم', occurrences: 100, mastered: false, known: false },
    { lemma: 'قَلْب', occurrences: 90, mastered: false, known: false },
    { lemma: 'كِتَاب', occurrences: 80, mastered: false, known: false },
    { lemma: 'نُور', occurrences: 70, mastered: false, known: false },
    { lemma: 'مَاء', occurrences: 60, mastered: false, known: false },
    { lemma: 'سَمَاء', occurrences: 50, mastered: false, known: false },
  ],
  contextualAyahs: [ctx],
  ...over,
});

describe('generateDailyPlan (spec §8 steps 1-8, §9 priorities)', () => {
  it('emits activities in the strict §9 priority order, reading first', () => {
    // dueReviews > 0 so every section is populated; empty sections are omitted (P3 #8).
    const plan = generateDailyPlan(base({ dueReviews: 5 }));
    expect(plan.activities.map((a) => a.type)).toEqual([
      'reading',
      'vocabulary_review',
      'new_vocabulary',
      'context_practice',
    ]);
  });

  it('omits activities for empty or flag-disabled sections (no phantom tasks)', () => {
    const plan = generateDailyPlan(
      base({
        dueReviews: 0,
        newCandidates: [],
        contextualAyahs: [],
      }),
    );
    expect(plan.activities.map((a) => a.type)).toEqual(['reading']);
  });

  it('emits one context_practice activity per ayah, each with its verse key', () => {
    const plan = generateDailyPlan(
      base({
        dueReviews: 5,
        contextualAyahs: [
          { verseKey: '2:1', lemmas: ['عِلْم'], reason: 'due' },
          { verseKey: '3:5', lemmas: ['قَلْب'], reason: 'recent' },
        ],
      }),
    );
    const refs = plan.activities
      .filter((a) => a.type === 'context_practice')
      .map((a) => a.referenceId);
    expect(refs).toEqual(['2:1', '3:5']);
  });

  it('caps the reading target for readers still learning letters, unless the goal is fixed', () => {
    expect(generateDailyPlan(base({ learningLevel: 'learning_letters' })).readingGoal.target).toBe(
      1,
    );
    expect(generateDailyPlan(base({ learningLevel: 'cannot_read' })).readingGoal.target).toBe(1);
    expect(
      generateDailyPlan(
        base({
          learningLevel: 'cannot_read',
          goal: { unit: 'ayahs', amount: 5, fixedGoal: true, maxDailyTarget: null },
        }),
      ).readingGoal.target,
    ).toBeGreaterThan(1);
  });

  it('keeps reading even with no vocabulary work (activities are not mutually dependent)', () => {
    const plan = generateDailyPlan(
      base({
        dueReviews: 0,
        newCandidates: [],
        contextualAyahs: [],
        flags: {
          contextual_reinforcement: false,
          adaptive_reading_goals: false,
          backlog_management: true,
        },
      }),
    );
    expect(plan.activities[0]?.type).toBe('reading');
    expect(plan.readingGoal.target).toBeGreaterThanOrEqual(1);
    expect(plan.contextualPractice).toEqual([]);
  });

  it('caps due reviews by the configured sitting maximum (:317)', () => {
    expect(generateDailyPlan(base({ dueReviews: 100 })).vocabularyReviews).toBe(
      DEFAULT_WORKLOAD.maxVocabularyReviews,
    );
  });

  it('applies the backlog-aware new-word allowance (:331-343)', () => {
    expect(generateDailyPlan(base({ dueReviews: 40 })).newVocabulary).toHaveLength(0);
    expect(generateDailyPlan(base({ dueReviews: 25 })).newVocabulary).toHaveLength(2);
    expect(generateDailyPlan(base({ dueReviews: 15 })).newVocabulary).toHaveLength(3);
    expect(generateDailyPlan(base({ dueReviews: 0 })).newVocabulary).toHaveLength(5);
  });

  it('skips backlog capping when backlog_management is disabled', () => {
    const plan = generateDailyPlan(
      base({
        dueReviews: 25,
        flags: {
          contextual_reinforcement: true,
          adaptive_reading_goals: true,
          backlog_management: false,
        },
      }),
    );
    expect(plan.newVocabulary).toHaveLength(5);
  });

  it('does not adapt the goal when adaptive_reading_goals is disabled', () => {
    const plan = generateDailyPlan(
      base({
        flags: {
          contextual_reinforcement: true,
          adaptive_reading_goals: false,
          backlog_management: true,
        },
      }),
    );
    expect(plan.readingGoal.adjusted).toBe(false);
    expect(plan.readingGoal.target).toBe(5);
    expect(plan.readingGoal.reason).toBe('adaptive_reading_goals_disabled');
  });

  it('drops contextual practice when the flag is off', () => {
    const plan = generateDailyPlan(
      base({
        flags: {
          contextual_reinforcement: false,
          adaptive_reading_goals: true,
          backlog_management: true,
        },
      }),
    );
    expect(plan.contextualPractice).toEqual([]);
  });

  it('trims optional work to the stated study-time budget but protects reading and reviews', () => {
    const plan = generateDailyPlan(
      base({
        dueReviews: 5, // protected: 2.5 min
        availableStudyMinutes: 2, // only enough for reading (5 ayahs ~5 min)... reading still wins
      }),
    );
    expect(plan.activities[0]?.type).toBe('reading');
    expect(plan.readingGoal.target).toBeGreaterThanOrEqual(1);
    // Optional new words/context are trimmed to zero when no budget remains.
    expect(plan.newVocabulary).toEqual([]);
    expect(plan.contextualPractice).toEqual([]);
  });

  it('derives duration from real counts via the documented policy', () => {
    // Disable adaptation so the reading target is the known base amount (5).
    const plan = generateDailyPlan(
      base({
        dueReviews: 2,
        flags: {
          contextual_reinforcement: false,
          adaptive_reading_goals: false,
          backlog_management: true,
        },
      }),
    );
    expect(plan.estimatedDurationMinutes).toBe(
      Math.ceil(
        5 * TIME_POLICY.minutesPerAyahRead +
          2 * TIME_POLICY.minutesPerReview +
          5 * TIME_POLICY.minutesPerNewWord +
          0 * TIME_POLICY.minutesPerContextAyah,
      ),
    );
  });

  it('stamps the active algorithm version and local date', () => {
    const plan = generateDailyPlan(base({ algorithmVersion: '2.1.0', date: '2026-11-20' }));
    expect(plan.algorithmVersion).toBe('2.1.0');
    expect(plan.date).toBe('2026-11-20');
  });
});
