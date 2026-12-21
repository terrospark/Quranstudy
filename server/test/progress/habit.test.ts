import { describe, expect, it } from 'vitest';
import {
  adaptReadingGoal,
  calculateHabitMetrics,
  inactivityRecovery,
  increaseAmount,
  isQualifying,
  type HabitDay,
} from '../../src/progress/habit.js';

const day = (
  date: string,
  ayahsRead: number,
  targetMet = false,
  extra: Partial<HabitDay> = {},
): HabitDay => ({
  date,
  ayahsRead,
  seconds: ayahsRead * 30,
  sessions: ayahsRead > 0 ? 1 : 0,
  targetMet,
  ...extra,
});

describe('isQualifying', () => {
  it('counts ayah progress, never foreground time alone', () => {
    expect(isQualifying(day('2026-11-19', 1))).toBe(true);
    expect(isQualifying({ ...day('2026-11-19', 0), seconds: 3600 })).toBe(false);
  });
});

describe('calculateHabitMetrics', () => {
  const today = '2026-11-19'; // Thursday

  it('computes rolling 28-day consistency C = D/28*100 and completion G = T/28*100', () => {
    const days: HabitDay[] = [];
    for (let i = 27; i >= 0; i--) {
      const d = new Date(Date.UTC(2026, 10, 19 - i)).toISOString().slice(0, 10);
      days.push(day(d, i < 14 ? 3 : 0, i < 7)); // 14 qualifying, 7 on target
    }
    const m = calculateHabitMetrics(days, today);
    expect(m.qualifying_days_28).toBe(14);
    expect(m.consistency_pct).toBe(50); // 14/28
    expect(m.goal_completion_pct).toBe(25); // 7/28
  });

  it('ignores days outside the window and after today', () => {
    const days = [
      day('2026-10-21', 5, true), // before 28-day window (window starts 2026-10-23)
      day('2026-10-23', 5, true),
      day('2026-11-20', 5, true), // future
    ];
    const m = calculateHabitMetrics(days, today);
    expect(m.qualifying_days_28).toBe(1);
  });

  it('reports 7-day counts, active seconds, inactivity and the 3-of-7 qualifier', () => {
    const days: HabitDay[] = [
      day('2026-11-13', 3, true),
      day('2026-11-15', 5, true),
      day('2026-11-17', 2, true),
    ];
    const m = calculateHabitMetrics(days, today);
    expect(m.qualifying_days_7).toBe(3);
    expect(m.target_days_7).toBe(3);
    expect(m.weekly_consistent).toBe(true);
    expect(m.active_seconds_7).toBe(300); // 3*30 + 5*30 + 2*30
    expect(m.inactivity_days).toBe(2); // 17 -> 19
    expect(m.last_qualifying_date).toBe('2026-11-17');
  });

  it('weekly_consistent is false with fewer than 3 target days', () => {
    const m = calculateHabitMetrics(
      [day('2026-11-17', 3, true), day('2026-11-18', 3, true)],
      today,
    );
    expect(m.weekly_consistent).toBe(false);
  });

  it('aggregates multiple sessions in one day without deleting anything on a missed day', () => {
    const days = [day('2026-11-18', 3, true, { sessions: 3 }), day('2026-11-17', 2)];
    const m = calculateHabitMetrics(days, today);
    expect(m.qualifying_days_28).toBe(2);
    // A gap (missed day) leaves every earlier day's data intact.
    expect(m.last_qualifying_date).toBe('2026-11-18');
  });

  it('is timezone-stable: dates are compared as local calendar days', () => {
    const days = [day('2026-11-17', 3, true)];
    expect(calculateHabitMetrics(days, '2026-11-19').inactivity_days).toBe(2);
    expect(calculateHabitMetrics(days, '2026-11-18').inactivity_days).toBe(1);
  });
});

describe('increaseAmount', () => {
  it('raises by ~5%, at least +1, never more than 10% or the learner maximum', () => {
    expect(increaseAmount(10, null)).toBe(11); // max(11, round(10.5)=11) = 11
    expect(increaseAmount(3, null)).toBe(3); // +1 = 4 but 10% cap = 3 -> maintained
    expect(increaseAmount(20, 21)).toBe(21); // learner max clamps
    expect(increaseAmount(100, null)).toBe(105); // 5% exactly, under 10% cap
  });
});

