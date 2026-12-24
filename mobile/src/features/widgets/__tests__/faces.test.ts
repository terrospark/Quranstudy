import type { DailyPortionState } from '../../../api/types';
import { useInterfaceLanguage } from '../../../i18n/store';
import { progressKey } from '../../../state/adhkar';
import { CH_MORNING_EVENING, CH_SLEEP, adhkarDay, stepsFor, visibleItems, chapterById } from '../../adhkar/logic';
import type { PrayerDay } from '../../prayer/schedule';
import type { PortionHeroView } from '../../today/usePortionHero';
import { adhkarFaces, neutralPortion, portionFaces, prayerFaces, type Face } from '../faces';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const HOUR = 3_600_000;
const day = (d: number): PrayerDay => {
  const at = (h: number) => new Date(Date.UTC(2026, 11, d, h));
  return {
    date: `2026-12-${d}`,
    times: { Fajr: at(6), Dhuhr: at(12), Asr: at(15), Maghrib: at(17), Isha: at(19) },
  } as PrayerDay;
};
const days = [day(24), day(25), day(26)];
const city = { name: 'London', timeZone: 'Europe/London' };
const now = new Date(Date.UTC(2026, 11, 24, 13));
/** What native code draws: the last face whose moment has passed. */
const shown = (faces: Face[], when: Date) => faces.filter((f) => f.at <= when.getTime()).at(-1)!;
const later = (hours: number) => new Date(now.getTime() + hours * HOUR);

test('faces are in order and the first one holds from the start', () => {
  for (const faces of [prayerFaces(days, city, now), adhkarFaces(days, city.timeZone, {}, now)]) {
    expect(faces[0].at).toBeLessThanOrEqual(now.getTime());
    expect(faces.map((f) => f.at)).toEqual([...faces.map((f) => f.at)].sort((a, b) => a - b));
  }
});

describe('prayer', () => {
  test('shows the coming prayer with its weekday, and moves on by itself', () => {
    const faces = prayerFaces(days, city, now);
    expect(shown(faces, now)).toMatchObject({ label: 'London', title: 'Asr' });
    expect(shown(faces, now).detail).toMatch(/^Thu /);
    expect(shown(faces, later(3)).title).toBe('Maghrib');
    expect(shown(faces, later(12))).toMatchObject({ title: 'Fajr' });
    expect(shown(faces, later(12)).detail).toMatch(/^Fri /);
    expect(shown(faces, now).rows!.filter((r) => r.on)).toHaveLength(1);
  });

  test('after the last known day it claims no time', () => {
    const last = shown(prayerFaces(days, city, now), later(24 * 30));
    expect(last.title).toBe('Open Jariya');
    expect(last.rows).toBeUndefined();
    expect(last.detail).not.toMatch(/\d/);
  });

  test('without a known place it asks for a city, and shows no times', () => {
    const faces = prayerFaces(null, city, now);
    expect(faces).toHaveLength(1);
    expect(JSON.stringify(faces)).not.toMatch(/London|\d:\d/);
  });

  test('a day the sun gives no times for is left out', () => {
    const broken = { ...day(25), times: { ...day(25).times, Fajr: new Date(NaN) } } as PrayerDay;
    expect(prayerFaces([day(24), broken], city, now).every((f) => Number.isFinite(f.at))).toBe(true);
  });
});

