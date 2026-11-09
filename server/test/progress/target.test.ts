import { describe, expect, it } from 'vitest';
import {
  juzOf,
  scopeTotal,
  targetProgress,
  type ProgressRow,
  type Target,
} from '../../src/progress/target.js';

const now = new Date('2026-11-09T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);
const row = (key: string, status: string, at: Date | null): ProgressRow => ({
  verse_key: key,
  chapter: Number(key.split(':')[0]),
  status,
  memorized_at: at,
});
const juz30: Target = {
  scope: 'juz',
  juz: 30,
  from_chapter: null,
  to_chapter: null,
  weekly_pace: null,
};
const rows = [
  row('112:1', 'memorized', daysAgo(2)),
  row('112:2', 'memorized', daysAgo(1)),
  row('112:3', 'memorized', daysAgo(8)),
];

describe('targetProgress', () => {
  it('counts memorized rows and those updated this week', () => {
    const p = targetProgress(juz30, rows, 564, now);
    expect(p).toMatchObject({ total: 564, memorized: 3, this_week: 2, pace_status: null });
  });
  it('compares this week with the weekly pace', () => {
    const three = [...rows, row('112:4', 'memorized', daysAgo(0))];
    expect(targetProgress({ ...juz30, weekly_pace: 3 }, three, 564, now).pace_status).toBe(
      'on_pace',
    );
    expect(targetProgress({ ...juz30, weekly_pace: 3 }, rows, 564, now).pace_status).toBe('behind');
  });
  it('counts only chapters in a surah range', () => {
    const t: Target = {
      scope: 'surahs',
      juz: null,
      from_chapter: 67,
      to_chapter: 114,
      weekly_pace: null,
    };
    const mixed = [
      ...rows,
      row('66:1', 'memorized', daysAgo(1)),
      row('67:1', 'memorized', daysAgo(1)),
    ];
    expect(targetProgress(t, mixed, 100, now).memorized).toBe(4);
  });
  it('derives juz from the verse key, not a client-supplied value', () => {
    const p = targetProgress(
      { ...juz30, juz: 1 },
      [row('112:1', 'memorized', daysAgo(1))],
      148,
      now,
    );
    expect(p.memorized).toBe(0);
  });
  it('ignores rows with no memorized_at for this week', () => {
    expect(targetProgress(juz30, [row('112:1', 'memorized', null)], 564, now).this_week).toBe(0);
  });
  it('does not count learning ayahs', () => {
    const p = targetProgress(juz30, [row('112:1', 'learning', daysAgo(1))], 564, now);
    expect(p.memorized).toBe(0);
  });
});

describe('juzOf', () => {
  it('finds juz boundaries', () => {
    expect(juzOf('2:141')).toBe(1);
    expect(juzOf('2:142')).toBe(2);
    expect(juzOf('16:128')).toBe(14);
    expect(juzOf('17:1')).toBe(15);
    expect(juzOf('78:1')).toBe(30);
    expect(juzOf('114:6')).toBe(30);
  });
});

describe('scopeTotal', () => {
  const counts = [
    7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135,
    112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89,
    59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30,
    52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15,
    21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
  ];
  it('sizes juz and surah-range scopes', () => {
    expect(scopeTotal(juz30, counts)).toBe(564);
    expect(scopeTotal({ ...juz30, juz: 1 }, counts)).toBe(148);
    expect(
      scopeTotal(
        { scope: 'surahs', juz: null, from_chapter: 1, to_chapter: 2, weekly_pace: null },
        counts,
      ),
    ).toBe(293);
  });
  it('juz sizes add up to the whole Quran', () => {
    let sum = 0;
    for (let j = 1; j <= 30; j++) sum += scopeTotal({ ...juz30, juz: j }, counts);
    expect(sum).toBe(6236);
  });
});
