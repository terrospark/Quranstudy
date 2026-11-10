import { layoutFor } from './useLayout';

/** Height of the open tab pill; NowPlaying stacks on it (src/ui/NowPlaying.tsx). */
export const BAR_HEIGHT = 64;
/** The tucked row: the current-tab pill and the search control are both this tall. */
export const TUCKED_HEIGHT = 52;
/** Width of the tucked current-tab pill. */
export const TUCKED_WIDTH = 150;
/** The row floats this far above the bottom safe area. */
export const BAR_FLOAT = 12;
/** Inset of the tab slots (and the capsule) inside the tab pill. */
export const BAR_PAD = 8;
/** The tab pill's glass border. */
const BORDER = 1;
/** Width the tab slots share inside a tab pill `tabsW` wide (inside the border and the inset). */
export function tabsInner(tabsW: number): number {
  'worklet';
  return tabsW - 2 * (BORDER + BAR_PAD);
}
/** The collapsed search control: a round icon button. */
export const SEARCH_ROUND = 52;

const TABLET_TABS = 340;
const TABLET_SEARCH = 170;
const PHONE_SEARCH = 132;
const TABLET_GAP = 12;
const PHONE_GAP = 8;
/** Below this width the tabs are icon-only. */
const LABELS_FROM = 400;
/** Below this width the search control collapses to the round icon button. */
const SEARCH_PILL_FROM = 480;
/** Width of the active slot when it shows its label beside the icon. */
const ACTIVE_WITH_LABEL = 120;
const MIN_TARGET = 44;

export interface TabBarLayout {
  tabs: { x: number; w: number };
  search: { x: number; w: number };
  searchCollapsed: boolean;
  showLabels: boolean;
}

/**
 * Where the tab pill and the search control sit in a window `width` wide.
 * iPad: a 340 + 170 group centred. iPhone: the tab pill fills the row between the
 * margins, with the search control at its right.
 */
export function tabBarLayout(width: number): TabBarLayout {
  const { isTablet, margin } = layoutFor(width);
  const showLabels = width >= LABELS_FROM;
  if (isTablet) {
    const x = (width - (TABLET_TABS + TABLET_GAP + TABLET_SEARCH)) / 2;
    return {
      tabs: { x, w: TABLET_TABS },
      search: { x: x + TABLET_TABS + TABLET_GAP, w: TABLET_SEARCH },
      searchCollapsed: false,
      showLabels,
    };
  }
  const searchCollapsed = width < SEARCH_PILL_FROM;
  const searchW = searchCollapsed ? SEARCH_ROUND : PHONE_SEARCH;
  const tabsW = width - 2 * margin - PHONE_GAP - searchW;
  return {
    tabs: { x: margin, w: tabsW },
    search: { x: margin + tabsW + PHONE_GAP, w: searchW },
    searchCollapsed,
    showLabels,
  };
}

/**
 * Each tab's share of the pill's inner width (summing to 1). Equal when icon-only;
 * with labels the active tab gets room for its label and the rest share what is left.
 */
export function tabShares(innerW: number, n: number, active: number, showLabels: boolean): number[] {
  if (n <= 0) return [];
  if (!showLabels || active < 0 || n === 1) return Array.from({ length: n }, () => 1 / n);
  const activeW = Math.min(ACTIVE_WITH_LABEL, innerW - MIN_TARGET * (n - 1));
  const otherShare = (1 - activeW / innerW) / (n - 1);
  return Array.from({ length: n }, (_, i) => (i === active ? activeW / innerW : otherShare));
}

type Frame = { x: number; w: number; h: number };

/**
 * The bar row's real frames, open or tucked: the row is as tall as its tallest
 * child (items are centred). NowPlaying lifts by `height`.
 */
export function barRow(width: number, tucked: boolean): { height: number; tabs: Frame; search: Frame } {
  const { tabs, search, searchCollapsed } = tabBarLayout(width);
  const gap = search.x - tabs.x - tabs.w;
  const tabsFrame = tucked
    ? { x: tabs.x, w: TUCKED_WIDTH, h: TUCKED_HEIGHT }
    : { x: tabs.x, w: tabs.w, h: BAR_HEIGHT };
  const searchH = searchCollapsed ? SEARCH_ROUND : tucked ? TUCKED_HEIGHT : BAR_HEIGHT;
  const searchFrame = { x: tabsFrame.x + tabsFrame.w + gap, w: search.w, h: searchH };
  return { height: Math.max(tabsFrame.h, searchFrame.h), tabs: tabsFrame, search: searchFrame };
}
