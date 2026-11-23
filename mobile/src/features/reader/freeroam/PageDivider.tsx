import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { getMushafStyle } from '../mushafStyles';
import { useReaderSettings } from '../readerSettings';

/** The rule-and-medallion between two printed pages, carrying the page number just finished. */
export const PageDivider = memo(function PageDivider({ pageNumber }: { pageNumber: number }) {
  const style = getMushafStyle(useReaderSettings((s) => s.mushafStyle));
  return (
    <View testID={`freeroam-divider-${pageNumber}`} style={styles.row} accessibilityLabel={`Page ${pageNumber}`}>
      <View style={[styles.rule, { backgroundColor: style.rule }]} />
      <View style={[styles.medallion, { borderColor: style.rule, backgroundColor: style.page }]}>
        <Text allowFontScaling={false} style={[styles.number, { color: style.medallionInk }]}>
          {pageNumber}
        </Text>
      </View>
      <View style={[styles.rule, { backgroundColor: style.rule }]} />
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 14 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  medallion: {
    minWidth: 38,
    height: 26,
    paddingHorizontal: 8,
    borderRadius: 13,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: { fontFamily: 'Inter-SemiBold', fontSize: 12, letterSpacing: 0.3 },
});
