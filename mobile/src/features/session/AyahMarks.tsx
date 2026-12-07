import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useJariya } from '../../theme/theme';
import { useA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';

const COLUMNS = 7;
/** Five rows at most: a long portion still fits one screen. The headline carries the full count. */
export const MAX_MARKS = COLUMNS * 5;
const STAGGER_MS = 140;
const POP_MS = 420;

function Mark({ n, index, animate }: { n: number; index: number; animate: boolean }) {
  const j = useJariya();
  const progress = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (!animate) {
      // Reduce Motion (also when turned on mid-animation): show the final frame.
      cancelAnimation(progress);
      progress.value = 1;
    } else {
      progress.value = withDelay(index * STAGGER_MS, withTiming(1, { duration: POP_MS, easing: Easing.out(Easing.back(1.6)) }));
    }
  }, [animate, index, progress]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value),
    transform: [{ scale: 0.4 + 0.6 * progress.value }],
  }));
  return (
    <Animated.View testID="ayah-mark" style={[styles.mark, { backgroundColor: j.buttonFill }, style]}>
      <Text allowFontScaling={false} style={[styles.number, { color: j.buttonInk }]}>
        {n}
      </Text>
    </Animated.View>
  );
}

/** One numbered circle per ayah read, seven to a row. Decorative: the headline says the count. */
export function AyahMarks({ numbers }: { numbers: number[] }) {
  const { reduceMotion } = useA11y();
  const shown = numbers.slice(0, MAX_MARKS);
  if (shown.length === 0) return null;
  const rows: number[][] = [];
  for (let i = 0; i < shown.length; i += COLUMNS) rows.push(shown.slice(i, i + COLUMNS));
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.grid}>
      {rows.map((row, r) => (
        <View key={r} style={styles.row}>
          {row.map((n, c) => (
            <Mark key={c} n={n} index={r * COLUMNS + c} animate={!reduceMotion} />
          ))}
          {Array.from({ length: COLUMNS - row.length }, (_, c) => (
            <View key={`gap-${c}`} style={styles.cell} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { alignSelf: 'stretch', gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  cell: { flex: 1 },
  mark: { flex: 1, aspectRatio: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  number: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
});
