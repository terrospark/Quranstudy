import { act, renderHook } from '@testing-library/react-native';
import { TIMER_STEPS_MS, useRevealTimer } from '../useRevealTimer';

describe('useRevealTimer', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('ticks every interval while running', async () => {
    const onTick = jest.fn();
    await renderHook(() => useRevealTimer({ running: true, intervalMs: 3000, onTick }));
    await act(async () => jest.advanceTimersByTime(2999));
    expect(onTick).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(onTick).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTime(6000));
    expect(onTick).toHaveBeenCalledTimes(3);
  });

  it('does not tick when not running', async () => {
    const onTick = jest.fn();
    await renderHook(() => useRevealTimer({ running: false, intervalMs: 1000, onTick }));
    await act(async () => jest.advanceTimersByTime(10000));
    expect(onTick).not.toHaveBeenCalled();
  });

  it('stops when running turns false', async () => {
    const onTick = jest.fn();
    const { rerender } = await renderHook((p: { running: boolean }) => useRevealTimer({ running: p.running, intervalMs: 1000, onTick }), {
      initialProps: { running: true },
    });
    await act(async () => jest.advanceTimersByTime(1000));
    expect(onTick).toHaveBeenCalledTimes(1);
    await rerender({ running: false });
    await act(async () => jest.advanceTimersByTime(5000));
    expect(onTick).toHaveBeenCalledTimes(1);
  });

  it('restarts on a new interval', async () => {
    const onTick = jest.fn();
    const { rerender } = await renderHook((p: { ms: number }) => useRevealTimer({ running: true, intervalMs: p.ms, onTick }), {
      initialProps: { ms: 1000 },
    });
    await rerender({ ms: 5000 });
    await act(async () => jest.advanceTimersByTime(4999));
    expect(onTick).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(1));
    expect(onTick).toHaveBeenCalledTimes(1);
  });

  it('stops on unmount', async () => {
    const onTick = jest.fn();
    const { unmount } = await renderHook(() => useRevealTimer({ running: true, intervalMs: 1000, onTick }));
    await unmount();
    await act(async () => jest.advanceTimersByTime(5000));
    expect(onTick).not.toHaveBeenCalled();
  });

  it('calls the latest onTick without restarting the clock', async () => {
    const first = jest.fn();
    const second = jest.fn();
    const { rerender } = await renderHook((p: { cb: () => void }) => useRevealTimer({ running: true, intervalMs: 1000, onTick: p.cb }), {
      initialProps: { cb: first },
    });
    await act(async () => jest.advanceTimersByTime(600));
    await rerender({ cb: second });
    await act(async () => jest.advanceTimersByTime(400));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('restarts the clock when resetKey changes', async () => {
    const onTick = jest.fn();
    const { rerender } = await renderHook((p: { k: number }) => useRevealTimer({ running: true, intervalMs: 1000, onTick, resetKey: p.k }), {
      initialProps: { k: 0 },
    });
    await act(async () => jest.advanceTimersByTime(900));
    await rerender({ k: 1 });
    await act(async () => jest.advanceTimersByTime(900));
    expect(onTick).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(100));
    expect(onTick).toHaveBeenCalledTimes(1);
  });

  it('offers three steps per unit, defaulting to the middle one', () => {
    expect(TIMER_STEPS_MS.word).toEqual([2000, 3000, 5000]);
    expect(TIMER_STEPS_MS.ayah).toEqual([5000, 8000, 12000]);
  });
});
