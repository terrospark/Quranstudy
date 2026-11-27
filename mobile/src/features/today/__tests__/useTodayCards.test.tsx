import { renderHook } from '@testing-library/react-native';
import { useFamilyWeek } from '../../../api/family';
import { useHifzDue } from '../../../api/hifz';
import { useQuranLessonProgress } from '../../../api/quranLessons';
import { useReadingStats } from '../../../api/reading';
import type { DailyPortionState } from '../../../api/types';
import { useIsGuest } from '../../../state/auth';
import { useThemeSettings } from '../../../theme/settings';
import { usePracticeLessons } from '../../lessons/usePracticeLessons';
import { useTodayCards } from '../useTodayCards';

jest.mock('../../../api/family', () => ({ useFamilyWeek: jest.fn() }));
jest.mock('../../../api/hifz', () => ({ useHifzDue: jest.fn() }));
jest.mock('../../../api/quranLessons', () => ({ useQuranLessonProgress: jest.fn() }));
jest.mock('../../../api/reading', () => ({ useReadingStats: jest.fn() }));
jest.mock('../../../state/auth', () => ({ useIsGuest: jest.fn() }));
jest.mock('../../lessons/usePracticeLessons', () => ({ usePracticeLessons: jest.fn() }));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

function state(over: Partial<DailyPortionState> = {}): DailyPortionState {
  return {
    settings: { unit: 'ayahs', amount: 5, reminderTime: null, timezone: 'UTC' },
    today: { date: '2026-11-27', amountDone: 0, completed: false },
    streak: { current: 12, longest: 12, graceAvailable: true, graceUsedOn: null },
    portion: null,
    portionError: null,
    ...over,
  } as DailyPortionState;
}

const stats = (ayatRead: number | undefined) =>
  (useReadingStats as jest.Mock).mockReturnValue({ data: ayatRead === undefined ? undefined : { ayatRead, points: null, seconds: 0, chapters: 0 } });
const lessons = (over: object) =>
  (usePracticeLessons as jest.Mock).mockReturnValue({ loading: false, allComplete: false, nextLesson: null, ...over });
const lesson = (id: string) => ({ id, title: 'The Opening words', estimatedMinutes: 6 });

beforeEach(() => {
  useThemeSettings.setState({ showStats: true });
  (useIsGuest as jest.Mock).mockReturnValue(false);
  (useFamilyWeek as jest.Mock).mockReturnValue({ data: { l1: 35 } });
  (useHifzDue as jest.Mock).mockReturnValue({ data: [] });
  (useQuranLessonProgress as jest.Mock).mockReturnValue({ data: { completedIds: ['stage1-lesson-1'] } });
  stats(84);
  lessons({ nextLesson: lesson('stage1-lesson-2') });
});

it('no lesson for a signed-in learner until their lesson progress is known', async () => {
  // Progress still loading, failed, or waiting on the learner: the course outline alone would say "first lesson".
  (useQuranLessonProgress as jest.Mock).mockReturnValue({ data: undefined });
  lessons({ nextLesson: lesson('stage1-lesson-1') });
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.lesson).toBeNull();
  expect((await renderHook(() => useTodayCards(null, undefined))).result.current.lesson).toBeNull();
});

it('a guest has no progress to wait for and is offered the first lesson', async () => {
  (useIsGuest as jest.Mock).mockReturnValue(true);
  (useQuranLessonProgress as jest.Mock).mockReturnValue({ data: undefined });
  lessons({ nextLesson: lesson('stage1-lesson-1') });
  expect((await renderHook(() => useTodayCards(null, undefined))).result.current.lesson?.first).toBe(true);
});

it('this week is unknown, not zero, until the history has loaded', async () => {
  (useFamilyWeek as jest.Mock).mockReturnValue({ data: undefined });
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.stats).toEqual({ streak: 12, ayatRead: 84, week: null, unit: 'ayahs' });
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
  expect(result.current.stats).toEqual({ streak: 12, ayatRead: 84, week: 35, unit: 'ayahs' });
});

it('no lesson when all are complete or lessons failed', async () => {
  lessons({ allComplete: true, nextLesson: lesson('stage4-lesson-3') });
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.lesson).toBeNull();
  lessons({ loading: true, nextLesson: null });
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.lesson).toBeNull();
});

it('marks the very first lesson', async () => {
  lessons({ nextLesson: lesson('stage1-lesson-1') });
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.lesson).toEqual({
    id: 'stage1-lesson-1',
    title: 'The Opening words',
    minutes: 6,
    first: true,
  });
  lessons({ nextLesson: lesson('stage1-lesson-2') });
  expect((await renderHook(() => useTodayCards('l1', state()))).result.current.lesson?.first).toBe(false);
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
