import { describe, expect, it } from '@jest/globals';

jest.mock('../client', () => {
  class ApiError extends Error {}
  return { api: jest.fn(), ApiError };
});
jest.mock('../supabase', () => ({ supabase: null }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() },
}));

import { parseDailyPlan } from '../dailyPlan';

describe('Phase 4 daily plan parser', () => {
  it('parses a plan response into typed, ordered activities', () => {
    const plan = parseDailyPlan({
      plan: {
        id: 'p1', date: '2026-11-19',
        reading: { unit: 'ayahs', target: 5, adjusted: false, reason: 'maintain' },
        vocabulary: { due_reviews: 3, new_words: 2, context_exercises: 1 },
        estimated_duration_minutes: 12,
        algorithm_version: '1.0.0',
        status: 'active',
        activities: [
          { id: 'a2', type: 'vocabulary_review', activity_order: 1, status: 'pending', reference_id: null },
          { id: 'a1', type: 'reading', activity_order: 0, status: 'completed', completed_at: '2026-11-19T09:00:00Z' },
        ],
      },
    });
    expect(plan).toMatchObject({ id: 'p1', date: '2026-11-19', algorithmVersion: '1.0.0' });
    expect(plan?.reading.target).toBe(5);
    expect(plan?.vocabulary.dueReviews).toBe(3);
    expect(plan?.activities.map((a) => a.type)).toEqual(['reading', 'vocabulary_review']);
    expect(plan?.activities[0]?.status).toBe('completed');
    expect(plan?.activities[0]?.completedAt).toBeTruthy();
  });

  it('returns null for missing or malformed data', () => {
    expect(parseDailyPlan(null)).toBeNull();
    expect(parseDailyPlan({})).toBeNull();
    expect(parseDailyPlan({ plan: {} })).toBeNull();
  });

  it('tolerates unknown activity types and missing fields', () => {
    const plan = parseDailyPlan({
      plan: {
        id: 'p2', date: '2026-11-20', reading: {}, vocabulary: {},
        activities: [
          { id: 'a1', type: 'mystery', activity_order: 0 },
          { id: 'a2', type: 'reading', activity_order: 1 },
        ],
      },
    });
    expect(plan?.activities).toHaveLength(1);
    expect(plan?.activities[0]?.type).toBe('reading');
    expect(plan?.reading.unit).toBe('ayahs');
    expect(plan?.estimatedDurationMinutes).toBeNull();
  });
});
