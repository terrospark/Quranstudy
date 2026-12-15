import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { copy } from '../../../copy';
import type { MushafStyle } from '../../reader/mushafStyles';

const LINES = 15;

/**
 * The page before its words arrive: the paper and its fifteen ruled lines, breathing faintly (still when
 * motion is reduced). It takes the page's own size so nothing jumps when the real page replaces it.
 */
export function PageSkeleton({ style, width, height, reduced }: { style: MushafStyle; width: number; height: number; reduced: boolean }) {
  const o = useSharedValue(1);
  useEffect(() => {
    if (reduced) return;
    o.value = withRepeat(withTiming(0.45, { duration: 1100, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(o);
  }, [o, reduced]);
  const breathe = useAnimatedStyle(() => ({ opacity: o.value }));
  const inner = height - 2 * PAD;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={copy.grammarLoading}
      testID="recite-page-skeleton"
      style={[styles.paper, { width, height, borderColor: style.rule }]}
    >
      <Animated.View style={[styles.lines, { height: inner }, breathe]}>
        {Array.from({ length: LINES }, (_, i) => (
          <View
            key={i}
            style={[styles.line, { backgroundColor: style.rule, width: i === LINES - 1 ? '46%' : i % 4 === 1 ? '88%' : '100%' }]}
          />
        ))}
      </Animated.View>
    </View>
  );
}

const PAD = 28;

const styles = StyleSheet.create({
  paper: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, paddingHorizontal: 22, paddingVertical: PAD },
  lines: { justifyContent: 'space-between', alignItems: 'flex-end' },
  line: { height: 6, borderRadius: 3, opacity: 0.55 },
});
