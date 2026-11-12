import { describe, expect, it } from 'vitest';
import { applyWordAnswer, WORD_INTERVALS } from '../../src/progress/ladder.js';

const D = '2026-11-12';

describe('applyWordAnswer', () => {
  it('a new word answered right starts learning, due tomorrow', () => {
    expect(applyWordAnswer(null, true, D)).toEqual({
      state: 'learning',
      streak: 1,
      due_on: '2026-11-13',
    });
  });

  it('the third right answer in a row masters the word, due in a week', () => {
    expect(applyWordAnswer({ streak: 2 }, true, D)).toEqual({
      state: 'mastered',
      streak: 3,
      due_on: '2026-11-19',
    });
  });

  it('a long streak keeps growing but the gap stops at 30 days', () => {
    expect(applyWordAnswer({ streak: 5 }, true, D)).toEqual({
      state: 'mastered',
      streak: 6,
      due_on: '2026-12-12',
    });
    expect(applyWordAnswer({ streak: 40 }, true, D).due_on).toBe('2026-12-12');
  });

  it('a wrong answer sends any word back to learning, due tomorrow', () => {
    expect(applyWordAnswer({ streak: 9 }, false, D)).toEqual({
      state: 'learning',
      streak: 0,
      due_on: '2026-11-13',
    });
    expect(applyWordAnswer(null, false, D)).toEqual({
      state: 'learning',
      streak: 0,
      due_on: '2026-11-13',
    });
  });

  it('the ladder is 1, 3, 7, 14, 30 days', () => {
    expect(WORD_INTERVALS).toEqual([1, 3, 7, 14, 30]);
  });
});