describe('adaptReadingGoal', () => {
  const base = {
    currentAmount: 10,
    fixedGoal: false,
    maxDailyTarget: null,
    unit: 'ayahs' as const,
    inactivityDays: 0,
    restDaysLast7: 0,
  };

  it('leaves a juz goal alone however the week went', () => {
    for (const achievementsLast7 of [0, 3, 7]) {
      const r = adaptReadingGoal({
        ...base,
        unit: 'juz',
        currentAmount: 2,
        achievementsLast7,
        inactivityDays: 20,
      });
      expect(r).toEqual({
        adjustment: 'none',
        recommendedAmount: 2,
        reason: 'juz_goal',
        autoApply: false,
      });
    }
  });

  it('suggests a 5% increase when the target was met 6-7 days', () => {
    const r = adaptReadingGoal({ ...base, achievementsLast7: 6 });
    expect(r.adjustment).toBe('increase_5');
    expect(r.recommendedAmount).toBe(11);
    expect(r.autoApply).toBe(false); // proposals are never auto-applied
  });

  it('maintains at 4-5 days', () => {
    expect(adaptReadingGoal({ ...base, achievementsLast7: 4 }).adjustment).toBe('maintain');
    expect(adaptReadingGoal({ ...base, achievementsLast7: 5 }).recommendedAmount).toBe(10);
  });

  it('suggests a 10% reduction at 2-3 days', () => {
    const r = adaptReadingGoal({ ...base, achievementsLast7: 2 });
    expect(r.adjustment).toBe('reduce_10');
    expect(r.recommendedAmount).toBe(9);
  });

  it('offers a smaller restart at 0-1 days', () => {
    const r = adaptReadingGoal({ ...base, achievementsLast7: 0 });
    expect(r.adjustment).toBe('restart');
    expect(r.recommendedAmount).toBeLessThan(10);
  });

  it('never increases a fixed goal', () => {
    const r = adaptReadingGoal({ ...base, achievementsLast7: 7, fixedGoal: true });
    expect(r.adjustment).toBe('none');
    expect(r.recommendedAmount).toBe(10);
    expect(r.reason).toBe('fixed_goal');
  });

  it('respects the learner maximum daily target', () => {
    const r = adaptReadingGoal({ ...base, achievementsLast7: 7, maxDailyTarget: 10 });
    expect(r.adjustment).toBe('maintain'); // raise would exceed the ceiling
    expect(r.recommendedAmount).toBe(10);
  });

  it('does not reduce a goal merely for deliberately chosen rest days', () => {
    const r = adaptReadingGoal({ ...base, achievementsLast7: 1, restDaysLast7: 3 });
    expect(r.adjustment).not.toBe('reduce_10');
    expect(r.adjustment).not.toBe('restart'); // 1 + 3 = 4 -> maintain
  });

  it('never lets rest days inflate into an increase (spec 4.4)', () => {
    // Rest days may only block a reduction, never count as achievements for a raise.
    expect(adaptReadingGoal({ ...base, achievementsLast7: 5, restDaysLast7: 1 }).adjustment).toBe(
      'maintain',
    );
    expect(
      adaptReadingGoal({ ...base, achievementsLast7: 0, restDaysLast7: 7 }).adjustment,
    ).not.toBe('increase_5');
  });

  it('prioritises long inactivity with a manageable restart', () => {
    const r = adaptReadingGoal({ ...base, achievementsLast7: 7, inactivityDays: 10 });
    expect(r.adjustment).toBe('restart');
    expect(r.reason).toBe('inactivity_reassess');
  });

  it('never recommends an amount below 1', () => {
    expect(
      adaptReadingGoal({ ...base, currentAmount: 1, achievementsLast7: 0 }).recommendedAmount,
    ).toBe(1);
  });
});

describe('inactivityRecovery', () => {
  it('follows the four recovery bands and never deletes progress', () => {
    expect(inactivityRecovery(0).mode).toBe('none');
    expect(inactivityRecovery(1).reason).toBe('missed_one_day');
    expect(inactivityRecovery(2).mode).toBe('smaller_goal');
    expect(inactivityRecovery(5).mode).toBe('manageable_restart');
    expect(inactivityRecovery(9).mode).toBe('reassess');
    expect(inactivityRecovery(null).mode).toBe('none');
  });

  it('offers a manageable (3-ayah) goal after a break, not a lost-streak demand', () => {
    expect(inactivityRecovery(3).recommendedAmount).toBe(3);
    expect(inactivityRecovery(8).recommendedAmount).toBeNull(); // full reassessment
  });
});
