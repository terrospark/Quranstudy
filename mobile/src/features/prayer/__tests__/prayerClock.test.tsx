import { AppState } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { PRAYER_TICK_MS, resetPrayerClockForTests, usePrayerDay, usePrayerNow } from '../prayerClock';

let onAppState: ((state: string) => void) | undefined;

beforeEach(() => {
  jest.useFakeTimers().setSystemTime(new Date('2025-05-01T10:00:00.000Z'));
  resetPrayerClockForTests();
  onAppState = undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: (state: string) => void) => {
    onAppState = cb;
    return { remove: jest.fn() };
  }) as never);
});
afterEach(() => {
  resetPrayerClockForTests();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('the shared prayer clock', () => {
  it('runs one timer for every view and moves them all on together', async () => {
    const intervals = jest.spyOn(global, 'setInterval');
    const a = await renderHook(() => usePrayerNow());
    const b = await renderHook(() => usePrayerNow());
    const c = await renderHook(() => usePrayerNow());
    expect(intervals).toHaveBeenCalledTimes(1);
    const before = a.result.current.getTime();
    await act(async () => { jest.advanceTimersByTime(PRAYER_TICK_MS); });
    expect(a.result.current.getTime()).toBe(before + PRAYER_TICK_MS);
    expect(b.result.current).toBe(a.result.current);
    expect(c.result.current).toBe(a.result.current);
  });

  it('stops while the app is in the background and catches up on return', async () => {
    const hook = await renderHook(() => usePrayerNow());
    const start = hook.result.current.getTime();
    await act(async () => { onAppState?.('background'); });
    await act(async () => { jest.advanceTimersByTime(PRAYER_TICK_MS * 4); });
    expect(hook.result.current.getTime()).toBe(start);
    await act(async () => { onAppState?.('active'); });
    expect(hook.result.current.getTime()).toBe(start + PRAYER_TICK_MS * 4);
  });

  it('stops when nothing shows prayer times', async () => {
    const cleared = jest.spyOn(global, 'clearInterval');
    const hook = await renderHook(() => usePrayerNow());
    expect(cleared).not.toHaveBeenCalled();
    await hook.unmount();
    expect(cleared).toHaveBeenCalledTimes(1);
  });

  it('re-renders a day-only view when the day changes, not on every tick', async () => {
    jest.setSystemTime(new Date('2025-05-01T23:58:00.000Z'));
    resetPrayerClockForTests();
    let renders = 0;
    const hook = await renderHook(() => {
      renders += 1;
      return usePrayerDay('UTC');
    });
    expect(hook.result.current).toBe('2025-4-1');
    const settled = renders;
    await act(async () => { jest.advanceTimersByTime(PRAYER_TICK_MS); });
    expect(renders).toBe(settled);
    await act(async () => { jest.advanceTimersByTime(PRAYER_TICK_MS * 4); });
    expect(hook.result.current).toBe('2025-4-2');
    expect(renders).toBe(settled + 1);
  });
});
