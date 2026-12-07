import type { Verse } from '../../../api/types';
import type { PrayerDay } from '../../prayer/schedule';
import { copy } from '../../../copy';
import { AYAH_OF_DAY_DEFAULTS, AYAH_OF_DAY_MAX_CHARS, chapterFromPath, isAyahOfDayData, planAyahOfDay, useAyahOfDay } from '../ayahOfDay';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-notifications', () => ({}));

const verse = (n: number, meaning: string) =>
  ({ verseKey: `2:${n}`, verseNumber: n, translations: [{ resourceId: 20, text: meaning }] }) as unknown as Verse;
const day = (date: string) =>
  ({ date, times: { Fajr: new Date(`${date}T05:00:00Z`), Isha: new Date(`${date}T19:00:00Z`) } }) as unknown as PrayerDay;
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

  it('fires after the chosen prayer, by the chosen minutes, only on the chosen days', () => {
    // 7 December 2026 is a Monday; Tuesday is switched off.
    const options = { ...AYAH_OF_DAY_DEFAULTS, prayer: 'Isha' as const, after: 30, days: [true, true, false, true, true, true, true] };
    const plan = planAyahOfDay({ now: new Date('2026-12-07T00:00:00Z'), prayerDays: days, verses, surahName: 'Al-Baqarah', meaningOf, options });
    expect(plan.map((p) => p.fireAt.toISOString())).toEqual(['2026-12-07T19:30:00.000Z', '2026-12-09T19:30:00.000Z']);
    expect(planAyahOfDay({ now: new Date('2026-12-07T00:00:00Z'), prayerDays: days, verses, surahName: 'x', meaningOf, options: { ...options, days: Array(7).fill(false) } })).toEqual([]);
  });

  it('can hide the ayah on the lock screen, or leave out the reference', () => {
    const base = { now: new Date('2026-12-07T00:00:00Z'), prayerDays: days.slice(0, 1), verses: [verse(3, 'three')], surahName: 'Al-Baqarah', meaningOf };
    const [hidden] = planAyahOfDay({ ...base, options: { ...AYAH_OF_DAY_DEFAULTS, hideOnLock: true } });
    expect(hidden.body).toBe(copy.ayahOfDayReady);
    expect(hidden.data.route).toBe('/reader/2?verse=3');
    const [bare] = planAyahOfDay({ ...base, options: { ...AYAH_OF_DAY_DEFAULTS, showRef: false } });
    expect(bare.body).toBe('three');
  });

  it('toggles one day at a time and keeps the other choices', () => {
    useAyahOfDay.setState({ ...AYAH_OF_DAY_DEFAULTS });
    useAyahOfDay.getState().toggleDay(5);
    useAyahOfDay.getState().setOptions({ after: 60 });
    const { days: chosen, after, prayer } = useAyahOfDay.getState();
    expect(chosen).toEqual([true, true, true, true, true, false, true]);
    expect([after, prayer]).toEqual([60, 'Fajr']);
    useAyahOfDay.setState({ ...AYAH_OF_DAY_DEFAULTS });
  });

  it('plans nothing when no ayah is short enough', () => {
    expect(planAyahOfDay({ now: new Date('2026-12-07T00:00:00Z'), prayerDays: days, verses: [verses[1]], surahName: 'x', meaningOf })).toEqual([]);
  });
});
