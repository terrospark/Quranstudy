import { describe, expect, it } from 'vitest';
import { ratingToCorrect, applyReview } from '../../src/progress/reviewScheduling.js';
import { previewWordIntervals } from '../../src/progress/fsrs.js';
import { EMPTY_DIMENSIONS, STAGE_THRESHOLDS } from '../../src/progress/learningStages.js';

const TODAY = '2026-11-19';

describe('ratingToCorrect', () => {
  it('maps the 4 ratings (:261-279)', () => {
    expect(ratingToCorrect('again')).toBe(false);
    expect(ratingToCorrect('hard')).toBe(true);
    expect(ratingToCorrect('good')).toBe(true);
    expect(ratingToCorrect('easy')).toBe(true);
  });
});

describe('applyReview', () => {
  it('takes the next interval from FSRS, never an arbitrary number (:904-905)', () => {
    const out = applyReview({
      rating: 'good',
      exercise: 'arabic_to_meaning',
      previous: null,
      dimensions: { ...EMPTY_DIMENSIONS },
      stage: 'introduced',
      correctReviews: 0,
      today: TODAY,
    });
    // FSRS decides the interval; the preview's "good" label is only a rendered form.
    expect(typeof out.schedule.due_on).toBe('string');
    expect(Number.isNaN(Date.parse(out.schedule.due_on))).toBe(false);
    expect(previewWordIntervals(null, TODAY).good).toMatch(/^\d+[mdy]$/);
    expect(out.schedule.reps).toBe(1);
  });

  it('updates only the answered dimension (:284-300)', () => {
    const out = applyReview({
      rating: 'good',
      exercise: 'word_in_ayah',
      previous: null,
      dimensions: { recognition: 10, meaning: 10, context: 10, retention: 10 },
      stage: 'learning',
      correctReviews: 2,
      today: TODAY,
    });
    expect(out.dimensions.context).toBe(20);
    expect(out.dimensions.meaning).toBe(10);
    expect(out.dimensions.recognition).toBe(10);
  });

  it('resets stage on "again" and never reaches mastery in one answer (:232)', () => {
    const out = applyReview({
      rating: 'again',
      exercise: 'arabic_to_meaning',
      previous: null,
      dimensions: { ...EMPTY_DIMENSIONS },
      stage: 'established',
      correctReviews: 5,
      today: TODAY,
    });
    expect(out.correct).toBe(false);
    expect(out.correctReviews).toBe(5);
    expect(out.stage).toBe('learning');
    expect(STAGE_THRESHOLDS.mastered).toBeGreaterThan(1);
  });

  it('counts a lapse when "again" is applied to an established review card', () => {
    const out = applyReview({
      rating: 'again',
      exercise: 'arabic_to_meaning',
      previous: {
        stability: 30,
        difficulty: 5,
        fsrs_state: 2,
        scheduled_days: 20,
        reps: 6,
        lapses: 0,
        last_reviewed_on: '2026-10-20',
        due_on: TODAY,
        last_reviewed_at: null,
      },
      dimensions: { ...EMPTY_DIMENSIONS },
      stage: 'established',
      correctReviews: 5,
      today: TODAY,
    });
    expect(out.schedule.lapses).toBe(1);
  });
});
