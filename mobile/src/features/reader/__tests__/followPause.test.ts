import { renderHook } from '@testing-library/react-native';
import { FOLLOW_PAUSE_MS, useFollowPause } from '../followPause';

describe('the pause after the Learner scrolls by hand', () => {
  let now: jest.SpyInstance<number, []>;
  beforeEach(() => {
    now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
  });
  afterEach(() => now.mockRestore());

  it('follows the recitation until the Learner scrolls', async () => {
    const { result } = await renderHook(() => useFollowPause());
    expect(result.current.paused()).toBe(false);
  });

  it('stops following for the pause, then follows again', async () => {
    const { result } = await renderHook(() => useFollowPause());
    result.current.note();
    expect(result.current.paused()).toBe(true);
    now.mockReturnValue(1_000_000 + FOLLOW_PAUSE_MS - 1);
    expect(result.current.paused()).toBe(true);
    now.mockReturnValue(1_000_000 + FOLLOW_PAUSE_MS);
    expect(result.current.paused()).toBe(false);
  });

  it('follows at once when the Learner asks to', async () => {
    const { result } = await renderHook(() => useFollowPause());
    result.current.note();
    result.current.clear();
    expect(result.current.paused()).toBe(false);
  });

  it('stays the same object so effects need not re-run', async () => {
    const { result, rerender } = await renderHook(() => useFollowPause());
    const first = result.current;
    await rerender({});
    expect(result.current).toBe(first);
  });
});
