import type { Verse } from '../../../api/types';
import type { PrayerDay } from '../../prayer/schedule';
import { AYAH_OF_DAY_MAX_CHARS, chapterFromPath, isAyahOfDayData, planAyahOfDay } from '../ayahOfDay';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-notifications', () => ({}));

const verse = (n: number, meaning: string) =>
  ({ verseKey: `2:${n}`, verseNumber: n, translations: [{ resourceId: 20, text: meaning }] }) as unknown as Verse;
const day = (date: string) =>
  ({ date, times: { Fajr: new Date(`${date}T05:00:00Z`) } }) as unknown as PrayerDay;
const meaningOf = (v: Verse) => v.translations[0].text;
const days = ['2026-12-07', '2026-12-08', '2026-12-09'].map(day);
const verses = [verse(1, 'one'), verse(2, 'x'.repeat(AYAH_OF_DAY_MAX_CHARS + 1)), verse(3, 'three'), verse(4, ''), verse(5, 'five')];

describe('ayah of the day', () => {
  it('reads the surah from the last reader path, or falls back to the first', () => {
    expect(chapterFromPath('/reader/36?verse=5')).toBe(36);
    expect(chapterFromPath('/reader/tafsir?key=1:1')).toBe(1);
    expect(chapterFromPath('/reader/999')).toBe(1);
    expect(chapterFromPath(null)).toBe(1);
  });

  it('plans one short ayah a day, 15 minutes after Fajr, a different one each day', () => {
    const plan = planAyahOfDay({ now: new Date('2026-12-07T00:00:00Z'), prayerDays: days, verses, surahName: 'Al-Baqarah', meaningOf });
    expect(plan.map((p) => p.fireAt.toISOString())).toEqual([
      '2026-12-07T05:15:00.000Z', '2026-12-08T05:15:00.000Z', '2026-12-09T05:15:00.000Z',
    ]);
    expect(new Set(plan.map((p) => p.verseKey)).size).toBe(3);
    // Long and empty meanings are passed over.
    expect(plan.every((p) => ['2:1', '2:3', '2:5'].includes(p.verseKey))).toBe(true);
  });

  it('keeps the same ayah for a date when planned again, and skips a time already past', () => {
    const first = planAyahOfDay({ now: new Date('2026-12-07T00:00:00Z'), prayerDays: days, verses, surahName: 'Al-Baqarah', meaningOf });
    const later = planAyahOfDay({ now: new Date('2026-12-07T06:00:00Z'), prayerDays: days, verses, surahName: 'Al-Baqarah', meaningOf });
    expect(later.map((p) => p.verseKey)).toEqual(first.slice(1).map((p) => p.verseKey));
  });

  it('carries the fetched meaning, the reference and a route to that ayah', () => {
    const [p] = planAyahOfDay({ now: new Date('2026-12-07T00:00:00Z'), prayerDays: days.slice(0, 1), verses: [verse(3, 'three')], surahName: 'Al-Baqarah', meaningOf });
    expect(p.body).toContain('three');
    expect(p.body).toContain('Al-Baqarah');
    expect(p.data).toEqual({ jariyaAyahOfDay: true, route: '/reader/2?verse=3' });
    expect(isAyahOfDayData(p.data)).toBe(true);
    expect(isAyahOfDayData({ jariyaAyahOfDay: true, route: '/settings' })).toBe(false);
  });

  it('plans nothing when no ayah is short enough', () => {
    expect(planAyahOfDay({ now: new Date('2026-12-07T00:00:00Z'), prayerDays: days, verses: [verses[1]], surahName: 'x', meaningOf })).toEqual([]);
  });
});
