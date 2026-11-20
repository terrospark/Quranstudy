import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ALGORITHM_CONFIG,
  habitRules,
  parseAlgorithmConfig,
  schedulerVersionNumber,
  workloadRules,
} from '../../src/progress/algorithmConfig.js';

describe('versioned algorithm configuration (spec §22)', () => {
  it('ships one versioned document with the spec defaults', () => {
    expect(DEFAULT_ALGORITHM_CONFIG.algorithm_version).toBe('1.0.0');
    expect(habitRules()).toEqual({
      evaluationWindowDays: 28,
      goalAdjustmentDays: 7,
      maximumIncreasePercent: 10,
    });
    expect(workloadRules()).toEqual({
      newWordsPerDay: 5,
      maxNewWords: 10,
      maxVocabularyReviews: 30,
      minNewWords: 0,
    });
    expect(DEFAULT_ALGORITHM_CONFIG.retention.scheduler).toBe('FSRS');
  });

  it('accepts a valid alternate version and exposes its rules', () => {
    const v2 = parseAlgorithmConfig({
      ...DEFAULT_ALGORITHM_CONFIG,
      algorithm_version: '2.0.0',
      habit: { evaluation_window_days: 21, goal_adjustment_days: 5, maximum_increase_percent: 15 },
      vocabulary: {
        selection_strategy: 'frequency_first',
        default_new_words: 3,
        maximum_new_words: 8,
        maximum_reviews: 20,
      },
    });
    expect(v2.algorithm_version).toBe('2.0.0');
    expect(habitRules(v2).evaluationWindowDays).toBe(21);
    expect(workloadRules(v2).maxVocabularyReviews).toBe(20);
  });

  it('falls back wholesale to defaults for malformed config, never applying half a version', () => {
    expect(parseAlgorithmConfig(null)).toEqual(DEFAULT_ALGORITHM_CONFIG);
    expect(parseAlgorithmConfig({ algorithm_version: '9.9.9' })).toEqual(DEFAULT_ALGORITHM_CONFIG);
    expect(
      parseAlgorithmConfig({
        ...DEFAULT_ALGORITHM_CONFIG,
        vocabulary: { ...DEFAULT_ALGORITHM_CONFIG.vocabulary, default_new_words: -1 },
      }),
    ).toEqual(DEFAULT_ALGORITHM_CONFIG);
  });

  it('derives a stable smallint from the pinned scheduler version', () => {
    expect(schedulerVersionNumber()).toBeGreaterThan(0);
    expect(schedulerVersionNumber()).toBeLessThanOrEqual(32_767);
    expect(schedulerVersionNumber()).toBe(schedulerVersionNumber());
  });
});
