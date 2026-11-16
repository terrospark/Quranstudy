import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { useA11y } from '../../ui/a11y';

export const MAX_RINGS = 10;
const W = 342;
const H = 250;
const CX = W / 2;
const CY = 150;
const INNER_RX = 12;
const OUTER_RX = 160;
const STAGGER_MS = 90;
const RING_MS = 700;
const DROP_FALL = 40;
const DROP_MS = 500;
const DROP_PATH = 'M11 0 C18 18 22 26 22 34 a11 11 0 0 1 -22 0 c0 -8 4 -16 11 -34 Z';

/** Ring k counts out from the middle: the innermost is a solid dot, the outermost the faintest. */
const ringGeometry = (k: number) => {
  const t = k / (MAX_RINGS - 1);
  const rx = INNER_RX + (OUTER_RX - INNER_RX) * t;
  return { rx, ry: rx * 0.35, rest: 0.95 - 0.77 * t, stroke: 1 + 1.6 * (1 - t) };
};

function Ring({ k, animate }: { k: number; animate: boolean }) {
  const j = useJariya();
  const { rx, ry, rest, stroke } = ringGeometry(k);
  const progress = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (!animate) {
      // Reduce Motion turned on mid-animation: jump to the final frame.
      cancelAnimation(progress);
      progress.value = 1;
    } else {
      progress.value = withDelay(k * STAGGER_MS, withTiming(1, { duration: RING_MS, easing: Easing.out(Easing.cubic) }));
    }
  }, [animate, k, progress]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0.9, rest]),
    transform: [{ scale: progress.value }],
  }));
  return (
    <Animated.View
      testID="ripple-ring"
      style={[
        styles.ring,
        {
          left: CX - rx,
          top: CY - ry,
          width: rx * 2,
          height: ry * 2,
          borderRadius: rx,
          borderWidth: k === 0 ? 0 : stroke,
          borderColor: j.accent,
          backgroundColor: k === 0 ? j.accent : 'transparent',
        },
        style,
      ]}
    />
  );
}

/** A drop falls into water and one ring spreads per ayah, up to ten. */
export function Ripples({ count }: { count: number }) {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const rings = Math.max(0, Math.min(MAX_RINGS, Math.floor(count)));
  const fall = useSharedValue(reduceMotion ? 0 : -DROP_FALL);
  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(fall);
      fall.value = 0;
    } else {
      fall.value = withTiming(0, { duration: DROP_MS, easing: Easing.in(Easing.quad) });
    }
  }, [reduceMotion, fall]);
  const dropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(fall.value, [-DROP_FALL, 0], [0, 1]),
    transform: [{ translateY: fall.value }],
  }));
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={copy.ripples(rings)}
      style={styles.box}
    >
      {Array.from({ length: rings }, (_, k) => (
        <Ring key={k} k={k} animate={!reduceMotion} />
      ))}
      <Animated.View testID="ripple-drop" style={[styles.drop, dropStyle]}>
        <Svg width={22} height={34} viewBox="0 0 22 34">
          <Path d={DROP_PATH} fill={j.accent} />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: W, height: H, alignSelf: 'center' },
  ring: { position: 'absolute' },
  drop: { position: 'absolute', left: CX - 11, top: 40 },
});
