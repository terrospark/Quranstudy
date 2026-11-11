import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { Platform, StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { contrast } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';
import { TabletTabBar } from '../TabletTabBar';
import { TAB_ITEMS, TABLET_BAR_GAP, TABLET_BAR_HEIGHT } from '../tabItems';

let mockDark = false;
jest.mock('../../../theme/theme', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { palette: pal } = require('../../../theme/palettes');
  return { useJariya: () => pal('sand', mockDark) };
});
jest.mock('../../a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const NAMES = ['today', 'read', 'memorize', 'settings', 'search'] as const;
const insets = { top: 0, bottom: 20, left: 0, right: 0 };

function props(index: number, prevented = false) {
  const emitter = { emit: jest.fn(() => ({ defaultPrevented: prevented })) };
  const navigateToTab = jest.fn();
  const state = { index, routes: NAMES.map((name) => ({ key: `${name}-k`, name })) };
  return { state, emitter, navigateToTab, insets, descriptors: {} };
}

const bar = (p: ReturnType<typeof props>) => <TabletTabBar {...(p as unknown as BottomTabBarProps)} />;

beforeEach(() => {
  mockDark = false;
  Platform.OS = 'ios';
});

describe('TabletTabBar', () => {
  it('draws four tabs and a search tab, marks the current one selected, and navigates on press', async () => {
    const p = props(1);
    await render(bar(p));
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(5);
    expect(tabs.map((t) => t.props.accessibilityLabel)).toEqual(['Today', 'Read', 'Practice', 'Settings', 'Search']);
    expect(tabs.map((t) => t.props.accessibilityState.selected)).toEqual([false, true, false, false, false]);

    await fireEvent.press(screen.getByRole('tab', { name: 'Practice' }));
    expect(p.emitter.emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'memorize-k', canPreventDefault: true });
    expect(p.navigateToTab).toHaveBeenCalledWith('memorize-k');

    // The focused tab emits (so a stack can pop to top) but does not navigate again.
    p.navigateToTab.mockClear();
    await fireEvent.press(screen.getByRole('tab', { name: 'Read' }));
    expect(p.emitter.emit).toHaveBeenLastCalledWith({ type: 'tabPress', target: 'read-k', canPreventDefault: true });
    expect(p.navigateToTab).not.toHaveBeenCalled();
  });

  it('respects a prevented tabPress', async () => {
    const p = props(0, true);
    await render(bar(p));
    await fireEvent.press(screen.getByRole('tab', { name: 'Settings' }));
    expect(p.navigateToTab).not.toHaveBeenCalled();
  });

  it('uses the filled SF Symbol for the selected tab and the outline for the rest', async () => {
    await render(bar(props(1)));
    expect(screen.getByTestId(`symbol-${TAB_ITEMS[1].sfSelected}`)).toBeTruthy();
    expect(screen.getByTestId(`symbol-${TAB_ITEMS[0].sf}`)).toBeTruthy();
    expect(screen.queryByTestId(`symbol-${TAB_ITEMS[0].sfSelected}`)).toBeNull();
    expect(screen.getByTestId('symbol-magnifyingglass')).toBeTruthy();
  });

  it('sits above the bottom inset, is the bar height, and keeps contrast in both modes', async () => {
    for (const dark of [false, true]) {
      mockDark = dark;
      const j = palette('sand', dark);
      await render(bar(props(0)));
      const root = screen.getByTestId('tablet-tab-bar');
      expect(StyleSheet.flatten(root.props.style).bottom).toBe(insets.bottom + TABLET_BAR_GAP);
      expect(StyleSheet.flatten(screen.getByTestId('tablet-tab-pill').props.style).height).toBe(TABLET_BAR_HEIGHT);
      // Labels: selected in ink (text, 4.5:1); unselected in muted (3:1 as UI) on the solid glass surface.
      expect(contrast(j.ink, j.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(j.muted, j.surface)).toBeGreaterThanOrEqual(3);
      const selected = screen.getByText('Today');
      expect(StyleSheet.flatten(selected.props.style).color).toBe(j.ink);
      expect(StyleSheet.flatten(screen.getByText('Read').props.style).color).toBe(j.muted);
      await screen.unmount();
    }
  });

  it('falls back to the SVG icons off iOS', async () => {
    Platform.OS = 'android';
    await render(bar(props(0)));
    expect(screen.queryByTestId(`symbol-${TAB_ITEMS[0].sfSelected}`)).toBeNull();
    expect(screen.getAllByRole('tab')).toHaveLength(5);
  });
});
