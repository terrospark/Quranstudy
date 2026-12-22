import { copy } from '../../copy';
import { useEffect } from 'react';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { useJariya } from '../../theme/theme';
import { useA11y, useIsActive } from '../a11y';
import { DOT_FRACTION, OUTER_FRACTION } from './rings';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const LOOP_MS = 1800;
const RINGS = 3;
const STROKE = 1.5;

function PhasedRing({ t, phase, size, color }: { t: SharedValue<number>; phase: number; size: number; color: string }) {
  const props = useAnimatedProps(() => {
    const p = (t.value + phase) % 1;
    return { r: (DOT_FRACTION + (OUTER_FRACTION - DOT_FRACTION) * p) * size, strokeOpacity: 0.9 * (1 - p) };
  });
  return <AnimatedCircle cx={size / 2} cy={size / 2} fill="none" stroke={color} strokeWidth={STROKE} animatedProps={props} />;
}

/** Loading indicator: three phased rings looping; one static ring under Reduce Motion. */
export function RippleLoader({ size = 40 }: { size?: number }) {
  const { ink } = useJariya();
  const { reduceMotion } = useA11y();
  const active = useIsActive();
  const t = useSharedValue(0);
  const moving = !reduceMotion;

  useEffect(() => {
    cancelAnimation(t);
    if (!moving || !active) return;
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration: LOOP_MS, easing: Easing.linear }), -1);
    return () => cancelAnimation(t);
  }, [moving, active, t]);

  const c = size / 2;
  return (
    <Svg width={size} height={size} accessibilityLabel={copy.readLoading} accessible>
      {moving ? (
        Array.from({ length: RINGS }, (_, k) => <PhasedRing key={k} t={t} phase={k / RINGS} size={size} color={ink} />)
      ) : (
        <Circle cx={c} cy={c} r={0.3 * size} fill="none" stroke={ink} strokeOpacity={0.5} strokeWidth={STROKE} />
      )}
    </Svg>
  );
}
