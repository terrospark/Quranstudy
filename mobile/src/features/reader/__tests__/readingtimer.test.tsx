import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';
import { useLogReadingTime } from '../../../api/reading';
import { FLUSH_MS, MIN_SECONDS, useReadingTimer } from '../useReadingTimer';

jest.mock('../../../api/reading', () => ({ useLogReadingTime: jest.fn() }));

const mutate = jest.fn();
let listeners: ((s: AppStateStatus) => void)[] = [];
const originalAdd = AppState.addEventListener;

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-12T10:00:00Z'));
  mutate.mockClear();
  (useLogReadingTime as jest.Mock).mockReturnValue({ mutate });
  listeners = [];
  AppState.addEventListener = ((_type: string, cb: (s: AppStateStatus) => void) => {
    listeners.push(cb);
    return { remove: () => void (listeners = listeners.filter((l) => l !== cb)) };
  }) as typeof AppState.addEventListener;
});
afterEach(() => {
  AppState.addEventListener = originalAdd;
  jest.useRealTimers();
});

const tick = async (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
const appState = async (s: AppStateStatus) => act(async () => listeners.forEach((l) => l(s)));

describe('useReadingTimer', () => {
  it('posts the accrued span every FLUSH_MS', async () => {
    await renderHook(() => useReadingTimer('L1'));
    await tick(FLUSH_MS + 1000);
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(mutate.mock.calls[0][0]).toBeGreaterThanOrEqual(59);
    expect(mutate.mock.calls[0][0]).toBeLessThanOrEqual(61);
  });

  it('closes a span on background and opens a new one on active; unmount posts the rest', async () => {
    const { unmount } = await renderHook(() => useReadingTimer('L1'));
    await tick(10_000);
    await appState('background');
    expect(mutate).toHaveBeenCalledWith(10);
    await tick(5_000); // in the background: not counted
    await appState('active');
    await tick(20_000);
    await unmount();
    expect(mutate).toHaveBeenLastCalledWith(20);
    expect(mutate).not.toHaveBeenCalledWith(30);
    expect(mutate).toHaveBeenCalledTimes(2);
  });

  it('ignores spans shorter than MIN_SECONDS', async () => {
    const { unmount } = await renderHook(() => useReadingTimer('L1'));
    await tick((MIN_SECONDS - 2) * 1000);
    await unmount();
    expect(mutate).not.toHaveBeenCalled();
  });

  it('posts nothing without a learner', async () => {
    const { unmount } = await renderHook(() => useReadingTimer(null));
    await tick(2 * FLUSH_MS);
    await unmount();
    expect(mutate).not.toHaveBeenCalled();
  });
});
