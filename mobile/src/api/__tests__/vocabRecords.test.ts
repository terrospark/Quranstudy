import { describe, expect, it } from '@jest/globals';
import {
  parseExerciseResult,
  parseExposureResult,
  parseVocabRecordDetail,
  parseVocabRecords,
  parseVerifiedLemma,
} from '../vocabRecords';

jest.mock('../client', () => {
  class ApiError extends Error {}
  return { api: jest.fn(), ApiError };
});
jest.mock('../supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

describe('parseVocabRecords', () => {
  it('maps records and keeps the derived-frequency flag', () => {
    const r = parseVocabRecords({
      records: [
        { lemma: 'مِن', learning_state: 'mastered', example: '1:1:1', occurrences: 3067, surah_count: 114 },
        { lemma: 'بَادِئ', learning_state: 'introduced' },
      ],
      frequency_source: 'derived_unverified',
      data_status: 'unverified',
    });
    expect(r.records).toHaveLength(2);
    expect(r.records[0].learning_state).toBe('mastered');
    expect(r.records[0].occurrences).toBe(3067);
    expect(r.records[1].learning_state).toBe('introduced');
    expect(r.frequency_source).toBe('derived_unverified');
    expect(r.data_status).toBe('unverified');
  });

  it('falls back safely on malformed payloads', () => {
    const r = parseVocabRecords({ records: [null, { lemma: 5, learning_state: 'bogus' }] });
    expect(r.records[0].lemma).toBe('');
    expect(r.records[0].learning_state).toBe('unseen');
    expect(r.records[0].occurrences).toBe(0);
  });
});

describe('parseVocabRecordDetail', () => {
  it('maps the four knowledge dimensions', () => {
    const d = parseVocabRecordDetail({
      lemma: 'عِلْم', learning_state: 'developing', recognition_score: 2, meaning_score: 3,
      context_score: 1, retention_score: 4,
      dimensions: { recognition: 2, meaning: 3, context: 1, retention: 4 },
    });
    expect(d.learning_state).toBe('developing');
    expect(d.dimensions).toEqual({ recognition: 2, meaning: 3, context: 1, retention: 4 });
  });
});

describe('parseVerifiedLemma', () => {
  it('maps verified corpus data and its provenance', () => {
    const v = parseVerifiedLemma({
      arabic_text: 'مِن', normalized_text: 'مِن', root: null,
      primary_meaning: 'from', part_of_speech: 'N', occurrence_count: 3067,
      surah_count: 114, frequency_rank: 1,
      dataset_source: 'quranic-arabic-corpus-0.4+qf-glosses', dataset_version: '1.0.0',
      data_status: 'verified',
    });
    expect(v.arabic_text).toBe('مِن');
    expect(v.frequency_rank).toBe(1);
    expect(v.root).toBeNull();
    expect(v.dataset_source).toMatch(/quranic-arabic-corpus/);
    expect(v.data_status).toBe('verified');
  });
});

describe('exercise and exposure results', () => {
  it('maps an exercise result and its replay flag', () => {
    const r = parseExerciseResult({ lemma: 'مِن', learning_state: 'learning', replayed: true });
    expect(r.learning_state).toBe('learning');
    expect(r.replayed).toBe(true);
  });

  it('maps an exposure result and forces the unchanged-stage flag', () => {
    const r = parseExposureResult({ lemma: 'مِن', context_understanding: 'exposed', learning_state: 'mastered' });
    expect(r.context_understanding).toBe('exposed');
    expect(r.learning_state_unchanged).toBe(true);
  });
});
