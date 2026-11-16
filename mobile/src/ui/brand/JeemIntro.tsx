import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { useJariya } from '../../theme/theme';
import { useA11y } from '../a11y';
import { JeemMark } from './JeemMark';
import { JEEM } from './jeemPath';

// 900 ms in all: short enough that a cold start never feels held up.
const DRAW_MS = 500;
const FILL_START_MS = 300;
const FILL_MS = 200;
const PULSE_MS = 200;
const FADE_MS = 200;
export const INTRO_TOTAL_MS = DRAW_MS + PULSE_MS + FADE_MS;
const SIZE = 140;
const OUTLINE_WIDTH = 3;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Dash maths runs on a path of length 1 (react-native-svg supports pathLength; its types omit it). */
const NORMALIZED = { pathLength: 1 };

const clamp01 = (v: number) => {
  'worklet';
  return Math.min(1, Math.max(0, v));
};

interface Props {
  onDone: () => void;
}

/** Opening: the ج outline draws in, fills, the dot pulses, then everything fades. */
export function JeemIntro({ onDone }: Props) {
  const { bg, ink } = useJariya();
  const { reduceMotion } = useA11y();
  const ms = useSharedValue(0);

  useEffect(() => {
    // JS timer, so onDone always fires even if the animation never runs.
    // Reduce Motion: no opening at all.
    if (reduceMotion) {
      onDone();
      return;
    }
    ms.value = withTiming(INTRO_TOTAL_MS, { duration: INTRO_TOTAL_MS, easing: Easing.linear });
    const id = setTimeout(onDone, INTRO_TOTAL_MS);
    return () => {
      clearTimeout(id);
      cancelAnimation(ms);
    };
  }, [reduceMotion, onDone, ms]);

  const draw = (t: number) => {
    'worklet';
    return Easing.inOut(Easing.quad)(clamp01(t / DRAW_MS));
  };
  const fill = (t: number) => {
    'worklet';
    return clamp01((t - FILL_START_MS) / FILL_MS);
  };

  const ring = useAnimatedProps(() => ({
    strokeDashoffset: 1 - draw(ms.value),
    strokeOpacity: ms.value > 0 ? 1 : 0,
  }));
  const glyph = useAnimatedProps(() => ({
    strokeDashoffset: 1 - draw(ms.value),
    strokeOpacity: ms.value > 0 ? 1 : 0,
    fillOpacity: fill(ms.value),
  }));
  const dot = useAnimatedProps(() => {
    const pulse = clamp01((ms.value - DRAW_MS) / PULSE_MS);
    return { r: JEEM.dot.r * (1 + 0.25 * Math.sin(pulse * Math.PI)), fillOpacity: fill(ms.value) };
  });
  const fade = useAnimatedStyle(() => ({
    opacity: 1 - clamp01((ms.value - DRAW_MS - PULSE_MS) / FADE_MS),
  }));

  return (
    <Animated.View
      testID="jeem-intro"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.fill, { backgroundColor: bg }]}
    >
      {reduceMotion ? (
        <JeemMark size={SIZE} />
      ) : (
        <Animated.View style={fade}>
          <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${JEEM.viewBox} ${JEEM.viewBox}`}>
            <G transform={JEEM.transform}>
              <AnimatedPath
                d={JEEM.d}
                {...NORMALIZED}
                strokeDasharray="1 2"
                fill={ink}
                fillOpacity={0}
                stroke={ink}
                strokeWidth={OUTLINE_WIDTH}
                strokeLinecap="round"
                strokeLinejoin="round"
                animatedProps={glyph}
              />
              <AnimatedCircle cx={JEEM.dot.cx} cy={JEEM.dot.cy} r={JEEM.dot.r} fill={ink} animatedProps={dot} />
              <AnimatedPath
                d={JEEM.ring.d}
                {...NORMALIZED}
                strokeDasharray="1 2"
                fill="none"
                stroke={ink}
                strokeWidth={JEEM.ring.strokeWidth}
                strokeLinecap="round"
                animatedProps={ring}
              />
            </G>
          </Svg>
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
