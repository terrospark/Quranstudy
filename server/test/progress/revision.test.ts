import { describe, expect, it } from 'vitest';
import { applyReview, applyStatus, REVIEW_INTERVALS } from '../../src/progress/revision.js';

const today = '2026-11-07';

describe('revision schedule', () => {
  it('memorized ayahs are first reviewed tomorrow', () => {
    expect(applyStatus('memorized', today)).toEqual({ box: 1, next_review_on: '2026-11-08' });
  });

  it('new and learning ayahs are not scheduled', () => {
    expect(applyStatus('new', today)).toEqual({ box: 0, next_review_on: null });
    expect(applyStatus('learning', today)).toEqual({ box: 0, next_review_on: null });
  });

  it('a good review moves to the next, longer interval', () => {
    expect(applyReview(1, 'good', today)).toEqual({ box: 2, next_review_on: '2026-11-10' });
    expect(applyReview(2, 'good', today)).toEqual({ box: 3, next_review_on: '2026-11-14' });
  });

  it('caps at the longest interval', () => {
    const max = REVIEW_INTERVALS.length;
    expect(applyReview(max, 'good', today)).toEqual({ box: max, next_review_on: '2027-01-06' });
  });

  it('a hard review goes back to tomorrow', () => {
    expect(applyReview(5, 'hard', today)).toEqual({ box: 1, next_review_on: '2026-11-08' });
  });
});
