import { describe, expect, it } from 'vitest';
import { computeStreak, GRACE_COOLDOWN_DAYS } from '../../src/progress/streak.js';

/** Builds dates relative to a base day: d(0) = 2026-11-01. */
const d = (n: number) => {
  const t = new Date(Date.UTC(2026, 10, 1 + n));
  return t.toISOString().slice(0, 10);
};
const days = (...ns: number[]) => ns.map(d);
const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => d(from + i));

describe('computeStreak', () => {
  it('is zero with no history', () => {
    expect(computeStreak([], d(0))).toMatchObject({ current: 0, longest: 0, graceAvailable: true });
  });

  it('counts consecutive completed days', () => {
    expect(computeStreak(range(0, 4), d(4))).toMatchObject({ current: 5, longest: 5 });
  });

  it('keeps the streak alive while today is not finished yet', () => {
    expect(computeStreak(range(0, 4), d(5)).current).toBe(5);
  });

  it('forgives one missed day', () => {
    // done 0..3, missed 4, done 5
    const s = computeStreak([...range(0, 3), d(5)], d(5));
    expect(s.current).toBe(5);
    expect(s.graceUsedOn).toBe(d(4));
  });

  it('is still alive the morning after a forgiven day', () => {
    // done 0..3, missed 4 (yesterday), today 5 not done yet
    expect(computeStreak(range(0, 3), d(5)).current).toBe(4);
  });

  it('two missed days in a row reset the streak', () => {
    const s = computeStreak([...range(0, 3), d(6)], d(6));
    expect(s.current).toBe(1);
    expect(s.longest).toBe(4);
  });

  it('two missed days before today means the streak is over', () => {
    expect(computeStreak(range(0, 3), d(6)).current).toBe(0);
  });

  it(`only one grace per ${GRACE_COOLDOWN_DAYS} completed days`, () => {
    // done 0..3, miss 4 (grace), done 5..6, miss 7 -> too soon for another grace
    const s = computeStreak([...range(0, 3), ...range(5, 6), d(8)], d(8));
    expect(s.current).toBe(1);
    expect(s.longest).toBe(6);
  });

  it(`a second grace is allowed after ${GRACE_COOLDOWN_DAYS} completed days`, () => {
    // done 0..2, miss 3 (grace), done 4..10 (7 days), miss 11 (grace), done 12
    const done = [...range(0, 2), ...range(4, 10), d(12)];
    const s = computeStreak(done, d(12));
    expect(s.current).toBe(11);
    expect(s.graceUsedOn).toBe(d(11));
  });

  it('reports whether a grace is currently available', () => {
    expect(computeStreak(range(0, 3), d(3)).graceAvailable).toBe(true);
    expect(computeStreak([...range(0, 3), d(5)], d(5)).graceAvailable).toBe(false);
  });

  it('ignores duplicates and unsorted input', () => {
    expect(computeStreak(days(2, 0, 1, 1), d(2)).current).toBe(3);
  });

  it('ignores dates after today', () => {
    expect(computeStreak([...range(0, 2), d(9)], d(2)).current).toBe(3);
  });
});
