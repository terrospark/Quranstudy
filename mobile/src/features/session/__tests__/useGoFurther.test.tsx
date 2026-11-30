import { renderHook } from '@testing-library/react-native';
import { router } from 'expo-router';
import { localDate } from '../../../api/dates';
import { useHifzDue } from '../../../api/hifz';
import { useRootOfTheDay } from '../../../api/roots';
import { ApiError } from '../../../api/client';
import { useDailySession } from '../../../state/dailySession';
import { useGoFurther } from '../useGoFurther';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), dismissTo: jest.fn() } }));
jest.mock('../../../api/hifz', () => ({ useHifzDue: jest.fn() }));
jest.mock('../../../api/roots', () => ({
  ...jest.requireActual('../../../api/roots'),
  useRootOfTheDay: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const due = (n: number) => (useHifzDue as jest.Mock).mockReturnValue({ data: Array(n).fill({ verseKey: '67:5' }) });
const sessionOf = (id: string) => useDailySession.getState().sessionFor(id, localDate());

beforeEach(() => {
  jest.clearAllMocks();
  useDailySession.setState({ byLearner: {} });
  due(0);
  (useRootOfTheDay as jest.Mock).mockReturnValue({ data: undefined, error: null, isPending: true });
});

it('offers the root word and a reflection, and Review only when ayat are due', async () => {
  expect((await renderHook(() => useGoFurther('l1'))).result.current!.steps).toEqual(['root', 'reflect']);
  due(2);
  expect((await renderHook(() => useGoFurther('l1'))).result.current!.steps).toEqual(['review', 'root', 'reflect']);
});

it('leaves out the root word when roots are not available', async () => {
  (useRootOfTheDay as jest.Mock).mockReturnValue({ data: undefined, error: new ApiError(503, 'roots_unavailable', 'x'), isPending: false });
  expect((await renderHook(() => useGoFurther('l1'))).result.current!.steps).toEqual(['reflect']);
});

it('starting opens the first step over Today, with reading never one of the steps', async () => {
  due(1);
  const { result } = await renderHook(() => useGoFurther('l1'));
  result.current!.start();
  expect(sessionOf('l1')!.steps.map((s) => s.kind)).toEqual(['review', 'root', 'reflect']);
  expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/today');
  expect(router.push).toHaveBeenCalledWith('/review');
});

it('picks up where it was left, and offers nothing once every step is done or skipped', async () => {
  useDailySession.getState().start('l1', localDate(), ['root', 'reflect']);
  useDailySession.getState().complete('l1', 'root');
  const first = await renderHook(() => useGoFurther('l1'));
  expect(first.result.current!.steps).toEqual(['reflect']);
  first.result.current!.start();
  expect(router.push).toHaveBeenCalledWith('/session/reflect');
  useDailySession.getState().skip('l1', 'reflect');
  expect((await renderHook(() => useGoFurther('l1'))).result.current).toBeNull();
});

it('opening one step makes it the current step, keeps the others to do, and brings back nothing finished', async () => {
  due(1);
  const fresh = await renderHook(() => useGoFurther('l1'));
  fresh.result.current!.open('reflect');
  expect(sessionOf('l1')!.steps).toEqual([
    { kind: 'reflect', state: 'todo' },
    { kind: 'review', state: 'todo' },
    { kind: 'root', state: 'todo' },
  ]);
  expect(router.dismissTo).toHaveBeenCalledWith('/(tabs)/today');
  expect(router.push).toHaveBeenCalledWith('/session/reflect');

  useDailySession.getState().start('l1', localDate(), ['read', 'review', 'root', 'reflect']);
  useDailySession.getState().complete('l1', 'read');
  useDailySession.getState().skip('l1', 'review');
  const later = await renderHook(() => useGoFurther('l1'));
  later.result.current!.open('reflect');
  expect(sessionOf('l1')!.steps.map((s) => s.kind)).toEqual(['reflect', 'root']);
  expect(router.push).toHaveBeenLastCalledWith('/session/reflect');
});

it('opening a step that is not on offer does nothing', async () => {
  const { result } = await renderHook(() => useGoFurther('l1'));
  result.current!.open('review');
  expect(router.push).not.toHaveBeenCalled();
  expect(sessionOf('l1')).toBeFalsy();
});

it('offers nothing without a learner', async () => {
  expect((await renderHook(() => useGoFurther(null))).result.current).toBeNull();
});
