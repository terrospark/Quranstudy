import { useEffect, type ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useJariya } from '../../theme/theme';

const BREATH_MS = 900;
const BREATH = 1.06;
const FADE = 0.3;
const RING = 2;
const RING_GAP = 4;

interface Props {
  /** True while this control's hint is showing (`useHintOn`). */
  on: boolean;
  /** Corner radius of the control, so the ring hugs it. */
  radius?: number;
  /**
   * For a control as wide as its row, or one inside a clipped bar: the ring is drawn on the
   * control's own edge and fades in and out, and the control is not scaled. A ring outside such a
   * control, or the control grown by 6%, runs off the screen or is cut by the bar.
   */
  inside?: boolean;
  /** Ring colour, for a control that sits on the accent colour; the accent when left out. */
  color?: string;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Makes a React Native control breathe, with an accent ring, while its hint is showing. With
 * Reduce Motion the ring stays still. The children stay mounted whether or not it is on; it never
 * takes a touch from the control.
 */
export function HintPulse({ on, radius = 14, inside = false, color, children, style }: Props) {
  const j = useJariya();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const glow = useSharedValue(1);

  useEffect(() => {
    cancelAnimation(scale);
    cancelAnimation(glow);
    scale.value = 1;
    glow.value = 1;
    if (on && !reduceMotion) {
      const beat = { duration: BREATH_MS, easing: Easing.inOut(Easing.ease) };
      if (inside) glow.value = withRepeat(withTiming(FADE, beat), -1, true);
      else scale.value = withRepeat(withTiming(BREATH, beat), -1, true);
    }
    return () => {
      cancelAnimation(scale);
      cancelAnimation(glow);
    };
  }, [on, inside, reduceMotion, scale, glow]);

  const breathing = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const glowing = useAnimatedStyle(() => ({ opacity: glow.value }));

  return (
    <Animated.View style={[style, breathing]}>
      {children}
      {on && (
        <Animated.View
          testID="hint-pulse-ring"
          pointerEvents="none"
          style={
            inside
              ? [styles.ring, styles.ringInside, { borderColor: color ?? j.accent, borderRadius: radius }, glowing]
              : [styles.ring, { borderColor: color ?? j.accent, borderRadius: radius + RING_GAP }]
          }
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    top: -RING_GAP,
    bottom: -RING_GAP,
    start: -RING_GAP,
    end: -RING_GAP,
    borderWidth: RING,
  },
  ringInside: { top: 0, bottom: 0, start: 0, end: 0 },
});
