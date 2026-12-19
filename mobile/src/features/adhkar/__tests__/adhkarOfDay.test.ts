import type { PrayerDay } from '../../prayer/schedule';
import {
  ADHKAR_OF_DAY_DAYS, ADHKAR_OF_DAY_KINDS, DUA_LINES, adhkarOfDaySample, adhkarRoute, duaLine, isAdhkarOfDayData, pickForDay, planAdhkarOfDay,
  setDone, useAdhkarOfDay, windowFor,
} from '../adhkarOfDay';
import { chapterById } from '../logic';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-notifications', () => ({}));

const day = (date: string) => ({
  date,
  times: {
    Fajr: new Date(`${date}T05:00:00Z`),
    Dhuhr: new Date(`${date}T12:00:00Z`),
    Asr: new Date(`${date}T15:00:00Z`),
    Maghrib: new Date(`${date}T17:30:00Z`),
    Isha: new Date(`${date}T19:00:00Z`),
  },
}) as unknown as PrayerDay;
const dates = Array.from({ length: 10 }, (_, i) => `2026-12-${String(10 + i).padStart(2, '0')}`);
const week = dates.slice(0, 7).map(day);
const min = 60_000;

describe('adhkar of the day', () => {
  it('picks the same thing for the same date and seed, and varies across days and installs', () => {
    expect(pickForDay('2026-12-10', 42)).toEqual(pickForDay('2026-12-10', 42));
    const kinds = new Set(Array.from({ length: 60 }, (_, i) => pickForDay(`2027-01-${i}`, 7).kind));
    expect([...kinds].sort()).toEqual([...ADHKAR_OF_DAY_KINDS].sort());
    const seeds = new Set(Array.from({ length: 20 }, (_, s) => JSON.stringify(pickForDay('2026-12-10', s))));
    expect(seeds.size).toBeGreaterThan(5);
  });

  it('keeps each kind inside its window', () => {
    const d = day('2026-12-10');
    const t = d.times;
    expect(windowFor('morning', null, d)).toEqual([t.Fajr.getTime() + 15 * min, t.Dhuhr.getTime() - 30 * min]);
    expect(windowFor('evening', null, d)).toEqual([t.Asr.getTime() + 15 * min, t.Maghrib.getTime()]);
    expect(windowFor('sleep', null, d)).toEqual([t.Isha.getTime() + 30 * min, t.Isha.getTime() + 90 * min]);
    expect(windowFor('afterSalah', 'Asr', d)).toEqual([t.Asr.getTime() + 5 * min, t.Asr.getTime() + 20 * min]);
  });

  it('plans one a day for a week, each inside the window its day picked, opening that set', () => {
    for (const seed of [1, 2, 3, 99]) {
      const plan = planAdhkarOfDay({ now: new Date('2026-12-10T00:00:00Z'), prayerDays: week, seed, language: 'en' });
      expect(plan).toHaveLength(ADHKAR_OF_DAY_DAYS);
      plan.forEach((p, i) => {
        const pick = pickForDay(week[i].date, seed);
        const [from, to] = windowFor(pick.kind, pick.prayer, week[i]);
        expect(p.fireAt.getTime()).toBeGreaterThanOrEqual(from);
        expect(p.fireAt.getTime()).toBeLessThanOrEqual(to);
        expect(p.fireAt.getSeconds()).toBe(0);
        expect(p.data).toEqual({ jariyaAdhkar: true, route: adhkarRoute(pick.kind, pick.prayer) });
        expect(p.body.length).toBeGreaterThan(0);
      });
    }
  });

  it('never plans more than a week, even when given more days', () => {
    const plan = planAdhkarOfDay({ now: new Date('2026-12-10T00:00:00Z'), prayerDays: dates.map(day), seed: 5, language: 'en' });
    expect(plan.length).toBe(ADHKAR_OF_DAY_DAYS);
  });

  it('skips a day whose moment has already passed', () => {
    const plan = planAdhkarOfDay({ now: new Date('2026-12-10T23:59:00Z'), prayerDays: week, seed: 3, language: 'en' });
    expect(plan).toHaveLength(6);
    expect(plan[0].fireAt.toISOString().startsWith('2026-12-11')).toBe(true);
  });

  it('plans nothing without prayer times', () => {
    expect(planAdhkarOfDay({ now: new Date('2026-12-10T00:00:00Z'), prayerDays: [], seed: 3, language: 'en' })).toEqual([]);
  });

  it('skips a day whose set is already done', () => {
    const plan = planAdhkarOfDay({
      now: new Date('2026-12-10T00:00:00Z'), prayerDays: week, seed: 3, language: 'en', isDone: (date) => date === '2026-12-10',
    });
    expect(plan).toHaveLength(6);
  });

  it('routes to the right chapter and slot, and only trusts its own routes', () => {
    expect(adhkarRoute('morning', null)).toBe('/adhkar/27?slot=morning');
    expect(adhkarRoute('evening', null)).toBe('/adhkar/27?slot=evening');
    expect(adhkarRoute('sleep', null)).toBe('/adhkar/28');
    expect(adhkarRoute('afterSalah', 'Maghrib')).toBe('/adhkar/25?slot=maghrib');
    expect(isAdhkarOfDayData({ jariyaAdhkar: true, route: '/adhkar/25?slot=fajr' })).toBe(true);
    expect(isAdhkarOfDayData({ jariyaAdhkar: true, route: '/settings' })).toBe(false);
    expect(isAdhkarOfDayData({ route: '/adhkar/28' })).toBe(false);
    expect(isAdhkarOfDayData(null)).toBe(false);
  });

  it('quotes every curated dua as a clean short line, in English and Arabic', () => {
    for (const [kind, ids] of Object.entries(DUA_LINES)) {
      for (const id of ids) {
        for (const lang of ['en', 'ar'] as const) {
          const line = duaLine(id, lang);
          expect({ kind, id, lang, line }).toEqual(expect.objectContaining({ line: expect.any(String) }));
          expect(line!.length).toBeGreaterThan(8);
          expect(line!.length).toBeLessThanOrEqual(121);
          expect(line).not.toMatch(/[()[\]‘’“”]/);
        }
      }
    }
  });

  it('sends the dua in Arabic for an Arabic interface, else in English', () => {
    const en = adhkarOfDaySample('sleep', null, 'en', 0);
    const ar = adhkarOfDaySample('sleep', null, 'ar', 0);
    const ha = adhkarOfDaySample('sleep', null, 'ha', 0);
    expect(en.body).toMatch(/[A-Za-z]/);
    expect(ar.body).toMatch(/[\u0600-\u06FF]/);
    expect(ha.body).toBe(en.body);
    expect(adhkarOfDaySample('afterSalah', 'Fajr', 'en', 0).title).toBe('Adhkar after Fajr');
  });

  it('knows when a set is done today', () => {
    const ch = chapterById(28)!;
    const taps = Object.fromEntries(ch.items.map((i) => [i.id, 999]));
    expect(setDone({ '2026-12-10:28': taps }, '2026-12-10', 'sleep', null)).toBe(true);
    expect(setDone({ '2026-12-10:28': {} }, '2026-12-10', 'sleep', null)).toBe(false);
    expect(setDone({}, '2026-12-10', 'morning', null)).toBe(false);
  });

  it('is off by default with a stable random seed', () => {
    const s = useAdhkarOfDay.getState();
    expect(s.enabled).toBe(false);
    expect(s.asked).toBe(false);
    expect(Number.isInteger(s.seed)).toBe(true);
  });
});
