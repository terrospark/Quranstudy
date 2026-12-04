import { describe, expect, it } from 'vitest';
import { previewWordIntervals, scheduleWordReview } from '../../src/progress/fsrs.js';

describe('FSRS-6 word scheduler', () => {
  it('previews compact intervals from the same new-card state for each rating', () => {
    expect(previewWordIntervals(null, '2026-11-17')).toEqual({
      again: '1m',
      hard: '6m',
      good: '10m',
      easy: '8d',
    });
  });

  it('matches a pinned default-parameter golden and is deterministic', () => {
    const first = scheduleWordReview(null, 'good', '2026-11-17');
    expect(first).toEqual({
      stability: 2.3065,
      difficulty: 2.11810397,
      fsrs_state: 1,
      scheduled_days: 0,
      reps: 1,
      lapses: 0,
      last_rating: 3,
      due_on: '2026-11-17',
      state: 'learning',
    });
    expect(scheduleWordReview(null, 'good', '2026-11-17')).toEqual(first);
  });

  it('keeps the four ratings distinct and uses the supplied local date for due dates', () => {
    const ratings = ['again', 'hard', 'good', 'easy'] as const;
    const schedules = ratings.map((rating) => scheduleWordReview(null, rating, '2026-11-17'));
    expect(new Set(schedules.map((schedule) => schedule.stability)).size).toBe(4);
    expect(new Set(schedules.map((schedule) => schedule.last_rating))).toEqual(
      new Set([1, 2, 3, 4]),
    );
    expect(schedules[3]).toMatchObject({ due_on: '2026-11-25', scheduled_days: 8 });
  });

  it('uses the learner-local review date instead of the UTC date of last_reviewed_at', () => {
    const base = {
      stability: 8.2956,
      difficulty: 1,
      fsrs_state: 2,
      scheduled_days: 8,
      reps: 1,
      lapses: 0,
      due_on: '2026-11-25',
    };
    // Reviewed locally on the 24th, but the instant lands on the 25th in UTC.
    const localDate = scheduleWordReview(
      { ...base, last_reviewed_at: '2026-11-25T01:00:00.000Z', last_reviewed_on: '2026-11-24' },
      'good',
      '2026-11-26',
    );
    // The same two-day gap expressed as an instant that is already on the 24th in UTC.
    const utcDate = scheduleWordReview(
      { ...base, last_reviewed_at: '2026-11-24T01:00:00.000Z' },
      'good',
      '2026-11-26',
    );
    expect(localDate).toEqual(utcDate);
  });

  it('counts Again as a lapse from Review and marks a stable Review card mastered', () => {
    const reviewed = scheduleWordReview(
      {
        stability: 8.2956,
        difficulty: 1,
        fsrs_state: 2,
        scheduled_days: 8,
        reps: 1,
        lapses: 0,
        last_reviewed_at: '2026-11-17T19:45:00.000Z',
        due_on: '2026-11-25',
      },
      'again',
      '2026-11-25',
    );
    expect(reviewed).toMatchObject({ fsrs_state: 3, lapses: 1, due_on: '2026-11-25' });

    const mastered = scheduleWordReview(
      {
        stability: 8.2956,
        difficulty: 1,
        fsrs_state: 2,
        scheduled_days: 8,
        reps: 1,
        lapses: 0,
        last_reviewed_at: '2026-11-17T19:45:00.000Z',
        due_on: '2026-11-25',
      },
      'good',
      '2026-11-25',
    );
    expect(mastered).toMatchObject({ fsrs_state: 2, stability: 38.90515015, state: 'mastered' });
  });
});
