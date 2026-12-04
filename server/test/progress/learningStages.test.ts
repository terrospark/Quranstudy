import { describe, expect, it } from 'vitest';
import {
  advanceStage,
  applyExposure,
  availableExercises,
  dimensionFor,
  EMPTY_DIMENSIONS,
  introduce,
  LEARNING_STAGES,
  selectNextWords,
  STAGE_THRESHOLDS,
  updateDimension,
  type WordCandidate,
} from '../../src/progress/learningStages.js';

describe('stage definitions', () => {
  it('has the six spec stages in order', () => {
    expect([...LEARNING_STAGES]).toEqual([
      'unseen',
      'introduced',
      'learning',
      'developing',
      'established',
      'mastered',
    ]);
  });

  it('introduce only moves unseen → introduced', () => {
    expect(introduce('unseen')).toBe('introduced');
    expect(introduce('learning')).toBe('learning');
  });
});

describe('advanceStage', () => {
  it('never makes someone a master from a single correct answer (spec :232)', () => {
    let stage = introduce('unseen');
    stage = advanceStage(stage, 0, { correct: true });
    expect(stage).not.toBe('mastered');
    expect(stage).toBe('learning');
    const broad = { recognition: 60, meaning: 80, context: 50, retention: 50 };
    for (let i = 1; i <= STAGE_THRESHOLDS.mastered; i++) {
      stage = advanceStage(stage, i, { correct: true }, broad);
    }
    expect(stage).toBe('mastered');
  });

  it('does not advance on a wrong answer and drops to learning', () => {
    expect(advanceStage('established', 5, { correct: false, rating: 'again' })).toBe('learning');
    expect(advanceStage('unseen', 0, { correct: false })).toBe('unseen');
  });

  it('requires contextual and retention evidence to pass developing (spec :231, :284-300)', () => {
    const meaningOnly = { recognition: 80, meaning: 90, context: 0, retention: 0 };
    expect(advanceStage('developing', 8, { correct: true }, meaningOnly)).toBe('developing');
  });

  it('never moves backwards on a correct answer', () => {
    const broad = { recognition: 60, meaning: 80, context: 50, retention: 50 };
    expect(advanceStage('established', 8, { correct: true }, broad)).toBe('mastered');
    expect(advanceStage('mastered', 8, { correct: true }, broad)).toBe('mastered');
  });
});

describe('exercise sequencing (spec :253-254)', () => {
  it('has no exercises before introduction', () => {
    expect(availableExercises('unseen', 0)).toEqual([]);
  });

  it('starts with recognition + meaning recall only', () => {
    expect(availableExercises('introduced', 0)).toEqual(['arabic_to_meaning', 'meaning_to_arabic']);
  });

  it('unlocks audio/contextual/root once learning is underway', () => {
    const ex = availableExercises('learning', 2);
    expect(ex).toContain('word_in_ayah');
    expect(ex).toContain('listen_identify');
    expect(ex).toContain('root_identification');
    expect(ex).toContain('fill_meaning');
  });
});

describe('knowledge dimensions (spec :284-300)', () => {
  it('maps each exercise to a primary dimension', () => {
    expect(dimensionFor('arabic_to_meaning')).toBe('meaning');
    expect(dimensionFor('listen_identify')).toBe('recognition');
    expect(dimensionFor('word_in_ayah')).toBe('context');
    expect(dimensionFor('fill_meaning')).toBe('retention');
  });

  it('updates only the answered dimension and clamps 0..100', () => {
    const once = updateDimension(EMPTY_DIMENSIONS, 'arabic_to_meaning', true);
    expect(once.meaning).toBe(10);
    expect(once.recognition).toBe(0);
    const wrong = updateDimension(once, 'arabic_to_meaning', false);
    expect(wrong.meaning).toBe(0);
  });

  it('exposure alone never counts as recall (spec :357-359)', () => {
    expect(applyExposure('unseen', { revealed: false, independentlyRecalled: false })).toBe(
      'exposed',
    );
    expect(applyExposure('unseen', { revealed: true, independentlyRecalled: false })).toBe(
      'exposed',
    );
    expect(applyExposure('exposed', { revealed: true, independentlyRecalled: true })).toBe(
      'recalled',
    );
    expect(applyExposure('unseen', { revealed: false, independentlyRecalled: true })).toBe(
      'recognised',
    );
  });
});

describe('selectNextWords (spec §5.3)', () => {
  const word = (
    lemma: string,
    occurrences: number,
    extra: Partial<WordCandidate> = {},
  ): WordCandidate => ({
    lemma,
    occurrences,
    mastered: false,
    known: false,
    ...extra,
  });

  it('sorts by verified occurrence count desc with lemma asc tie-break (:214)', () => {
    const selected = selectNextWords([word('ب', 50), word('أ', 90), word('ت', 90)], {
      dailyNewWordLimit: 3,
      today: '2026-11-19',
    });
    expect(selected.map((s) => s.lemma)).toEqual(['أ', 'ت', 'ب']);
  });

  it('excludes mastered, known and recently-learned words', () => {
    const selected = selectNextWords(
      [
        word('mastered', 100, { mastered: true }),
        word('known', 90, { known: true }),
        word('recent', 80, { lastSeen: '2026-11-19' }),
        word('fresh', 70),
      ],
      { dailyNewWordLimit: 5, today: '2026-11-19' },
    );
    expect(selected.map((s) => s.lemma)).toEqual(['fresh']);
  });

  it('returns due reviews first and does not count them against the new-word cap (:216-217)', () => {
    const selected = selectNextWords(
      [word('new1', 100), word('new2', 90), word('due', 1, { due: true })],
      { dailyNewWordLimit: 1, today: '2026-11-19' },
    );
    expect(selected.map((s) => s.lemma)).toEqual(['due', 'new1']);
  });
});
