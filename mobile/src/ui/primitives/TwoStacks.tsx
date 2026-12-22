import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { COLUMN_GAP, useColumns } from './columns';

type Props = {
  /** The page's list, cut once: this part comes first, on top or in the leading column. */
  first: ReactNode;
  second: ReactNode;
  /** The side margin the cards already carry themselves. */
  cardMargin?: number;
  gap?: number;
  testID?: string;
};

/**
 * One list of cards, side by side in two columns where they fit and one under the other where they
 * do not. The tree is the same either way, so turning the device keeps what the cards hold.
 */
export function TwoStacks({ first, second, cardMargin = 0, gap = COLUMN_GAP, testID }: Props) {
  const two = useColumns().columns === 2;
  // Cards that carry their own margin would stand 2 x cardMargin apart; draw the columns together.
  // Half on each side of both, and taken off the row again, so it is the same in either direction.
  const half = two ? (COLUMN_GAP - 2 * cardMargin) / 2 : 0;
  const side = two && { marginHorizontal: half };
  return (
    <View testID={testID} style={[{ gap: two ? 0 : gap }, two && styles.row, two && { marginHorizontal: -half }]}>
      <View pointerEvents="box-none" style={[{ gap }, two && styles.column, side]}>{first}</View>
      <View pointerEvents="box-none" style={[{ gap }, two && styles.column, side]}>{second}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  column: { flex: 1 },
});
