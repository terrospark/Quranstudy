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
const RING = 2;
const RING_GAP = 4;

interface Props {
  /** True while this control's hint is showing (`useHintOn`). */
  on: boolean;
  /** Corner radius of the control, so the ring hugs it. */
  radius?: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Makes a React Native control breathe, with an accent ring, while its hint is showing. With
 * Reduce Motion the ring stays still. The children stay mounted whether or not it is on; it never
 * takes a touch from the control.
 */
export function HintPulse({ on, radius = 14, children, style }: Props) {
  const j = useJariya();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);

  useEffect(() => {
    cancelAnimation(scale);
    if (on && !reduceMotion) {
      scale.value = withRepeat(withTiming(BREATH, { duration: BREATH_MS, easing: Easing.inOut(Easing.ease) }), -1, true);
    } else {
      scale.value = 1;
    }
    return () => cancelAnimation(scale);
  }, [on, reduceMotion, scale]);

  const breathing = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View style={[style, breathing]}>
      {children}
      {on && (
        <Animated.View
          testID="hint-pulse-ring"
          pointerEvents="none"
          style={[styles.ring, { borderColor: j.accent, borderRadius: radius + RING_GAP }]}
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
});
