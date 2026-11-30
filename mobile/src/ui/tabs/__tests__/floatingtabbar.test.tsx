import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { Platform, StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { contrast } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';
import { FloatingTabBar } from '../FloatingTabBar';
import { HIDDEN_TABS, TAB_ITEMS, FLOATING_BAR_GAP, FLOATING_BAR_HEIGHT } from '../tabItems';
import { MAX_FONT_SCALE } from '../../../theme/type';

let mockDark = false;
let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));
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

// The navigator still holds the hidden routes; the bar must not draw them.
const NAMES: string[] = [...TAB_ITEMS.map((t) => t.name), ...HIDDEN_TABS];
const insets = { top: 0, bottom: 20, left: 0, right: 0 };

function props(index: number, prevented = false) {
  const emitter = { emit: jest.fn(() => ({ defaultPrevented: prevented })) };
  const navigateToTab = jest.fn();
  const state = { index, routes: NAMES.map((name) => ({ key: `${name}-k`, name })) };
  return { state, emitter, navigateToTab, insets, descriptors: {} };
}

const bar = (p: ReturnType<typeof props>) => <FloatingTabBar {...(p as unknown as BottomTabBarProps)} />;

beforeEach(() => {
  mockDark = false;
  mockWidth = 390;
  Platform.OS = 'ios';
});

