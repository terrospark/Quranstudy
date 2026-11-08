import { useEffect, useRef } from 'react';
import Animated, { cancelAnimation, useAnimatedProps, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { haptics } from '../../haptics';
import { springs } from '../../theme/motion';
import { useJariya } from '../../theme/theme';
import { useA11y } from '../a11y';
import { DOT_FRACTION, OUTER_FRACTION, streakRings } from './rings';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const STROKE = 1.5;

interface Props {
  days: number;
  size?: number;
  celebrate?: boolean;
}

/** A streak as a Ripple: a dot with one ring per day. Hidden from a11y; the caption carries the meaning. */
export function RippleStreak({ days, size = 76, celebrate = false }: Props) {
  const { ink } = useJariya();
  const { reduceMotion } = useA11y();
  const t = useSharedValue(1);
  const was = useRef(false);

  useEffect(() => {
    const started = celebrate && !was.current;
    was.current = celebrate;
    if (!started) return;
    haptics.complete();
    if (reduceMotion) return;
    t.value = 0;
    t.value = withSpring(1, springs.gentle);
    return () => {
      cancelAnimation(t);
      // Fully faded: a cancelled spring would leave a half-grown ring frozen on screen.
      t.value = 1;
    };
  }, [celebrate, reduceMotion, t]);

  const grow = useAnimatedProps(() => {
    const p = Math.min(1, Math.max(0, t.value));
    return {
      r: (DOT_FRACTION + (OUTER_FRACTION - DOT_FRACTION) * p) * size,
      strokeOpacity: p >= 1 ? 0 : 0.9 * (1 - p),
    };
  });

  const c = size / 2;
  return (
    <Svg width={size} height={size} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {streakRings(days).map((ring, i) => (
        <Circle key={i} cx={c} cy={c} r={ring.r * size} fill="none" stroke={ink} strokeOpacity={ring.opacity} strokeWidth={STROKE} />
      ))}
      <AnimatedCircle cx={c} cy={c} fill="none" stroke={ink} strokeWidth={STROKE} animatedProps={grow} />
      <Circle cx={c} cy={c} r={DOT_FRACTION * size} fill={ink} />
    </Svg>
  );
}
