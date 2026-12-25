import { renderHook } from '@testing-library/react-native';
import { useDailyPortionHistory, useFamilyWeek } from '../../../api/family';
import { useHifzDue } from '../../../api/hifz';
import { useReadingStats } from '../../../api/reading';
import type { DailyPortionState } from '../../../api/types';
import { useIsGuest } from '../../../state/auth';
import { useThemeSettings } from '../../../theme/settings';
import { useFatihahJourney } from '../../../api/teacher';
import { useTodayCards } from '../useTodayCards';

jest.mock('../../../api/family', () => ({ useFamilyWeek: jest.fn(), useDailyPortionHistory: jest.fn() }));
jest.mock('../../../api/hifz', () => ({ useHifzDue: jest.fn() }));
jest.mock('../../../api/teacher', () => ({ useFatihahJourney: jest.fn() }));
jest.mock('../../../api/reading', () => ({ useReadingStats: jest.fn() }));
jest.mock('../../../state/auth', () => ({ useIsGuest: jest.fn() }));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

function state(over: Partial<DailyPortionState> = {}): DailyPortionState {
  return {
    settings: { unit: 'ayahs', amount: 5, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'UTC' },
    today: { date: '2026-11-27', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0 },
    streak: { current: 12, longest: 12, graceAvailable: true, graceUsedOn: null },
    portion: null,
    memorize: null,
    portionError: null,
    ...over,
  } as DailyPortionState;
}

const band = { graceUsedOn: null, missed: [] as string[], today: '2026-11-27', completed: false };
const stats = (ayatRead: number | undefined) =>
  (useReadingStats as jest.Mock).mockReturnValue({ data: ayatRead === undefined ? undefined : { ayatRead, points: null, seconds: 0, chapters: 0 } });
const journey = (current: string | null | undefined) =>
  (useFatihahJourney as jest.Mock).mockReturnValue({ data: current === undefined ? undefined : { surah: 1, ayahs: [], current } });

beforeEach(() => {
  useThemeSettings.setState({ showStats: true });
  (useIsGuest as jest.Mock).mockReturnValue(false);
  (useFamilyWeek as jest.Mock).mockReturnValue({ data: { l1: 35 } });
  (useDailyPortionHistory as jest.Mock).mockReset().mockReturnValue({ data: undefined, refetch: jest.fn() });
  (useHifzDue as jest.Mock).mockReturnValue({ data: [] });
  stats(84);
  journey('1:2');
});

it('no lesson until the journey is known, and none for a guest', async () => {
  journey(undefined);
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.lesson).toBeNull();
  (useIsGuest as jest.Mock).mockReturnValue(true);
  journey('1:1');
  expect((await renderHook(() => useTodayCards(null, undefined))).result.current.lesson).toBeNull();
  expect(useFatihahJourney).toHaveBeenLastCalledWith(null);
});

it('this week is unknown, not zero, until the history has loaded', async () => {
  (useFamilyWeek as jest.Mock).mockReturnValue({ data: undefined });
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.stats).toEqual({ streak: 12, longest: 12, band, ayatRead: 84, week: null, unit: 'ayahs' });
});

it('no stats before the first ayah is read', async () => {
  stats(0);
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.stats).toBeNull();
  stats(undefined);
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.stats).toBeNull();
});

it('no stats for a guest or with stats off', async () => {
  (useIsGuest as jest.Mock).mockReturnValue(true);
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.stats).toBeNull();
  (useIsGuest as jest.Mock).mockReturnValue(false);
  useThemeSettings.setState({ showStats: false });
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.stats).toBeNull();
  useThemeSettings.setState({ showStats: true });
  expect((await renderHook(() => useTodayCards('l1', state({ settings: null })))).result.current.stats).toBeNull();
  expect((await renderHook(() => useTodayCards('l1', undefined))).result.current.stats).toBeNull();
});

