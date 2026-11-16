import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../AccessibleText';
import Animated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { arcPath, clamp01 } from './arc';
import { useFill } from './useFill';
import { MAX_FONT_SCALE } from '../../theme/type';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const STROKE = 12;
const START = 225; // 7:30 on a clock face, measured clockwise from 12
const SWEEP = 270;

type Props = { value: number; size?: number; centerTitle: string; centerCaption: string };

export function ArcGauge({ value, size = 220, centerTitle, centerCaption }: Props) {
  const j = useJariya();
  const v = clamp01(value);
  const c = size / 2;
  const r = (size - STROKE) / 2;
  const path = arcPath(c, c, r, START, SWEEP);
  const len = r * ((SWEEP * Math.PI) / 180);
  const fill = useFill(v);
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: len * (1 - fill.value),
    opacity: fill.value <= 0.001 ? 0 : 1,
  }));
  const stops = j.washes.practice;
  const edge = stops[1] ?? stops[0];
  const outer = stops[2] ?? edge;
  const pct = Math.round(v * 100);
  return (
    <View
      testID="arc-gauge"
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${centerTitle}, ${centerCaption}`}
      accessibilityValue={{ min: 0, max: 100, now: pct }}
    >
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id="orb" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={j.card} />
            <Stop offset="0.6" stopColor={edge} />
            <Stop offset="1" stopColor={outer} />
          </RadialGradient>
        </Defs>
        <Circle cx={c} cy={c} r={r - STROKE * 1.5} fill="url(#orb)" />
        <Path d={path} stroke={j.track} strokeWidth={STROKE} strokeLinecap="round" fill="none" />
        <AnimatedPath
          testID="arc-gauge-fill"
          d={path}
          stroke={j.tealGraphic}
          strokeWidth={STROKE}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={[len, len]}
          animatedProps={animatedProps}
        />
      </Svg>
      <View style={styles.center} pointerEvents="none">
        <Text
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[styles.title, { color: j.tealInk, fontFamily: font.display }]}
        >
          {centerTitle}
        </Text>
        <Text
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[styles.caption, { color: j.tealInk, fontFamily: font.uiMedium }]}
        >
          {centerCaption}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 34, textAlign: 'center' },
  caption: { fontSize: 13, textAlign: 'center' },
});
