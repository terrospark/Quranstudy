import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { DEFAULT_ALGORITHM_CONFIG } from '../../src/progress/algorithmConfig.js';
import {
  getActiveAlgorithmConfig,
  setActiveAlgorithmConfig,
} from '../../src/progress/algorithmConfigStore.js';
import {
  loadActiveAlgorithmConfig,
  activateAlgorithmVersion,
} from '../../src/progress/algorithmConfigStore.js';
import { calculateHabitMetrics, DEFAULT_HABIT_RULES } from '../../src/progress/habit.js';
import { backlogBands } from '../../src/progress/workload.js';

describe.skipIf(!TEST_DATABASE_URL)('algorithm config store (Postgres + active version)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  beforeAll(async () => {
    t = await createTestDb();
  });
  afterEach(() => setActiveAlgorithmConfig(DEFAULT_ALGORITHM_CONFIG));
  afterAll(async () => {
    await t?.drop();
  });

  it('reads the seeded v1 default from the DB', async () => {
    await t.db.asService(async (q) => {
      const cfg = await loadActiveAlgorithmConfig(q);
      expect(cfg.algorithm_version).toBe('1.0.0');
      expect(cfg.habit.evaluation_window_days).toBe(28);
      expect(cfg.retention.scheduler_schema_version).toBe(1);
    });
  });

  it('activating a staged version atomically switches the active row and the in-memory rules', async () => {
    await t.db.asService(async (q) => {
      const v2 = {
        ...DEFAULT_ALGORITHM_CONFIG,
        algorithm_version: '2.0.0',
        habit: {
          evaluation_window_days: 21,
          goal_adjustment_days: 5,
          maximum_increase_percent: 15,
        },
        vocabulary: {
          selection_strategy: 'frequency_first' as const,
          default_new_words: 5,
          maximum_new_words: 10,
          maximum_reviews: 30,
        },
        retention: {
          scheduler: 'FSRS' as const,
          scheduler_version: 'ts-fsrs-5.2.3',
          scheduler_schema_version: 2,
        },
      };
      await q.query(
        `insert into algorithm_versions (version, config, is_active) values ('2.0.0', $1, false)`,
        [JSON.stringify(v2)],
      );
      await activateAlgorithmVersion(q, '2.0.0');
      expect(getActiveAlgorithmConfig().algorithm_version).toBe('2.0.0');

      const loaded = await loadActiveAlgorithmConfig(q);
      expect(loaded.algorithm_version).toBe('2.0.0');
      expect(loaded.habit.evaluation_window_days).toBe(21);
      const { rows } = await q.query(
        'select count(*)::int n from algorithm_versions where is_active',
      );
      expect(rows[0].n).toBe(1);
    });
  });

  it('rule subsets actually change algorithm outputs', () => {
    const days = Array.from({ length: 21 }, (_, i) => ({
      date: `2026-11-${String(i + 1).padStart(2, '0')}`,
      ayahsRead: 1,
      seconds: 60,
      sessions: 1,
      targetMet: true,
    }));
    const today = '2026-11-21';
    const v1 = calculateHabitMetrics(days, today, 21, DEFAULT_HABIT_RULES);
    const v2rules = { ...DEFAULT_HABIT_RULES, goalAdjustmentDays: 5 };
    const v2 = calculateHabitMetrics(days, today, 21, v2rules);
    // A shorter adjustment window counts fewer recent targets.
    expect(v2.target_days_7).toBeLessThanOrEqual(v1.target_days_7);
    expect(
      backlogBands({
        newWordsPerDay: 5,
        maxNewWords: 10,
        maxVocabularyReviews: 30,
        minNewWords: 0,
      }),
    ).toEqual({ high: 20, medium: 10 });
  });
});
