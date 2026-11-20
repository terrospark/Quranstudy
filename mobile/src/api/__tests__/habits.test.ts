import { describe, expect, it } from '@jest/globals';
import { parseHabitConsistency, parseHabitDashboard } from '../habits';
import type { HabitDashboard } from '../types';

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

describe('parseHabitDashboard', () => {
  it('maps server snake_case fields and keeps the recommended amount', () => {
    const d = parseHabitDashboard({
      today: { date: '2026-11-19', qualifying: true, target_met: true, ayahs_read: 5, seconds: 900 },
      goal: { unit: 'ayahs', amount: 5, fixed: false, max_daily_target: 20 },
      metrics: {
        consistency_pct: 60,
        goal_completion_pct: 40,
        qualifying_days_7: 5,
        qualifying_days_28: 17,
        target_days_7: 4,
        target_days_28: 11,
        sessions_7: 5,
        active_seconds_7: 4200,
        window_days: 28,
        last_qualifying_date: '2026-11-19',
        inactivity_days: 0,
        weekly_consistent: true,
      },
      recovery: { mode: 'smaller_goal', recommendedAmount: 3, reason: 'long break' },
      recommendation: { adjustment: 'increase_5', recommendedAmount: 6, reason: 'strong week' },
    });
    expect(d.metrics.consistency_pct).toBe(60);
    expect(d.metrics.qualifying_days_28).toBe(17);
    expect(d.metrics.last_qualifying_date).toBe('2026-11-19');
    expect(d.recommendation.recommendedAmount).toBe(6);
    expect(d.recommendation.autoApply).toBe(false);
    expect(d.recovery.mode).toBe('smaller_goal');
    expect(d.goal.max_daily_target).toBe(20);
  });

  it('never throws on missing fields and picks safe defaults', () => {
    const d = parseHabitDashboard({});
    expect(d.goal.amount).toBe(1);
    expect(d.goal.fixed).toBe(false);
    expect(d.metrics.window_days).toBe(28);
    expect(d.recommendation.adjustment).toBe('none');
    expect(d.recovery.mode).toBe('none');
    expect(d.today.qualifying).toBe(false);
  });

  it('falls back to the snake_case recommended_amount variant', () => {
    const d = parseHabitDashboard({ recommendation: { adjustment: 'maintain', recommended_amount: 7 } });
    expect(d.recommendation.recommendedAmount).toBe(7);
  });

  it('clamps an unknown recovery mode to none', () => {
    const d = parseHabitDashboard({ recovery: { mode: 'bogus', recommendedAmount: 2 } });
    expect(d.recovery.mode).toBe('none');
  });
});

describe('parseHabitConsistency', () => {
  it('maps the summary and each day', () => {
    const c = parseHabitConsistency({
      date: '2026-11-19',
      consistency_28d: 50,
      goal_completion_28d: 25,
      qualifying_days_7: 3,
      qualifying_days_28: 14,
      sessions_7: 3,
      active_seconds_7: 1200,
      weekly_consistent: false,
      days: [{ date: '2026-11-19', qualifying: true, target_met: false, ayahs_read: 2, seconds: 400 }],
    });
    expect(c.consistency_28d).toBe(50);
    expect(c.days).toHaveLength(1);
    expect(c.days[0].ayahs_read).toBe(2);
    expect(c.weekly_consistent).toBe(false);
  });

  it('tolerates a malformed days payload', () => {
    expect(parseHabitConsistency({ days: 'no' }).days).toEqual([]);
  });
});
