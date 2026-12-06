import { act, renderHook } from '@testing-library/react-native';
import { useGrowingCount, useWhenSeenOrIdle } from '../useGrowingCount';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('useGrowingCount', () => {
  it('starts with the first few and adds a few each frame up to the total', async () => {
    const { result } = await renderHook(() => useGrowingCount(10, 3, 4));
    expect(result.current).toBe(3);
    await act(async () => jest.advanceTimersByTime(20));
    expect(result.current).toBe(7);
    await act(async () => jest.advanceTimersByTime(200));
    expect(result.current).toBe(10);
  });

  it('never shows more than there are', async () => {
    const { result } = await renderHook(() => useGrowingCount(2, 5, 5));
    expect(result.current).toBe(2);
  });
});

describe('useWhenSeenOrIdle', () => {
  it('is true at once when the screen has been seen', async () => {
    const { result } = await renderHook(() => useWhenSeenOrIdle(true, 1500));
    expect(result.current).toBe(true);
  });

  it('turns true on its own once the app has settled', async () => {
    const { result } = await renderHook(() => useWhenSeenOrIdle(false, 1500));
    expect(result.current).toBe(false);
    await act(async () => jest.advanceTimersByTime(1400));
    expect(result.current).toBe(false);
    await act(async () => jest.advanceTimersByTime(2000));
    expect(result.current).toBe(true);
  });
});
