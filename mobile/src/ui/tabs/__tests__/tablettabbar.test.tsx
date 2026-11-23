import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { Platform, StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { contrast } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';
import { TabletTabBar } from '../TabletTabBar';
import { SEARCH_TAB, TAB_ITEMS, TABLET_BAR_GAP, TABLET_BAR_HEIGHT } from '../tabItems';

let mockDark = false;
jest.mock('../../../theme/theme', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { palette: pal } = require('../../../theme/palettes');
  return { useJariya: () => pal('paper', mockDark) };
});
jest.mock('../../a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const NAMES: string[] = [...TAB_ITEMS.map((t) => t.name), SEARCH_TAB.name];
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
    expect(tabs).toHaveLength(TAB_ITEMS.length + 1);
    expect(tabs.map((t) => t.props.accessibilityLabel)).toEqual([...TAB_ITEMS.map((t) => t.label), SEARCH_TAB.label]);
    expect(tabs.map((t) => t.props.accessibilityState.selected)).toEqual(TAB_ITEMS.map((_, i) => i === 1).concat(false));

    await fireEvent.press(screen.getByRole('tab', { name: 'Practice' }));
    expect(p.emitter.emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'memorize-k', canPreventDefault: true });
    expect(p.navigateToTab).toHaveBeenCalledWith('memorize-k');

    // The focused tab emits (so a stack can pop to top) but does not navigate again.
    p.navigateToTab.mockClear();
    await fireEvent.press(screen.getByRole('tab', { name: 'Surahs' }));
    expect(p.emitter.emit).toHaveBeenLastCalledWith({ type: 'tabPress', target: 'read-k', canPreventDefault: true });
    expect(p.navigateToTab).not.toHaveBeenCalled();
  });

  it('respects a prevented tabPress', async () => {
    const p = props(0, true);
    await render(bar(p));
    await fireEvent.press(screen.getByRole('tab', { name: 'Practice' }));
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
      const j = palette('paper', dark);
      await render(bar(props(0)));
      const root = screen.getByTestId('tablet-tab-bar');
      expect(StyleSheet.flatten(root.props.style).bottom).toBe(insets.bottom + TABLET_BAR_GAP);
      expect(StyleSheet.flatten(screen.getByTestId('tablet-tab-pill').props.style).minHeight).toBe(TABLET_BAR_HEIGHT);
      // Like the phone's bar: the selected tab sits on a tabActive capsule in tabActiveInk (4.5:1);
      // unselected labels are muted (3:1 as UI) on the solid glass surface.
      expect(contrast(j.tabActiveInk, j.tabActive)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(j.muted, j.surface)).toBeGreaterThanOrEqual(3);
      const selected = screen.getByText('Today');
      expect(StyleSheet.flatten(selected.props.style).color).toBe(j.tabActiveInk);
      expect(StyleSheet.flatten(screen.getByText('Surahs').props.style).color).toBe(j.muted);
      const indicators = screen.getAllByTestId('tab-indicator');
      expect(indicators).toHaveLength(1);
      expect(StyleSheet.flatten(indicators[0].props.style).backgroundColor).toBe(j.tabActive);
      await screen.unmount();
    }
  });

  it('lays the tabs out like the phone bar: equal widths, a search circle the bar height', async () => {
    await render(bar(props(0)));
    for (const t of screen.getAllByRole('tab').slice(0, TAB_ITEMS.length)) expect(StyleSheet.flatten(t.props.style).flex).toBe(1);
    const search = StyleSheet.flatten(screen.getByTestId('tablet-tab-search').props.style);
    expect(search.width).toBe(TABLET_BAR_HEIGHT);
    expect(search.height).toBe(TABLET_BAR_HEIGHT);
    expect(TABLET_BAR_HEIGHT).toBe(56);
    // Spans the window inside the page margin, as the phone bar spans the phone.
    const row = StyleSheet.flatten(screen.getByTestId('tablet-tab-row').props.style);
    expect(row.width).toBe('100%');
    expect(row.maxWidth).toBeUndefined();
  });

  it('falls back to the SVG icons off iOS', async () => {
    Platform.OS = 'android';
    await render(bar(props(0)));
    expect(screen.queryByTestId(`symbol-${TAB_ITEMS[0].sfSelected}`)).toBeNull();
    expect(screen.getAllByRole('tab')).toHaveLength(TAB_ITEMS.length + 1);
  });
});
