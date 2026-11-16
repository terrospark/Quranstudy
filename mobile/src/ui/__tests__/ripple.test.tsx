import { act, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import type { RefreshControlProps } from 'react-native';
import { haptics } from '../../haptics';
import { RippleLoader } from '../ripple/RippleLoader';
import { rippleRefreshControl } from '../ripple/RippleRefresh';
import { RippleStreak } from '../ripple/RippleStreak';
import { streakRings } from '../ripple/rings';
import { withAlpha } from '../../theme/contrast';
import { palette } from '../../theme/palettes';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../haptics', () => ({
  haptics: { complete: jest.fn(), refresh: jest.fn() },
}));

// Records the shared values components create, so a test can read the ring's progress.
const shared: { value: number }[] = [];
jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual<typeof import('react-native-reanimated')>('react-native-reanimated');
  return {
    ...actual,
    useSharedValue: <T,>(initial: T) => {
      const value = actual.useSharedValue(initial);
      shared.push(value as unknown as { value: number });
      return value;
    },
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  shared.length = 0;
});

describe('streakRings', () => {
  it('draws one ring per day, up to seven', () => {
    expect(streakRings(3)).toHaveLength(3);
    expect(streakRings(12)).toHaveLength(7);
    expect(streakRings(0)).toHaveLength(0);
  });
  it('uses 0.9 opacity for a single ring', () => {
    expect(streakRings(1)[0].opacity).toBe(0.9);
  });
  it('grows to 0.47 and fades to 0.3 on the outermost ring', () => {
    const last = streakRings(7)[6];
    expect(last.r).toBeCloseTo(0.47);
    expect(last.opacity).toBeCloseTo(0.3);
  });
});

describe('RippleStreak', () => {
  it('fires the complete haptic once per false to true change', async () => {
    const { rerender } = await render(<RippleStreak days={3} celebrate={false} />);
    expect(haptics.complete).not.toHaveBeenCalled();
    await rerender(<RippleStreak days={3} celebrate />);
    expect(haptics.complete).toHaveBeenCalledTimes(1);
    await rerender(<RippleStreak days={3} celebrate />);
    expect(haptics.complete).toHaveBeenCalledTimes(1);
    await rerender(<RippleStreak days={3} celebrate={false} />);
    await rerender(<RippleStreak days={3} celebrate />);
    expect(haptics.complete).toHaveBeenCalledTimes(2);
  });

  it('fades the growing ring out when celebrate turns off mid-animation', async () => {
    jest.useFakeTimers();
    try {
      const { rerender } = await render(<RippleStreak days={2} celebrate={false} />);
      await rerender(<RippleStreak days={2} celebrate />);
      await act(async () => {
        jest.advanceTimersByTime(80);
      });
      const progress = shared[shared.length - 1];
      expect(progress.value).toBeGreaterThan(0);
      expect(progress.value).toBeLessThan(1);
      await rerender(<RippleStreak days={2} celebrate={false} />);
      await act(async () => {
        jest.advanceTimersByTime(80);
      });
      expect(progress.value).toBe(1);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('RippleLoader', () => {
  it('renders with a Loading label', async () => {
    await render(<RippleLoader />);
    expect(screen.getByLabelText('Loading')).toBeTruthy();
  });
});

describe('rippleRefreshControl', () => {
  it('hides the native spinner with a clear theme colour, buzzes first and swallows errors', async () => {
    const onRefresh = jest.fn().mockRejectedValue(new Error('offline'));
    const j = palette('noor', false);
    const el = rippleRefreshControl(j, onRefresh) as ReactElement<RefreshControlProps>;
    expect(el.props.tintColor).toBe(withAlpha(j.bg, 0));
    expect(el.props.colors).toEqual([withAlpha(j.bg, 0)]);
    await act(async () => {
      await el.props.onRefresh?.();
    });
    expect(haptics.refresh).toHaveBeenCalled();
    expect(onRefresh).toHaveBeenCalled();
  });
});
