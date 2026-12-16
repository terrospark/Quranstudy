import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useJariya } from '../../theme/theme';
import { starPath } from '../adhkar/ornament';

/** The rule's measures, shared with the SwiftUI twin: a short gold line, a small star, a fading line. */
export const RULE = { star: 9, lead: 22, tail: 56, line: 1.5, gap: 6 } as const;

const STAR = starPath(RULE.star / 2, RULE.star / 2, RULE.star / 2);

/**
 * The quiet ornament under the greeting: a short gold line, an eight-point star, a longer faint
 * line, like the rule under a chapter heading in a book. Decoration only, hidden from screen readers.
 */
export function StarRule() {
  const j = useJariya();
  return (
    <View testID="today-star-rule" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.row}>
      <View style={[styles.line, { width: RULE.lead, backgroundColor: j.gold }]} />
      <Svg width={RULE.star} height={RULE.star}>
        <Path d={STAR} fill={j.gold} />
      </Svg>
      <View style={[styles.line, { width: RULE.tail, backgroundColor: j.goldFaint }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: RULE.gap, marginTop: 6 },
  line: { height: RULE.line, borderRadius: RULE.line },
});
