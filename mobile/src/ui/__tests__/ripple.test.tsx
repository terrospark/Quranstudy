import { act, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import type { RefreshControlProps } from 'react-native';
import { haptics } from '../../haptics';
import { RippleLoader } from '../ripple/RippleLoader';
import { rippleRefreshControl } from '../ripple/RippleRefresh';
import { RippleStreak } from '../ripple/RippleStreak';
import { streakRings } from '../ripple/rings';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../haptics', () => ({
  haptics: { complete: jest.fn(), refresh: jest.fn() },
}));

beforeEach(() => jest.clearAllMocks());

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
});

describe('RippleLoader', () => {
  it('renders with a Loading label', async () => {
    await render(<RippleLoader />);
    expect(screen.getByLabelText('Loading')).toBeTruthy();
  });
});

describe('rippleRefreshControl', () => {
  it('has a transparent tint, buzzes first and swallows errors', async () => {
    const onRefresh = jest.fn().mockRejectedValue(new Error('offline'));
    const el = rippleRefreshControl(onRefresh) as ReactElement<RefreshControlProps>;
    expect(el.props.tintColor).toBe('transparent');
    await act(async () => {
      await el.props.onRefresh?.();
    });
    expect(haptics.refresh).toHaveBeenCalled();
    expect(onRefresh).toHaveBeenCalled();
  });
});
