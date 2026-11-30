import { describe, expect, it } from '@jest/globals';

jest.mock('../client', () => {
  class ApiError extends Error {}
  return { api: jest.fn(), ApiError };
});
jest.mock('../supabase', () => ({ supabase: null }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() },
}));

import { parseAlgorithmVersion, parseDueQueue, parseWorkloadSettings } from '../reviewQueue';

describe('Phase 3 review queue parsers', () => {
  it('parses a merged due queue and keeps source and intervals', () => {
    const rows = parseDueQueue({
      due: [
        {
          source: 'vocab_record', lemma: 'نُور', due_on: '2026-11-18',
          learning_state: 'learning', next_intervals: { again: '1m', hard: '3d', good: '6d', easy: '14d' },
        },
        { source: 'word', lemma: 'قَلْب', due_on: '2026-11-19' },
      ],
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ source: 'vocab_record', lemma: 'نُور', dueOn: '2026-11-18' });
    expect(rows[0].nextIntervals?.good).toBe('6d');
    expect(rows[1].source).toBe('word');
  });

  it('tolerates a bare array and missing data', () => {
    expect(parseDueQueue(null)).toEqual([]);
    expect(parseDueQueue([{ lemma: 'عِلْم' }])[0]).toMatchObject({ lemma: 'عِلْم', source: 'word' });
  });

  it('parses and clamps workload settings from the settings response', () => {
    expect(
      parseWorkloadSettings({
        settings: { new_words_per_day: 5, max_vocab_reviews: 30, max_new_words: 10, min_new_words: 0 },
      }),
    ).toEqual({ newWordsPerDay: 5, maxVocabularyReviews: 30, maxNewWords: 10, minNewWords: 0 });
    expect(parseWorkloadSettings({}).newWordsPerDay).toBe(10);
  });

  it('parses the active algorithm version config (spec §22)', () => {
    const v = parseAlgorithmVersion({
      config: {
        algorithm_version: '1.0.0',
        habit: { evaluation_window_days: 28, goal_adjustment_days: 7, maximum_increase_percent: 10 },
        vocabulary: { selection_strategy: 'frequency_first', default_new_words: 5, maximum_new_words: 10, maximum_reviews: 30 },
        retention: { scheduler: 'FSRS', scheduler_version: 'ts-fsrs-5.2.3' },
      },
    });
    expect(v?.version).toBe('1.0.0');
    expect(v?.habit.evaluationWindowDays).toBe(28);
    expect(v?.retention.scheduler).toBe('FSRS');
    expect(parseAlgorithmVersion({})).toBeNull();
  });
});