describe('adhkar', () => {
  const items = visibleItems(chapterById(CH_MORNING_EVENING)!, 'evening');
  const taps = Object.fromEntries(items.map((i) => [i.id, stepsFor(i, 'evening').reduce((a, b) => a + b, 0)]));

  test('follows the parts of the day', () => {
    const faces = adhkarFaces(days, city.timeZone, {}, now);
    expect(shown(faces, now).url).toBe('jariya://adhkar');
    expect(shown(faces, later(3)).title).toBe('Evening adhkar');
    expect(shown(faces, later(7)).title).toBe('Before sleep');
    expect(shown(faces, later(18)).title).toBe('Morning adhkar');
  });

  test('what was said today does not count for tomorrow', () => {
    const faces = adhkarFaces(days, city.timeZone, { [progressKey(adhkarDay(later(3), days[0].times), CH_MORNING_EVENING, 'evening')]: taps }, now);
    expect(shown(faces, later(3))).toMatchObject({ detail: 'Done', beads: { done: items.length } });
    expect(shown(faces, later(27)).beads).toEqual({ total: items.length, done: 0 });
  });

  test('counts under the same day as the app, at every moment of a part', () => {
    // Hours after Asr the phone's own date can turn while the city's has not: run with TZ set to see it.
    for (const hours of [2, 3, 5]) {
      const said = { [progressKey(adhkarDay(later(hours), days[0].times), CH_MORNING_EVENING, 'evening')]: taps };
      expect(shown(adhkarFaces(days, city.timeZone, said, later(hours)), later(hours)).beads!.done).toBe(items.length);
    }
  });

  test('an Isha after midnight still counts for the day before', () => {
    const late = [day(24), day(25)];
    late[0].times.Isha = new Date(Date.UTC(2026, 11, 25, 0, 30));
    const at = new Date(Date.UTC(2026, 11, 25, 1));
    const sleep = visibleItems(chapterById(CH_SLEEP)!, null);
    const said = { [progressKey(adhkarDay(at, late[1].times), CH_SLEEP, null)]: { [sleep[0].id]: 999 } };
    expect(shown(adhkarFaces(late, city.timeZone, said, now), at).beads!.done).toBe(1);
  });

  test('ends in the book, with no count', () => {
    expect(shown(adhkarFaces(days, city.timeZone, {}, now), later(24 * 30)).beads).toBeUndefined();
    expect(adhkarFaces(null, city.timeZone, {}, now)).toHaveLength(1);
  });

  test('holds only part names and the book, never a dhikr or a chapter title', () => {
    const titles = new Set(adhkarFaces(days, city.timeZone, {}, now).map((f) => f.title));
    expect([...titles].sort()).toEqual(['Before sleep', 'Evening adhkar', 'Fortress of the Muslim', 'Morning adhkar']);
  });
});

describe('portion', () => {
  const state = { settings: { timezone: 'Europe/London' }, today: { date: '2026-12-24' } } as DailyPortionState;
  const open = { kind: 'open', amount: '5 ayat', done: 2, goal: 5, progressLabel: '2 of 5' } as PortionHeroView;

  test('holds until midnight of its own day, then claims nothing', () => {
    const faces = portionFaces(state, open, now)!;
    expect(shown(faces, later(10))).toMatchObject({ title: '5 ayat', detail: 'Thu · 2 of 5', bar: 0.4 });
    expect(shown(faces, later(11))).toEqual(neutralPortion(later(11).getTime()));
  });

  test('yesterday’s portion is not shown as today’s', () => {
    expect(portionFaces(state, open, later(24))).toEqual([neutralPortion()]);
  });

  test('is left alone while unknown, and neutral when no portion is set', () => {
    expect(portionFaces(undefined, { kind: 'hidden' } as PortionHeroView, now)).toBeNull();
    expect(portionFaces({ ...state, settings: null } as DailyPortionState, { kind: 'unset' } as PortionHeroView, now)).toEqual([neutralPortion()]);
  });
});

test.each(['ar', 'ha'] as const)('every face has its words in %s', (language) => {
  useInterfaceLanguage.setState({ account: language, byLearner: {} });
  for (const f of [...prayerFaces(days, city, now), ...adhkarFaces(days, city.timeZone, {}, now), neutralPortion()]) {
    expect(f.title).toBeTruthy();
    expect(f.title).not.toBe('Open Jariya');
  }
  useInterfaceLanguage.setState({ account: null, byLearner: {} });
});
