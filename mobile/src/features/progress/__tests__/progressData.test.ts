import { describe, expect, it } from '@jest/globals';
import { formatGregorian, formatHijri, hijriMonthLabel, tabularHijri, toHijri } from '../hijri';
import { JUZ_SIZES, VERSE_COUNTS, juzProgress, khatmahSummary } from '../quranIndex';

const read = (chapter: number, n: number) => ({ chapter, read: n, lastVerse: n, lastDate: '2026-11-20' });

describe('quranIndex', () => {
  it('has 114 surahs and 6236 ayat in 30 juz', () => {
    expect(VERSE_COUNTS).toHaveLength(114);
    expect(VERSE_COUNTS.reduce((a, b) => a + b, 0)).toBe(6236);
    expect(JUZ_SIZES).toHaveLength(30);
    expect(JUZ_SIZES.reduce((a, b) => a + b, 0)).toBe(6236);
    expect(JUZ_SIZES[0]).toBe(148); // 1:1 to 2:141
  });

  it('fills juz 30 when every surah from An-Naba to An-Nas is read', () => {
    const chapters = VERSE_COUNTS.slice(77).map((n, i) => read(78 + i, n));
    const juz = juzProgress(chapters);
    expect(juz[29]).toBeCloseTo(1);
    expect(juz[28]).toBe(0);
    expect(khatmahSummary(juz)).toEqual({ complete: 1, read: 1, remaining: 29 });
  });

  it('spreads a partly read surah across the juz it spans', () => {
    // Al-Baqarah spans juz 1-3; half of it read.
    const juz = juzProgress([read(2, 143)]);
    expect(juz[0]).toBeGreaterThan(0);
    expect(juz[1]).toBeGreaterThan(0);
    expect(juz[2]).toBeGreaterThan(0);
    expect(juz.slice(3).every((v) => v === 0)).toBe(true);
    expect(khatmahSummary(juz).complete).toBe(0);
  });

  it('ignores unknown surahs and clamps over-reads', () => {
    expect(juzProgress([read(0, 5), read(200, 5), read(1, 99)])[0]).toBeCloseTo(7 / 148);
  });
});

describe('hijri', () => {
  it('converts known dates with the tabular calendar to within a day', () => {
    // 1 Ramadan 1447 ≈ 18 February 2026.
    const h = tabularHijri(new Date(Date.UTC(2026, 1, 18)));
    expect(h.year).toBe(1447);
    expect([8, 9]).toContain(h.month);
    const civil = toHijri(new Date(Date.UTC(2026, 1, 18)));
    expect(civil.year).toBe(1447);
  });

  it('formats the Gregorian date in words', () => {
    expect(formatGregorian(new Date(2025, 2, 4, 12))).toBe('4 March 2025');
  });

  it("uses the phone's own day just after midnight and late in the evening", () => {
    const early = new Date(2026, 1, 18, 0, 5);
    const late = new Date(2026, 1, 18, 23, 55);
    expect(formatGregorian(early)).toBe('18 February 2026');
    expect(formatGregorian(late)).toBe('18 February 2026');
    const noon = new Date(2026, 1, 18, 12);
    for (const label of [formatHijri, hijriMonthLabel]) {
      expect(label(early)).toBe(label(noon));
      expect(label(late)).toBe(label(noon));
    }
    expect(formatHijri(new Date(2026, 1, 19, 0, 5))).not.toBe(formatHijri(noon));
  });
});