it('stats carry streak, ayat read and this week', async () => {
  const { result } = await renderHook(() => useTodayCards('l1', state()));
  expect(result.current.stats).toEqual({ streak: 12, longest: 12, band, ayatRead: 84, week: 35, unit: 'ayahs' });
});

it('the band is told which past days were not completed, and today is not one of them', async () => {
  (useDailyPortionHistory as jest.Mock).mockReturnValue({
    data: [
      { date: '2026-11-24', status: 'missed' },
      { date: '2026-11-25', status: 'grace' },
      { date: '2026-11-26', status: 'done' },
      { date: '2026-11-27', status: 'missed' },
    ],
  });
  const { result } = await renderHook(() => useTodayCards('l1', state()));
  expect(result.current.stats?.band.missed).toEqual(['2026-11-24', '2026-11-25']);
  expect(useDailyPortionHistory).toHaveBeenLastCalledWith('l1', 14);
});

it('the days are not asked for where the streak is not shown', async () => {
  const refetch = jest.fn();
  (useDailyPortionHistory as jest.Mock).mockReturnValue({ data: undefined, refetch });
  for (const hook of [useReadingStats, useFamilyWeek, useHifzDue]) (hook as jest.Mock).mockReturnValue({ data: undefined, refetch: jest.fn() });
  useThemeSettings.setState({ showStats: false });
  const { result } = await renderHook(() => useTodayCards('l1', state()));
  expect(useDailyPortionHistory).toHaveBeenLastCalledWith(null, 14);
  await result.current.refetch();
  expect(refetch).not.toHaveBeenCalled();
});

it('the lesson is the next ayah of Al-Fātiḥah, and none once all seven are done', async () => {
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.lesson).toEqual({ verseKey: '1:2', n: 2 });
  journey(null);
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.lesson).toBeNull();
});

it('after Al-Fātiḥah the lesson goes on through a prayer surah already begun, and never begins one', async () => {
  const surah = (chapter: number, done: number) => ({
    chapter,
    open: true,
    current: `${chapter}:${done + 1}`,
    ayahs: [1, 2, 3, 4].map((n) => ({
      verseKey: `${chapter}:${n}`,
      state: n <= done ? 'done' : n === done + 1 ? 'current' : 'later',
      completedAt: n <= done ? '2026-12-01T00:00:00Z' : null,
    })),
  });
  const after = (surahs: unknown[]) =>
    (useFatihahJourney as jest.Mock).mockReturnValue({ data: { chapter: 1, ayahs: [], current: null, surahs } });
  after([surah(112, 0), surah(113, 0)]);
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.lesson).toBeNull();
  after([surah(112, 0), surah(113, 2)]);
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.lesson).toEqual({ verseKey: '113:3', n: 3 });
});

it('review due count comes from hifz due', async () => {
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.reviewDue).toBe(0);
  (useHifzDue as jest.Mock).mockReturnValue({ data: [{}, {}, {}] });
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.reviewDue).toBe(3);
});

it('refetch asks again for reading totals, the week and reviews due, and never rejects', async () => {
  const a = jest.fn().mockRejectedValue(new Error('offline'));
  const b = jest.fn().mockResolvedValue(undefined);
  const c = jest.fn().mockResolvedValue(undefined);
  (useReadingStats as jest.Mock).mockReturnValue({ data: undefined, refetch: a });
  (useFamilyWeek as jest.Mock).mockReturnValue({ data: undefined, refetch: b });
  (useHifzDue as jest.Mock).mockReturnValue({ data: [], refetch: c });
  const { result } = await renderHook(() => useTodayCards('l1', undefined));
  await expect(result.current.refetch()).resolves.toBeUndefined();
  for (const fn of [a, b, c]) expect(fn).toHaveBeenCalledTimes(1);
});

it('refetch asks for nothing without a learner', async () => {
  const a = jest.fn();
  (useReadingStats as jest.Mock).mockReturnValue({ data: undefined, refetch: a });
  const { result } = await renderHook(() => useTodayCards(null, undefined));
  await result.current.refetch();
  expect(a).not.toHaveBeenCalled();
});
