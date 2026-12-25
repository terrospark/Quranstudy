import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withDelay, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useJariya } from '../../theme/theme';
import { useGlassOn } from '../../ui/a11y';

const AnimatedRect = Animated.createAnimatedComponent(Rect);

/**
 * Rounds a flat disc into a polished stone: a dark foot and a small light near the top. Both stay
 * clear of the middle, where the arrow or the check is, so the mark reads as it did on the flat disc.
 */
export function Dome({ size }: { size: number }) {
  const { highContrast } = useJariya();
  const glass = useGlassOn();
  if (highContrast || !glass) return null;
  const c = size / 2;
  return (
    <View testID="dome" pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="dome-foot" cx="50%" cy="38%" r="62%">
            <Stop offset="0.62" stopColor="#000000" stopOpacity={0} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0.3} />
          </RadialGradient>
          <LinearGradient id="dome-light" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.5} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Circle cx={c} cy={c} r={c} fill="url(#dome-foot)" />
        <Ellipse cx={c} cy={size * 0.24} rx={size * 0.36} ry={size * 0.2} fill="url(#dome-light)" />
      </Svg>
    </View>
  );
}

/**
 * One point of light that runs once round the card's polished edge when the card appears, and again
 * when the portion is finished. It keeps to the edge, so it never passes behind the words.
 */
export function Glint({ width, height, radius, metal, lit }: { width: number; height: number; radius: number; metal: string; lit: boolean }) {
  const run = useSharedValue(0);
  useEffect(() => {
    run.value = 0;
    run.value = withDelay(500, withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.cubic) }));
  }, [lit, run]);
  const round = 2 * (width + height) - (8 - 2 * Math.PI) * radius;
  return (
    <>
      {TRAIL.map(({ part, opacity, white }, i) => (
        <Streak key={part} testID={i === 0 ? 'hero-glint' : undefined} run={run} round={round} length={round * part} opacity={opacity} colour={white ? '#FFFFFF' : metal} width={width} height={height} radius={radius} />
      ))}
    </>
  );
}

/** Streaks that share one front and get shorter and brighter, so the light fades out behind itself. */
const TRAIL = [
  { part: 0.24, opacity: 0.25, white: false },
  { part: 0.17, opacity: 0.45, white: false },
  { part: 0.1, opacity: 0.9, white: false },
  { part: 0.05, opacity: 0.6, white: true },
  { part: 0.02, opacity: 1, white: true },
] as const;
const LONGEST = TRAIL[0].part;

interface StreakProps {
  testID?: string;
  run: SharedValue<number>;
  round: number;
  length: number;
  opacity: number;
  colour: string;
  width: number;
  height: number;
  radius: number;
}

function Streak({ testID, run, round, length, opacity, colour, width, height, radius }: StreakProps) {
  // The front runs past the end of the edge by the longest streak, so all of them leave by the corner.
  const way = round * (1 + LONGEST);
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: length - run.value * way,
    opacity: run.value > 0 && run.value < 1 ? opacity : 0,
  }));
  return (
    <AnimatedRect testID={testID} width={width} height={height} rx={radius} fill="none" stroke={colour} strokeWidth={4} strokeLinecap="round" strokeDasharray={[length, way]} animatedProps={animatedProps} />
  );
}
