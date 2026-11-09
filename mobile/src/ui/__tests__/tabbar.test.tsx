import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { fireEvent, render } from '@testing-library/react-native';
import { router } from 'expo-router';
import { haptics } from '../../haptics';
import { onScrollWorklet, resetTabBar, tabBarTuck, useTabBar } from '../../state/tabBar';
import { withTiming } from 'react-native-reanimated';
import { useA11y } from '../a11y';
import { TabBar } from '../TabBar';

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual('react-native-reanimated');
  return { __esModule: true, ...actual, default: actual.default, withTiming: jest.fn(actual.withTiming) };
});
jest.mock('../a11y', () => ({ useA11y: jest.fn(() => ({ reduceMotion: false, reduceTransparency: false })), useGlassOn: () => true }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

const names = ['today', 'read', 'memorize', 'family'];

function props(index = 0): BottomTabBarProps {
  const emit = jest.fn(() => ({ defaultPrevented: false }));
  return {
    state: { index, routes: names.map((name) => ({ key: `${name}-k`, name })) },
    descriptors: {},
    emitter: { emit },
    navigateToTab: jest.fn(),
    insets: { top: 0, bottom: 20, left: 0, right: 0 },
  } as unknown as BottomTabBarProps;
}

beforeEach(() => {
  resetTabBar();
  jest.clearAllMocks();
});

describe('useTabBar', () => {
  it('tucks after scrolling down past 60 and expands on scrolling up',  () => {
    const { onScroll } = useTabBar.getState();
    onScroll(0);
    onScroll(200);
    expect(useTabBar.getState().tucked).toBe(true);
    onScroll(150);
    expect(useTabBar.getState().tucked).toBe(false);
  });

  it('ignores small movements and expands at the top',  () => {
    const { onScroll } = useTabBar.getState();
    onScroll(70);
    expect(useTabBar.getState().tucked).toBe(true);
    onScroll(60);
    expect(useTabBar.getState().tucked).toBe(true);
    onScroll(0);
    expect(useTabBar.getState().tucked).toBe(false);
    onScroll(50);
    expect(useTabBar.getState().tucked).toBe(false);
  });
});

describe('onScrollWorklet', () => {
  it('moves tabBarTuck on the UI thread and tells React only when it flips', async () => {
    const renders = jest.fn();
    const unsub = useTabBar.subscribe(renders);
    onScrollWorklet(0);
    onScrollWorklet(30);
    await Promise.resolve();
    expect(tabBarTuck.value).toBe(0);
    expect(renders).not.toHaveBeenCalled();
    for (const y of [100, 140, 180]) onScrollWorklet(y);
    expect(tabBarTuck.value).toBe(1);
    await Promise.resolve();
    expect(useTabBar.getState().tucked).toBe(true);
    expect(renders).toHaveBeenCalledTimes(1);
    onScrollWorklet(120);
    expect(tabBarTuck.value).toBe(0);
    await Promise.resolve();
    expect(useTabBar.getState().tucked).toBe(false);
    expect(useTabBar.getState().tuckProgress).toBe(tabBarTuck);
    unsub();
  });

  it('ignores a tuck that lands after expand()', async () => {
    onScrollWorklet(200); // queues setTucked(true) for the JS thread
    useTabBar.getState().expand();
    await Promise.resolve();
    await Promise.resolve();
    expect(tabBarTuck.value).toBe(0);
    expect(useTabBar.getState().tucked).toBe(false);
  });

  it('expand() opens the UI-thread state too', () => {
    onScrollWorklet(200);
    expect(tabBarTuck.value).toBe(1);
    useTabBar.getState().expand();
    expect(tabBarTuck.value).toBe(0);
  });
});

describe('TabBar', () => {
  it('shows four tabs when expanded and navigates with a haptic', async () => {
    const p = props(0);
    const { getByText, getByTestId } = await render(<TabBar {...p} continuePath={null} />);
    for (const label of ['Today', 'Read', 'Memorize', 'Family']) expect(getByText(label)).toBeTruthy();
    await fireEvent.press(getByTestId('tab-read'));
    expect(p.navigateToTab).toHaveBeenCalledWith('read-k');
    expect(haptics.select).toHaveBeenCalled();
  });

  it('shows only the current tab and the continue button when tucked, and expands on pill tap', async () => {
    useTabBar.setState({ tucked: true, anchor: 200 });
    const { getByText, queryByText, getByTestId } = await render(<TabBar {...props(1)} continuePath="/reader/2" />);
    expect(getByText('Read')).toBeTruthy();
    expect(queryByText('Today')).toBeNull();
    await fireEvent.press(getByTestId('continue-button'));
    expect(router.push).toHaveBeenCalledWith('/reader/2');
    await fireEvent.press(getByTestId('tab-pill'));
    expect(useTabBar.getState().tucked).toBe(false);
  });

  it('hides the continue button without a saved position', async () => {
    useTabBar.setState({ tucked: true, anchor: 200 });
    const { queryByTestId } = await render(<TabBar {...props(0)} continuePath={null} />);
    expect(queryByTestId('continue-button')).toBeNull();
  });

  it('caps label scaling at 1.3', async () => {
    const { getByText } = await render(<TabBar {...props(0)} continuePath={null} />);
    expect(getByText('Today').props.maxFontSizeMultiplier).toBe(1.3);
  });

  it('fades over 200 ms under Reduce Motion', async () => {
    (useA11y as jest.Mock).mockReturnValue({ reduceMotion: true, reduceTransparency: false });
    useTabBar.setState({ tucked: true, anchor: 200 });
    await render(<TabBar {...props(0)} continuePath={null} />);
    expect(withTiming).toHaveBeenCalledWith(1, { duration: 200 });
    (useA11y as jest.Mock).mockReturnValue({ reduceMotion: false, reduceTransparency: false });
  });
});
