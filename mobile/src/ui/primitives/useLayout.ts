import { useContentDimensions } from './contentWidth';

const TABLET_BREAKPOINT = 768;
const TABLET_MARGIN = 24;
const PHONE_MARGIN = 16;
const MAX_COLUMN = 608;

/** The layout rules for a window `width` points wide. */
export function layoutFor(width: number) {
  const isTablet = width >= TABLET_BREAKPOINT;
  const margin = isTablet ? TABLET_MARGIN : PHONE_MARGIN;
  const available = width - 2 * margin;
  const columnWidth = isTablet ? Math.min(MAX_COLUMN, available) : available;
  return { isTablet, columnWidth, margin, width };
}

export function useLayout() {
  return layoutFor(useContentDimensions().width);
}
