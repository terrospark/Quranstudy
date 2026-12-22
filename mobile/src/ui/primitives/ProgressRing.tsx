import Animated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { t } from '../../i18n/store';
import { useJariya } from '../../theme/theme';
import { arcPath, clamp01 } from './arc';
import { useFill } from './useFill';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const STROKE = 6;

type Props = { value: number; size?: number; label?: string };

export function ProgressRing({ value, size = 48, label }: Props) {
  const j = useJariya();
  const v = clamp01(value);
  const r = (size - STROKE) / 2;
  const c = size / 2;
  const path = arcPath(c, c, r, 0, 360);
  const len = 2 * Math.PI * r;
  const fill = useFill(v);
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: len * (1 - fill.value),
    opacity: fill.value <= 0.001 ? 0 : 1,
  }));
  const pct = Math.round(v * 100);
  return (
    <Svg
      testID="progress-ring"
      width={size}
      height={size}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label ? t('readerWords.percentOf', { label, n: pct }) : t('readerWords.percent', { n: pct })}
      accessibilityValue={{ min: 0, max: 100, now: pct }}
    >
      <Path d={path} stroke={j.track} strokeWidth={STROKE} fill="none" />
      <AnimatedPath
        testID="progress-ring-fill"
        d={path}
        stroke={j.ink}
        strokeWidth={STROKE}
        strokeLinecap="round"
        fill="none"
        strokeDasharray={[len, len]}
        animatedProps={animatedProps}
      />
    </Svg>
  );
}
