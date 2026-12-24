import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { copy } from '../../copy';
import { radius, size as fontSize } from '../../theme/scale';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { BOOK_TITLE, bookTitleLine } from './bookFace';
import { LacquerGround, useLacquer } from './Lacquer';

const HEIGHT = 50;
const WIDTH = 160;

/** A pointed cartouche, as illuminators set a title in: `x` and `y` draw the same shape further in. */
function cartouche(x: number, y: number): string {
  const [l, r, mid, foot] = [2 + x, WIDTH - 2 - x, HEIGHT / 2, HEIGHT - y];
  return (
    `M${l} ${mid}C${l + 10} ${mid - 3} ${l + 12} ${y} ${28} ${y}H${WIDTH - 28}` +
    `C${r - 12} ${y} ${r - 10} ${mid - 3} ${r} ${mid}C${r - 10} ${mid + 3} ${r - 12} ${foot} ${WIDTH - 28} ${foot}` +
    `H${28}C${l + 12} ${foot} ${l + 10} ${mid + 3} ${l} ${mid}Z`
  );
}
const OUTER = cartouche(0, 5);
const INNER = cartouche(8, 8.5);

/**
 * The band across the head of a page of the book: patterned lacquer with the book's Arabic title in
 * a cartouche. Decoration only: the screen's own header already says where the reader is, so it is
 * silent to a screen reader and its size does not follow the text size.
 */
export const Headband = memo(function Headband() {
  const l = useLacquer();
  return (
    <View
      testID="dhikr-crest"
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.band}
    >
      <LacquerGround radius={radius.card} corners={styles.squareFoot} pattern rules={false} l={l} />
      <Svg width={WIDTH} height={HEIGHT} style={styles.cartouche}>
        <Path d={OUTER} fill={l.ground} stroke={l.metal} strokeWidth={1.4} strokeLinejoin="round" />
        <Path d={INNER} fill="none" stroke={l.metal} strokeOpacity={0.45} strokeWidth={0.8} />
      </Svg>
      <Text maxFontSizeMultiplier={1} style={[styles.title, { color: l.metal }]}>
        {copy.adhkar.bookTitleAr}
      </Text>
      <View style={[styles.foot, { backgroundColor: l.metal }]} />
    </View>
  );
});

/** The gold rule round a page, drawn over the headband so the two meet without a seam. */
export const LeafFrame = memo(function LeafFrame() {
  const j = useJariya();
  return (
    <View
      testID="dhikr-corners"
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.frame, { borderColor: j.gold }]}
    />
  );
});

const styles = StyleSheet.create({
  band: { height: HEIGHT, alignItems: 'center', justifyContent: 'center' },
  squareFoot: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  cartouche: { position: 'absolute', top: 0, alignSelf: 'center' },
  title: { fontFamily: BOOK_TITLE, fontSize: fontSize.heading, lineHeight: bookTitleLine(fontSize.heading) },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 1.5 },
  frame: { borderWidth: 1.5, borderRadius: radius.card },
});
