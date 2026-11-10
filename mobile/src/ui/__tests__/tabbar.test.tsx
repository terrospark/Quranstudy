import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { haptics } from '../../haptics';
import { useReaderPosition } from '../../state/readerPosition';
import { onScrollWorklet, resetTabBar, tabBarTuck, useTabBar } from '../../state/tabBar';
import { getAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useA11y } from '../a11y';
import { BAR_HEIGHT, BAR_PAD, TUCKED_HEIGHT, barRow, tabBarLayout, tabsInner } from '../sand/tabBarLayout';
import { palette } from '../../theme/palettes';
import { TabBar } from '../TabBar';

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 3, fontScale: 1 }),
}));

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

// 'family' is a leftover route the bar does not know: it must be skipped, not crash.
const names = ['today', 'read', 'memorize', 'settings', 'family'];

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
  mockWidth = 390;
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

const animated = (testID: string) =>
  (getAnimatedStyle as unknown as (e: unknown) => Record<string, number>)(screen.getByTestId(testID));

describe('TabBar', () => {
  it('shows Today, Read, Practice and Settings with the active tab marked selected', async () => {
    await render(<TabBar {...props(2)} />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.props.accessibilityLabel)).toEqual(['Today', 'Read', 'Practice', 'Settings']);
    expect(screen.getByRole('tab', { name: 'Practice' }).props.accessibilityState).toEqual({ selected: true });
    for (const name of ['Today', 'Read', 'Settings']) {
      expect(screen.getByRole('tab', { name }).props.accessibilityState).toEqual({ selected: false });
    }
    expect(screen.queryByText('Memorize')).toBeNull();
    expect(screen.queryByText('Family')).toBeNull();
    expect(screen.getByTestId('tab-capsule')).toBeTruthy();
  });

  it('is icon-only under 400 wide and labels the active tab from 400 up', async () => {
    mockWidth = 390;
    const { unmount } = await render(<TabBar {...props(1)} />);
    expect(screen.queryByText('Read')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Read' })).toBeTruthy();
    await unmount();
    mockWidth = 400;
    await render(<TabBar {...props(1)} />);
    expect(screen.getByText('Read')).toBeTruthy();
    expect(screen.queryByText('Today')).toBeNull();
  });

  it('pressing a tab navigates; pressing the active tab does not re-navigate', async () => {
    const p = props(0);
    await render(<TabBar {...p} />);
    await fireEvent.press(screen.getByTestId('tab-read'));
    expect(p.emitter.emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'read-k', canPreventDefault: true });
    expect(p.navigateToTab).toHaveBeenCalledWith('read-k');
    expect(haptics.select).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('tab-today'));
    expect(p.navigateToTab).toHaveBeenCalledTimes(1);
    expect(haptics.select).toHaveBeenCalledTimes(1);
  });

  it('does not navigate when a listener prevents the press', async () => {
    const p = props(0);
    (p.emitter.emit as jest.Mock).mockReturnValue({ defaultPrevented: true });
    await render(<TabBar {...p} />);
    await fireEvent.press(screen.getByTestId('tab-settings'));
    expect(p.navigateToTab).not.toHaveBeenCalled();
  });

  it('the search control pushes /search and is labelled Search', async () => {
    await render(<TabBar {...props(0)} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Search' }));
    expect(router.push).toHaveBeenCalledWith('/search');
  });

  it('fits at 320, 375 and 390 wide without overlap', async () => {
    for (const width of [320, 375, 390]) {
      const { tabs, search, searchCollapsed } = tabBarLayout(width);
      expect(searchCollapsed).toBe(true);
      expect(search.w).toBe(52);
      // Disjoint, tabs first, both at least 8 pt inside the window.
      expect(tabs.x).toBeGreaterThanOrEqual(8);
      expect(tabs.x + tabs.w).toBeLessThan(search.x);
      expect(search.x + search.w).toBeLessThanOrEqual(width - 8);
      // Four icon targets of at least 44 pt each fit in the pill.
      expect(tabsInner(tabs.w) / 4).toBeGreaterThanOrEqual(44);

      mockWidth = width;
      const { unmount } = await render(<TabBar {...props(0)} />);
      expect(screen.getAllByRole('tab')).toHaveLength(4);
      expect(screen.getByRole('button', { name: 'Search' })).toBeTruthy();
      expect(screen.queryByText('Search')).toBeNull(); // collapsed to the round icon
      await unmount();
    }
  });

  it('keeps the tab slots at least 44 high, and the tucked row no taller than the open one', () => {
    expect(BAR_HEIGHT - 2 * BAR_PAD - 2).toBeGreaterThanOrEqual(44);
    expect(TUCKED_HEIGHT).toBeLessThanOrEqual(BAR_HEIGHT);
    for (const width of [320, 375, 390, 430, 480, 768, 1024, 1194]) {
      expect(barRow(width, true).height).toBeLessThanOrEqual(barRow(width, false).height);
    }
  });

  it('shows the Search pill from 480 wide, and centres a 340 + 170 group on iPad', async () => {
    expect(tabBarLayout(479).searchCollapsed).toBe(true);
    const wide = tabBarLayout(480);
    expect(wide.searchCollapsed).toBe(false);
    expect(wide.tabs.x + wide.tabs.w).toBeLessThan(wide.search.x);
    expect(wide.search.x + wide.search.w).toBeLessThanOrEqual(480 - 8);
    const pad = tabBarLayout(1194);
    expect(pad.tabs.w).toBe(340);
    expect(pad.search.w).toBe(170);
    const left = pad.tabs.x;
    const right = 1194 - (pad.search.x + pad.search.w);
    expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
    mockWidth = 1194;
    await render(<TabBar {...props(0)} />);
    expect(screen.getByText('Search')).toBeTruthy();
  });

  it('rings the active capsule in goldText, and every slot reserves the 1 pt ring', async () => {
    await render(<TabBar {...props(1)} />);
    const j = palette('sand', false);
    const cap = StyleSheet.flatten(screen.getByTestId('tab-capsule').props.style);
    expect(cap.borderWidth).toBeGreaterThanOrEqual(1);
    expect(cap.borderColor).toBe(j.goldText);
    for (const tab of screen.getAllByRole('tab')) {
      const st = StyleSheet.flatten(tab.props.style);
      expect(st.borderWidth).toBe(1);
      expect(st.borderColor).toBe('transparent');
    }
  });

  it.each([480, 1194])('the search control matches the row height open and tucked (%i wide)', async (width) => {
    mockWidth = width;
    for (const tucked of [false, true]) {
      useTabBar.setState({ tucked, anchor: tucked ? 200 : 0 });
      const { unmount } = await render(<TabBar {...props(0)} />);
      const row = barRow(width, tucked);
      const h = StyleSheet.flatten(screen.getByTestId('search-pill').props.style).height;
      expect(h).toBe(row.search.h);
      expect(row.height).toBe(tucked ? TUCKED_HEIGHT : BAR_HEIGHT);
      expect(row.search.h).toBeLessThanOrEqual(row.height);
      expect(row.tabs.h).toBeLessThanOrEqual(row.height);
      await unmount();
    }
  });

  it('places the capsule on the active tab at first layout without sliding', async () => {
    jest.useFakeTimers();
    await render(<TabBar {...props(3)} />);
    const st = animated('tab-capsule');
    const inner = tabsInner(tabBarLayout(390).tabs.w);
    expect(st.left).toBeCloseTo(BAR_PAD + (3 * inner) / 4, 5);
    expect(st.width).toBeCloseTo(inner / 4, 5);
    expect(withTiming).not.toHaveBeenCalledWith(expect.anything(), { duration: 200 });
    jest.useRealTimers();
  });

  it('the capsule slides over 200 ms between tabs', async () => {
    jest.useFakeTimers();
    const view = await render(<TabBar {...props(0)} />);
    await view.rerender(<TabBar {...props(2)} />);
    expect(withTiming).toHaveBeenCalledWith(expect.any(Number), { duration: 200 });
    const inner = tabsInner(tabBarLayout(390).tabs.w);
    await act(async () => {
      jest.advanceTimersByTime(16);
    });
    expect(animated('tab-capsule').left).toBeLessThan(BAR_PAD + (2 * inner) / 4 - 1); // still sliding
    await act(async () => {
      jest.advanceTimersByTime(400);
    });
    expect(animated('tab-capsule').left).toBeCloseTo(BAR_PAD + (2 * inner) / 4, 3);
    jest.useRealTimers();
  });

  it('the capsule moves directly under Reduce Motion', async () => {
    (useA11y as jest.Mock).mockReturnValue({ reduceMotion: true, reduceTransparency: false });
    jest.useFakeTimers();
    const view = await render(<TabBar {...props(0)} />);
    await view.rerender(<TabBar {...props(2)} />);
    // One frame: a 200 ms slide would still be near the start.
    await act(async () => {
      jest.advanceTimersByTime(16);
    });
    const inner = tabsInner(tabBarLayout(390).tabs.w);
    expect(animated('tab-capsule').left).toBeCloseTo(BAR_PAD + (2 * inner) / 4, 5);
    // The only timing under Reduce Motion is the bar's own fade to opacity 1.
    expect((withTiming as jest.Mock).mock.calls.filter(([to]) => to !== 1)).toEqual([]);
    jest.useRealTimers();
    (useA11y as jest.Mock).mockReturnValue({ reduceMotion: false, reduceTransparency: false });
  });

  it('still tucks away on scroll and returns', async () => {
    await render(<TabBar {...props(1)} />);
    expect(screen.getAllByRole('tab')).toHaveLength(4);
    await act(async () => {
      const { onScroll } = useTabBar.getState();
      onScroll(0);
      onScroll(200);
    });
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.getByTestId('tab-pill')).toBeTruthy();
    await act(async () => {
      useTabBar.getState().onScroll(100);
    });
    expect(screen.getAllByRole('tab')).toHaveLength(4);
  });

  it('shows only the current tab and the search button when tucked, and expands on pill tap', async () => {
    useTabBar.setState({ tucked: true, anchor: 200 });
    await render(<TabBar {...props(2)} />);
    expect(screen.getByText('Practice')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Practice, show tab bar' })).toBeTruthy();
    expect(screen.queryByText('Today')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Search' }));
    expect(router.push).toHaveBeenCalledWith('/search');
    await fireEvent.press(screen.getByTestId('tab-pill'));
    expect(useTabBar.getState().tucked).toBe(false);
  });

  it('has no continue button, even with a saved reader position', async () => {
    useReaderPosition.setState({ lastReaderPath: '/reader/2' } as never);
    useTabBar.setState({ tucked: true, anchor: 200 });
    await render(<TabBar {...props(0)} />);
    expect(screen.queryByTestId('continue-button')).toBeNull();
    expect(screen.queryByLabelText('Continue reading')).toBeNull();
  });

  it('caps label scaling at 1.3', async () => {
    mockWidth = 1194;
    await render(<TabBar {...props(0)} />);
    expect(screen.getByText('Today').props.maxFontSizeMultiplier).toBe(1.3);
    expect(screen.getByText('Search').props.maxFontSizeMultiplier).toBe(1.3);
  });

  it('fades over 200 ms under Reduce Motion', async () => {
    (useA11y as jest.Mock).mockReturnValue({ reduceMotion: true, reduceTransparency: false });
    useTabBar.setState({ tucked: true, anchor: 200 });
    await render(<TabBar {...props(0)} />);
    expect(withTiming).toHaveBeenCalledWith(1, { duration: 200 });
    (useA11y as jest.Mock).mockReturnValue({ reduceMotion: false, reduceTransparency: false });
  });
});
