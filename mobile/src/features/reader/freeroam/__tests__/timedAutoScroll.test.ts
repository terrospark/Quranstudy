import { act, renderHook } from '@testing-library/react-native';
import { FOLLOW_PAUSE_MS } from '../../useAutoScroll';
import { paceToPxPerSec, remainingLabel, useTimedAutoScroll, MIN_MINUTES_PER_JUZ, DEFAULT_MINUTES_PER_JUZ } from '../useTimedAutoScroll';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('paceToPxPerSec', () => {
  it('covers a juz in the given number of minutes', () => {
    // 30 min/juz over 36,000px is 20px a second.
    expect(paceToPxPerSec(30, 36000)).toBeCloseTo(20);
  });

  it('is faster at fewer minutes per juz', () => {
    expect(paceToPxPerSec(15, 36000)).toBeCloseTo(40);
  });
});

describe('remainingLabel', () => {
  it('writes minutes and seconds', () => {
    expect(remainingLabel(260000)).toBe('4m 20s');
  });

  it('drops the minutes under a minute', () => {
    expect(remainingLabel(45000)).toBe('45s');
  });

  it('is 0s when nothing is left', () => {
    expect(remainingLabel(-5)).toBe('0s');
  });
});

describe('useTimedAutoScroll', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const setup = async (reduceMotion = false) => {
    const scrollToOffset = jest.fn();
    const offset = { current: 0 };
    const list = { current: { scrollToOffset } };
    const hook = await renderHook(() =>
      useTimedAutoScroll(list, { pxPerJuz: 36000, offsetRef: offset, remainingPx: 18000, reduceMotion }),
    );
    return { hook, scrollToOffset, offset };
  };

  it('opens at the default pace and is not running', async () => {
    const { hook } = await setup();
    expect(hook.result.current.minutesPerJuz).toBe(DEFAULT_MINUTES_PER_JUZ);
    expect(hook.result.current.running).toBe(false);
  });

  it('faster lowers the minutes by 5 and stops at the floor', async () => {
    const { hook } = await setup();
    for (let i = 0; i < 10; i += 1) await act(async () => hook.result.current.faster());
    expect(hook.result.current.minutesPerJuz).toBe(MIN_MINUTES_PER_JUZ);
  });

  it('slower raises the minutes by 5', async () => {
    const { hook } = await setup();
    await act(async () => hook.result.current.slower());
    expect(hook.result.current.minutesPerJuz).toBe(DEFAULT_MINUTES_PER_JUZ + 5);
  });

  it('scrolls down while running', async () => {
    const { hook, scrollToOffset } = await setup();
    await act(async () => hook.result.current.start());
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(hook.result.current.running).toBe(true);
    const last = scrollToOffset.mock.calls.at(-1)?.[0].offset as number;
    expect(last).toBeGreaterThan(30);
  });

  it('stops scrolling after stop()', async () => {
    const { hook, scrollToOffset } = await setup();
    await act(async () => hook.result.current.start());
    await act(async () => hook.result.current.stop());
    scrollToOffset.mockClear();
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(scrollToOffset).not.toHaveBeenCalled();
    expect(hook.result.current.running).toBe(false);
  });

  it('holds still while the reader is dragging, then carries on from where they let go', async () => {
    const { hook, scrollToOffset, offset } = await setup();
    await act(async () => hook.result.current.start());
    await act(async () => hook.result.current.noteUserDrag());
    scrollToOffset.mockClear();
    offset.current = 5000;
    await act(async () => {
      jest.advanceTimersByTime(FOLLOW_PAUSE_MS - 200);
    });
    expect(scrollToOffset).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1200);
    });
    const first = scrollToOffset.mock.calls[0]?.[0].offset as number;
    expect(first).toBeGreaterThanOrEqual(5000);
    expect(first).toBeLessThan(5100);
  });

  it('reports the time left in the juz at the current pace', async () => {
    const { hook } = await setup();
    // 18,000px left at 20px/s.
    expect(hook.result.current.remainingMs).toBe(900000);
  });

  it('steps instead of gliding with reduce motion', async () => {
    const { hook, scrollToOffset } = await setup(true);
    await act(async () => hook.result.current.start());
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(scrollToOffset.mock.calls.length).toBeLessThanOrEqual(3);
    expect(scrollToOffset.mock.calls.length).toBeGreaterThan(0);
  });
});