describe('FloatingTabBar', () => {
  it('draws four tabs and no search button when search is hidden', async () => {
    expect(HIDDEN_TABS).toContain('search');
    await render(bar(props(0)));
    expect(screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel)).toEqual(['Today', 'Read', 'Learn', 'Memorize']);
    expect(screen.queryByTestId('floating-tab-search')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('marks the current tab selected for assistive tech', async () => {
    await render(bar(props(2)));
    // The row is a tab list but not one element: each tab stays reachable on its own.
    const row = screen.getByTestId('floating-tab-row');
    expect(row.props.accessibilityRole).toBe('tablist');
    expect(row.props.accessible).toBeUndefined();
    expect(screen.getAllByRole('tab').map((t) => t.props.accessibilityState.selected)).toEqual([false, false, true, false]);
  });

  it('keeps each label on one line at font scale 2 on a 320 pt screen', async () => {
    mockWidth = 320;
    await render(bar(props(0)));
    for (const t of TAB_ITEMS) {
      const label = screen.getByText(t.label);
      // One line, growth capped, and the type shrinks before a long label is cut.
      expect(label.props.numberOfLines).toBe(1);
      expect(label.props.maxFontSizeMultiplier).toBeLessThanOrEqual(MAX_FONT_SCALE);
      expect(label.props.adjustsFontSizeToFit).toBe(true);
      expect(label.props.minimumFontScale).toBeLessThan(1);
    }
    // Equal shares that may shrink below a label's natural width, so four always fit.
    for (const t of screen.getAllByRole('tab')) {
      expect(StyleSheet.flatten(t.props.style)).toMatchObject({ flex: 1, minWidth: 0 });
    }
    // The phone's page margin, not the tablet's.
    expect(StyleSheet.flatten(screen.getByTestId('floating-tab-bar').props.style).paddingHorizontal).toBe(16);
  });

  it('stays the height screens reserve for it, however large the text setting', async () => {
    await render(bar(props(0)));
    const pill = StyleSheet.flatten(screen.getByTestId('floating-tab-pill').props.style);
    expect(pill.height).toBe(FLOATING_BAR_HEIGHT);
    for (const t of TAB_ITEMS) {
      const label = screen.getByText(t.label);
      const size = StyleSheet.flatten(label.props.style).fontSize * label.props.maxFontSizeMultiplier;
      // icon 22 + gap 3 + one line of label (1.3 line box) + 8 padding, inside the 52 capsule
      expect(22 + 3 + Math.ceil(size * 1.3) + 8).toBeLessThanOrEqual(52);
    }
  });

  it('mirrors tab order in a right-to-left interface', async () => {
    await render(bar(props(0)));
    // 'row' follows the interface direction; nothing on the capsule is pinned to a physical side.
    expect(StyleSheet.flatten(screen.getByTestId('floating-tab-pill').props.style).flexDirection).toBe('row');
    for (const id of ['floating-tab-pill', 'tab-indicator']) {
      const s = StyleSheet.flatten(screen.getByTestId(id).props.style);
      for (const k of ['left', 'right', 'marginLeft', 'marginRight', 'paddingLeft', 'paddingRight']) {
        expect(s).not.toHaveProperty(k);
      }
    }
    expect(StyleSheet.flatten(screen.getByTestId('tab-indicator').props.style)).toMatchObject({ start: 0, end: 0 });
  });

  it('marks the current one selected and navigates on press', async () => {
    const p = props(1);
    await render(bar(p));
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(4);
    expect(tabs.map((t) => t.props.accessibilityLabel)).toEqual(['Today', 'Read', 'Learn', 'Memorize']);
    expect(tabs.map((t) => t.props.accessibilityState.selected)).toEqual([false, true, false, false]);
    expect(screen.queryByTestId('floating-tab-search')).toBeNull();

    await fireEvent.press(screen.getByRole('tab', { name: 'Memorize' }));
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
    await fireEvent.press(screen.getByRole('tab', { name: 'Memorize' }));
    expect(p.navigateToTab).not.toHaveBeenCalled();
  });

  it('uses the filled SF Symbol for the selected tab and the outline for the rest', async () => {
    await render(bar(props(1)));
    expect(screen.getByTestId(`symbol-${TAB_ITEMS[1].sfSelected}`)).toBeTruthy();
    expect(screen.getByTestId(`symbol-${TAB_ITEMS[0].sf}`)).toBeTruthy();
    expect(screen.queryByTestId(`symbol-${TAB_ITEMS[0].sfSelected}`)).toBeNull();
    expect(screen.queryByTestId('symbol-magnifyingglass')).toBeNull();
  });

  it('sits above the bottom inset, is the bar height, and keeps contrast in both modes', async () => {
    for (const dark of [false, true]) {
      mockDark = dark;
      const j = palette('paper', dark);
      await render(bar(props(0)));
      const root = screen.getByTestId('floating-tab-bar');
      expect(StyleSheet.flatten(root.props.style).bottom).toBe(insets.bottom + FLOATING_BAR_GAP);
      expect(StyleSheet.flatten(screen.getByTestId('floating-tab-pill').props.style).height).toBe(FLOATING_BAR_HEIGHT);
      // As the prototype: the selected tab sits on a tabActive capsule in tabActiveInk, and the
      // others are in ink, both at 4.5:1, labels semibold.
      expect(contrast(j.tabActiveInk, j.tabActive)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(j.ink, j.surface)).toBeGreaterThanOrEqual(4.5);
      const selected = screen.getByText('Today');
      expect(StyleSheet.flatten(selected.props.style).color).toBe(j.tabActiveInk);
      expect(StyleSheet.flatten(screen.getByText('Read').props.style).color).toBe(j.ink);
      expect(StyleSheet.flatten(screen.getByText('Read').props.style).fontFamily).toMatch(/SemiBold/);
      const indicators = screen.getAllByTestId('tab-indicator');
      expect(indicators).toHaveLength(1);
      expect(StyleSheet.flatten(indicators[0].props.style).backgroundColor).toBe(j.tabActive);
      await screen.unmount();
    }
  });

  it('lays the tabs out like the phone bar: equal widths', async () => {
    await render(bar(props(0)));
    for (const t of screen.getAllByRole('tab')) expect(StyleSheet.flatten(t.props.style).flex).toBe(1);
    // The prototype's bar: 68 high, tabs on 52-high capsules with 8 either side.
    expect(FLOATING_BAR_HEIGHT).toBe(68);
    expect(StyleSheet.flatten(screen.getByTestId('floating-tab-pill').props.style).paddingHorizontal).toBe(8);
    expect(StyleSheet.flatten(screen.getByTestId('tab-indicator').props.style).borderRadius).toBe(26);
    // Spans the window inside the page margin, as the phone bar spans the phone.
    const row = StyleSheet.flatten(screen.getByTestId('floating-tab-row').props.style);
    expect(row.width).toBe('100%');
    expect(row.maxWidth).toBeUndefined();
  });

  it('draws Memorize with a microphone, since it opens on reciting aloud', async () => {
    const memorize = TAB_ITEMS.find((t) => t.name === 'memorize')!;
    expect(memorize.icon).toBe('mic');
    expect(memorize.sf).toBe('mic');
    expect(memorize.sfSelected).toBe('mic.fill');
    expect(memorize.md).toBe('mic');
  });

  it('falls back to the SVG icons off iOS', async () => {
    Platform.OS = 'android';
    await render(bar(props(0)));
    expect(screen.queryByTestId(`symbol-${TAB_ITEMS[0].sfSelected}`)).toBeNull();
    expect(screen.getAllByRole('tab')).toHaveLength(TAB_ITEMS.length);
  });
});
