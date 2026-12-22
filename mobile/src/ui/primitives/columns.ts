import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLayout } from './useLayout';

/** The narrowest a column of cards may be at the normal text size; larger text needs more. */
const MIN_COLUMN = 360;
/** Between the two columns, and between the cards in each. */
export const COLUMN_GAP = 16;
const MAX_TWO = 1080;
const MAX_ONE = 608;

/** How many columns of cards fit in `available` points at this text size. */
export function columnsFor(available: number, fontScale: number): 1 | 2 {
  return available >= 2 * MIN_COLUMN * fontScale + COLUMN_GAP ? 2 : 1;
}

/** The columns, the width of one, and the width of them all with the gap. */
export function columnLayout(available: number, fontScale: number) {
  const columns = columnsFor(available, fontScale);
  const total = Math.min(columns === 2 ? MAX_TWO : MAX_ONE, available);
  return { columns, total, column: columns === 2 ? (total - COLUMN_GAP) / 2 : total };
}

/** `columnLayout` for this window: its width less the page margins and the side insets. */
export function useColumns() {
  const { width, margin } = useLayout();
  const { left, right } = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  return columnLayout(width - 2 * margin - left - right, fontScale);
}
