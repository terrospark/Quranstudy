import { describe, expect, it } from 'vitest';
import {
  chapterStrength,
  juzSizes,
  memorizingSince,
  milestones,
  type ProfileAyah,
} from '../../src/progress/hifzProfile.js';

/** Ayat per surah (Hafs), index 0 = surah 1. Sums to 6236. */
const VERSE_COUNTS = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112,
  78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37,
  35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52,
  44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8,
  8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
];

const TODAY = '2026-12-05';

function ayah(chapter: number, verse: number, over: Partial<ProfileAyah> = {}): ProfileAyah {
  return {
    verse_key: `${chapter}:${verse}`,
    chapter,
    status: 'memorized',
    box: 4,
    next_review_on: '2026-12-10',
    memorized_at: '2026-01-01T10:00:00Z',
    updated_at: '2026-01-01T10:00:00Z',
    ...over,
  };
}

/** Every ayah of a surah, memorized on the given day. */
function surah(chapter: number, day: string): ProfileAyah[] {
  return Array.from({ length: VERSE_COUNTS[chapter - 1]! }, (_, i) =>
    ayah(chapter, i + 1, { memorized_at: `${day}T10:00:00Z` }),
  );
}

describe('chapterStrength', () => {
  it('is firm when every memorized ayah is box 4+ and not due', () => {
    expect(chapterStrength([ayah(1, 1), ayah(1, 2, { box: 5 })], TODAY)).toEqual({ 1: 'firm' });
  });

  it('is steady when one ayah is below box 4', () => {
    expect(chapterStrength([ayah(1, 1), ayah(1, 2, { box: 2 })], TODAY)).toEqual({ 1: 'steady' });
  });

  it('is revise when one ayah is overdue, even if every box is high', () => {
    expect(
      chapterStrength(
        [ayah(1, 1, { box: 6 }), ayah(1, 2, { next_review_on: '2026-12-04' })],
        TODAY,
      ),
    ).toEqual({
      1: 'revise',
    });
  });

  it('leaves out chapters with only learning ayat', () => {
    expect(chapterStrength([ayah(2, 1, { status: 'learning' }), ayah(1, 1)], TODAY)).toEqual({
      1: 'firm',
    });
  });
});

describe('juzSizes', () => {
  it('matches the real juz boundaries', () => {
    const sizes = juzSizes(VERSE_COUNTS);
    expect(sizes).toHaveLength(30);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(6236);
    expect(sizes[0]).toBe(148);
    expect(sizes[29]).toBe(564);
  });
});

describe('milestones', () => {
  // Al-Ikhlas first, then Al-Fatihah, then 9 ayat of Al-Mulk.
  const fixture = [
    ...surah(112, '2026-02-01'),
    ...surah(1, '2026-03-01'),
    ...Array.from({ length: 9 }, (_, i) =>
      ayah(67, i + 1, { memorized_at: '2026-04-01T10:00:00Z' }),
    ),
  ];

  it('lists the fixed milestones in order, then hafiz', () => {
    expect(milestones(fixture, VERSE_COUNTS).map((m) => m.key)).toEqual([
      'first_surah',
      'al_fatihah',
      'ayat_100',
      'al_mulk',
      'juz_amma',
      'ayat_1000',
      'juz_tabarak',
      'hafiz',
    ]);
  });

  it('dates first_surah by the earliest completed chapter', () => {
    const m = milestones(fixture, VERSE_COUNTS);
    expect(m.find((x) => x.key === 'first_surah')!.earned_at).toBe('2026-02-01');
    expect(m.find((x) => x.key === 'al_fatihah')!.earned_at).toBe('2026-03-01');
  });

  it('gives have and need for unearned milestones', () => {
    const mulk = milestones(fixture, VERSE_COUNTS).find((x) => x.key === 'al_mulk')!;
    expect(mulk).toEqual({ key: 'al_mulk', earned_at: null, have: 9, need: 30 });
  });

  it('dates ayat_100 by the 100th memorized ayah in time order', () => {
    const rows = Array.from({ length: 120 }, (_, i) =>
      ayah(2, i + 1, {
        memorized_at: `2026-05-${String(1 + Math.floor(i / 10)).padStart(2, '0')}T10:00:00Z`,
      }),
    );
    expect(milestones(rows, VERSE_COUNTS).find((x) => x.key === 'ayat_100')!.earned_at).toBe(
      '2026-05-10',
    );
  });

  it('takes a milestone back when an ayah goes back to learning', () => {
    const rows = surah(67, '2026-04-01');
    expect(milestones(rows, VERSE_COUNTS).find((x) => x.key === 'al_mulk')!.earned_at).toBe(
      '2026-04-01',
    );
    rows[3] = { ...rows[3]!, status: 'learning' };
    expect(milestones(rows, VERSE_COUNTS).find((x) => x.key === 'al_mulk')!.earned_at).toBeNull();
  });

  it('adds a juz milestone for each other complete juz, before hafiz', () => {
    const rows = surah(1, '2026-01-01').concat(
      Array.from({ length: 141 }, (_, i) =>
        ayah(2, i + 1, { memorized_at: '2026-06-01T10:00:00Z' }),
      ),
    );
    const m = milestones(rows, VERSE_COUNTS);
    expect(m.map((x) => x.key).slice(-2)).toEqual(['juz_1', 'hafiz']);
    expect(m.find((x) => x.key === 'juz_1')!.earned_at).toBe('2026-06-01');
  });

  it('earns hafiz when every ayah is memorized', () => {
    const all = VERSE_COUNTS.flatMap((_, c) => surah(c + 1, '2026-07-01'));
    const hafiz = milestones(all, VERSE_COUNTS).find((x) => x.key === 'hafiz')!;
    expect(hafiz).toEqual({ key: 'hafiz', earned_at: '2026-07-01', have: 6236, need: 6236 });
  });
});

describe('memorizingSince', () => {
  it('is the earliest memorized date', () => {
    expect(
      memorizingSince([
        ayah(1, 1, { memorized_at: '2026-03-02T10:00:00Z' }),
        ayah(1, 2, { memorized_at: '2026-02-09T23:00:00Z' }),
      ]),
    ).toBe('2026-02-09');
  });

  it('falls back to the earliest learning row', () => {
    expect(
      memorizingSince([
        ayah(1, 1, { status: 'learning', memorized_at: null, updated_at: '2026-04-04T10:00:00Z' }),
        ayah(1, 2, { status: 'learning', memorized_at: null, updated_at: '2026-04-02T10:00:00Z' }),
      ]),
    ).toBe('2026-04-02');
  });

  it('is null with no rows', () => {
    expect(memorizingSince([])).toBeNull();
  });
});
