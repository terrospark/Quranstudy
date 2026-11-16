import { AccessibilityInfo, AppState, StyleSheet, Text } from 'react-native';
import { render, screen, act, waitFor } from '@testing-library/react-native';
import { cancelAnimation, withRepeat } from 'react-native-reanimated';
import { isLiquidGlassAvailable } from 'expo-glass-effect';
import { Glass } from '../Glass';
import { resetA11yForTests } from '../a11y';
import { Shimmer, ShimmerList } from '../Shimmer';
import { palette } from '../../theme/palettes';
import { useThemeSettings } from '../../theme/settings';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return {
    __esModule: true,
    ...actual,
    default: actual.default,
    cancelAnimation: jest.fn(actual.cancelAnimation),
    withRepeat: jest.fn(actual.withRepeat),
  };
});
const blurMounts: string[] = [];
jest.mock('expo-blur', () => {
  const { useEffect } = jest.requireActual('react');
  const { View } = jest.requireActual('react-native');
  return {
    BlurView: (props: { tint: string; testID?: string }) => {
      useEffect(() => {
        blurMounts.push(props.tint);
      }, []); // eslint-disable-line react-hooks/exhaustive-deps
      return <View testID={props.testID} tint={props.tint} />;
    },
  };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

function mockA11y(motion: boolean, transparency: boolean) {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(motion);
  jest.spyOn(AccessibilityInfo, 'isReduceTransparencyEnabled').mockResolvedValue(transparency);
  jest
    .spyOn(AccessibilityInfo, 'addEventListener')
    .mockReturnValue({ remove: jest.fn() });
}

beforeEach(async () => {
  resetA11yForTests();
  mockA11y(false, false);
  await act(async () => {
    useThemeSettings.setState({ family: 'noor', appearance: 'dark', reduceGlass: false });
  });
});
afterEach(() => jest.restoreAllMocks());

describe('Glass', () => {
  it('card kind paints a solid surface without blur', async () => {
    await render(
      <Glass testID="g">
        <Text>hi</Text>
      </Glass>,
    );
    expect(screen.queryByTestId('g-blur')).toBeNull();
    expect(StyleSheet.flatten(screen.getByTestId('g').props.style).backgroundColor).toBe(
      palette('noor', true).surface,
    );
  });

  it('chrome kind blurs', async () => {
    await render(
      <Glass testID="g" kind="chrome" strength="bar">
        <Text>hi</Text>
      </Glass>,
    );
    expect(screen.getByTestId('g-blur')).toBeTruthy();
    expect(screen.getByTestId('g')).toBeTruthy();
  });

  it('falls back to a plain surface when reduceGlass is set', async () => {
    await act(async () => {
      useThemeSettings.setState({ reduceGlass: true });
    });
    await render(<Glass testID="g" />);
    expect(screen.queryByTestId('g-blur')).toBeNull();
    expect(screen.getByTestId('g')).toHaveStyle({
      backgroundColor: palette('noor', true).surface,
    });
  });

  it('falls back when Reduce Transparency is on', async () => {
    mockA11y(false, true);
    await render(<Glass testID="g" kind="chrome" />);
    await waitFor(() => expect(screen.queryByTestId('g-blur')).toBeNull());
  });

  it('falls back when Reduce Motion is on', async () => {
    mockA11y(true, false);
    await render(<Glass testID="g" kind="chrome" />);
    await waitFor(() => expect(screen.queryByTestId('g-blur')).toBeNull());
  });

  it('draws the light glass shadow as a boxShadow from the outline', async () => {
    await act(async () => {
      useThemeSettings.setState({ appearance: 'light' });
    });
    await render(<Glass testID="g" kind="chrome" />);
    const style = StyleSheet.flatten(screen.getByTestId('g').props.style);
    expect(style.boxShadow).toEqual([
      { offsetX: 0, offsetY: 8, blurRadius: 26, color: palette('noor', false).glassShadow?.color },
    ]);
    // The legacy shadow props make iOS recompute the shadow from the blurred contents every frame.
    for (const legacy of ['shadowColor', 'shadowRadius', 'shadowOffset', 'shadowOpacity', 'elevation']) {
      expect(style).not.toHaveProperty(legacy);
    }
  });

  it('gives a card the same edge, radius and shadow as chrome', async () => {
    await act(async () => {
      useThemeSettings.setState({ appearance: 'light' });
    });
    await render(<Glass testID="g" radius={14} />);
    const style = StyleSheet.flatten(screen.getByTestId('g').props.style);
    const light = palette('noor', false);
    expect(style).toMatchObject({ borderRadius: 14, borderWidth: 1, borderColor: light.glassEdge });
    expect(style.boxShadow).toEqual([
      { offsetX: 0, offsetY: 8, blurRadius: 26, color: light.glassShadow?.color },
    ]);
  });

  it('remounts the blur when the theme switches, so iOS picks up the new material', async () => {
    blurMounts.length = 0;
    await render(<Glass testID="g" kind="chrome" />);
    expect(screen.getByTestId('g-blur').props.tint).toBe('systemChromeMaterialDark');
    await act(async () => {
      useThemeSettings.setState({ appearance: 'light' });
    });
    expect(screen.getByTestId('g-blur').props.tint).toBe('systemChromeMaterialLight');
    // A fresh native view, not the old one with a changed prop.
    expect(blurMounts).toEqual(['systemChromeMaterialDark', 'systemChromeMaterialLight']);
  });

  it('casts no shadow in dark mode', async () => {
    await render(<Glass testID="g" />);
    expect(StyleSheet.flatten(screen.getByTestId('g').props.style).boxShadow).toBeUndefined();
  });
});

describe('Glass with Liquid Glass', () => {
  afterEach(() => jest.mocked(isLiquidGlassAvailable).mockReturnValue(false));

  it('chrome glass uses the system GlassView when Liquid Glass is available', async () => {
    jest.mocked(isLiquidGlassAvailable).mockReturnValue(true);
    await render(<Glass testID="g" kind="chrome" />);
    expect(screen.getByTestId('glass-view')).toBeTruthy();
    expect(screen.queryByTestId('g-blur')).toBeNull();
  });

  it('card glass never uses GlassView', async () => {
    jest.mocked(isLiquidGlassAvailable).mockReturnValue(true);
    await render(<Glass testID="g" kind="card" />);
    expect(screen.queryByTestId('glass-view')).toBeNull();
  });

  it('chrome glass falls back to the blur when glass is reduced', async () => {
    jest.mocked(isLiquidGlassAvailable).mockReturnValue(true);
    await act(async () => {
      useThemeSettings.setState({ reduceGlass: true });
    });
    await render(<Glass testID="g" kind="chrome" />);
    expect(screen.queryByTestId('glass-view')).toBeNull();
    expect(screen.queryByTestId('g-blur')).toBeNull();
    expect(screen.getByTestId('g')).toHaveStyle({ backgroundColor: palette('noor', true).surface });
    await act(async () => {
      useThemeSettings.setState({ reduceGlass: false });
    });
  });
});

describe('Shimmer', () => {
  it('labels the list once, not per row', async () => {
    await render(<ShimmerList rows={4} />);
    expect(screen.getAllByLabelText('Loading')).toHaveLength(1);
  });

  it('renders a single block', async () => {
    await render(<Shimmer width={100} height={12} radius={6} testID="s" />);
    expect(screen.getByTestId('s')).toBeTruthy();
  });

  it('stops the loop when the app goes to background', async () => {
    let onChange: (s: 'active' | 'background') => void = () => {};
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, cb) => {
      onChange = cb as typeof onChange;
      return { remove: jest.fn() };
    });
    const state = AppState as { currentState: string };
    const original = state.currentState;
    state.currentState = 'active';
    const cancel = jest.mocked(cancelAnimation);
    const repeat = jest.mocked(withRepeat);
    repeat.mockClear();
    await render(<Shimmer width={100} height={12} />);
    const starts = repeat.mock.calls.length;
    expect(starts).toBeGreaterThan(0);
    cancel.mockClear();
    await act(async () => onChange('background'));
    expect(cancel).toHaveBeenCalled();
    expect(repeat.mock.calls.length).toBe(starts);
    await act(async () => onChange('active'));
    expect(repeat.mock.calls.length).toBeGreaterThan(starts);
    state.currentState = original;
  });

  it('renders no sweep under Reduce Motion', async () => {
    await render(<Shimmer width={100} height={12} testID="s" />);
    expect(screen.getByTestId('s-sweep')).toBeTruthy();
    mockA11y(true, false);
    await screen.unmount();
    await render(<Shimmer width={100} height={12} testID="s" />);
    await waitFor(() => expect(screen.queryByTestId('s-sweep')).toBeNull());
  });
});
