import { copy } from '../copy';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useJariya } from '../theme/theme';
import { useA11y, useIsActive } from './a11y';

const LOOP_MS = 1200;

interface ShimmerProps {
  /** A fixed width, or '100%' to fill the parent. */
  width: number | '100%';
  height: number;
  radius?: number;
  testID?: string;
}

export function Shimmer({ width, height, radius = 8, testID }: ShimmerProps) {
  const { ink } = useJariya();
  const { reduceMotion } = useA11y();
  const active = useIsActive();
  const [measured, setMeasured] = useState(typeof width === 'number' ? width : 0);
  const w = typeof width === 'number' ? width : measured;
  const x = useSharedValue(-w);

  useEffect(() => {
    cancelAnimation(x);
    x.value = -w;
    if (reduceMotion || !active || w === 0) return;
    x.value = withRepeat(withTiming(w, { duration: LOOP_MS, easing: Easing.linear }), -1);
    return () => cancelAnimation(x);
  }, [reduceMotion, active, w, x]);

  const sweep = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      testID={testID}
      onLayout={(e) => typeof width !== 'number' && setMeasured(e.nativeEvent.layout.width)}
      style={{ width, height, borderRadius: radius, overflow: 'hidden' }}
    >
      <View style={[StyleSheet.absoluteFill, { backgroundColor: ink, opacity: 0.08 }]} />
      {!reduceMotion && w > 0 && (
        <Animated.View
          testID={testID ? `${testID}-sweep` : undefined}
          style={[{ width: w, height }, sweep]}
          pointerEvents="none"
        >
          <Svg width={w} height={height}>
            <Defs>
              <LinearGradient id="sweep" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={ink} stopOpacity={0} />
                <Stop offset="0.5" stopColor={ink} stopOpacity={0.14} />
                <Stop offset="1" stopColor={ink} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width={w} height={height} fill="url(#sweep)" />
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}

interface ShimmerListProps {
  rows: number;
  rowHeight?: number;
  gap?: number;
}

/** One "Loading" announcement for the whole list; rows are hidden from assistive tech. */
export function ShimmerList({ rows, rowHeight = 56, gap = 12 }: ShimmerListProps) {
  return (
    <View accessible accessibilityLabel={copy.readLoading} accessibilityRole="progressbar" style={{ gap }}>
      {Array.from({ length: rows }, (_, i) => (
        <Shimmer key={i} width="100%" height={rowHeight} radius={12} />
      ))}
    </View>
  );
}
