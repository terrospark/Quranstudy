import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { AccessibilityInfo, Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { FloatingTabBar } from '../FloatingTabBar';
import { TAB_COUNT, TAB_ITEMS } from '../tabItems';
import {
  capsuleShift,
  capsuleWidth,
  IDLE_TRACK,
  setTabBarCollapsed,
  tabWidth,
  trackDrag,
  trackEnd,
  trackScroll,
  useTabBar,
  type ScrollTrack,
} from '../tabBarCollapse';

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));
jest.mock('../../../theme/theme', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { palette } = require('../../../theme/palettes');
  return { useJariya: () => palette('paper', false) };
});
jest.mock('../../a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const scrollAll = (from: ScrollTrack, ys: number[]) => ys.reduce(trackScroll, from);

describe('following a scroll', () => {
  it('folds after a drag down and comes back after a drag up', () => {
    const down = scrollAll(trackDrag(), [100, 110, 130]);
    expect(down.collapsed).toBe(true);
    expect(scrollAll(down, [120]).collapsed).toBe(true);
    expect(scrollAll(down, [120, 100]).collapsed).toBe(false);
  });

  it('ignores a small wobble', () => {
    expect(scrollAll(trackDrag(), [100, 115, 105, 118, 104]).collapsed).toBeNull();
  });

  it('is whole at the top, however the page got there', () => {
    expect(trackScroll(IDLE_TRACK, 0).collapsed).toBe(false);
    expect(scrollAll(trackDrag(), [100, 200, 5]).collapsed).toBe(false);
  });

  it('ignores a page that moves by itself', () => {
    expect(scrollAll(IDLE_TRACK, [100, 200, 300]).collapsed).toBeNull();
    expect(scrollAll(trackEnd(trackDrag()), [100, 200, 300]).collapsed).toBeNull();
  });

  it('settles again on a new drag, as another tab may have changed the bar', () => {
    expect(trackDrag().collapsed).toBeNull();
  });
});

describe('the capsule', () => {
  it.each([320, 360, 390, 430, 700])('holds the middle of every tab at %i wide', (width) => {
    const bar = width - 32;
    const inner = capsuleWidth(bar, TAB_COUNT) - 2;
    for (let i = 0; i < TAB_COUNT; i++) {
      const centre = 8 + (i + 0.5) * tabWidth(bar, TAB_COUNT) - capsuleShift(bar, TAB_COUNT, i);
      expect(centre).toBeCloseTo(inner / 2);
    }
    expect(inner + 2).toBeLessThanOrEqual(bar / 2);
  });
});

describe('the bar on Android', () => {
  const os = Platform.OS;
  const names = [...TAB_ITEMS.map((t) => t.name), 'search'];
  const props = (index: number) => ({
    state: { index, routes: names.map((name) => ({ key: `${name}-k`, name })) },
    emitter: { emit: jest.fn(() => ({ defaultPrevented: false })) },
    navigateToTab: jest.fn(),
    insets: { top: 0, bottom: 20, left: 0, right: 0 },
    descriptors: {},
  });
  const bar = (p: ReturnType<typeof props>) => <FloatingTabBar {...(p as unknown as BottomTabBarProps)} />;
  let reader: (on: boolean) => void = () => undefined;

  beforeEach(() => {
    Platform.OS = 'android';
    mockWidth = 390;
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((event: string, listener: (on: boolean) => void) => {
      if (event === 'screenReaderChanged') reader = listener;
      return { remove: jest.fn() };
    }) as never);
  });
  afterEach(async () => {
    await act(async () => reader(false));
    await act(async () => setTabBarCollapsed(false));
    Platform.OS = os;
    jest.restoreAllMocks();
  });

  it('opens again on a tap, without changing tab', async () => {
    const p = props(1);
    await render(bar(p));
    await act(async () => setTabBarCollapsed(true));
    await fireEvent.press(screen.getByTestId('floating-tab-read'));
    expect(useTabBar.getState().collapsed).toBe(false);
    expect(p.navigateToTab).not.toHaveBeenCalled();
    expect(p.emitter.emit).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('floating-tab-learn'));
    expect(p.navigateToTab).toHaveBeenCalledWith('learn-k');
  });

  it('is whole on a new tab', async () => {
    const view = await render(bar(props(1)));
    await act(async () => setTabBarCollapsed(true));
    await view.rerender(bar(props(2)));
    expect(useTabBar.getState().collapsed).toBe(false);
  });

  it('stays whole while a screen reader is on', async () => {
    await render(bar(props(1)));
    await act(async () => setTabBarCollapsed(true));
    await act(async () => reader(true));
    expect(useTabBar.getState().collapsed).toBe(false);
    await act(async () => setTabBarCollapsed(true));
    expect(useTabBar.getState().collapsed).toBe(false);
  });

  it('never folds on a tablet or an iPhone', async () => {
    mockWidth = 800;
    const view = await render(bar(props(0)));
    expect(screen.queryByTestId('floating-tab-frame')).toBeNull();
    await view.unmount();
    mockWidth = 390;
    Platform.OS = 'ios';
    await render(bar(props(0)));
    expect(screen.queryByTestId('floating-tab-frame')).toBeNull();
  });
});
