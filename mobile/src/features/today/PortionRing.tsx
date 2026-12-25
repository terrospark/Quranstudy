import { View } from 'react-native';
import Animated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { withAlpha } from '../../theme/contrast';
import { Icon } from '../../ui/icons';
import { clamp01 } from '../../ui/primitives/arc';
import { useFill } from '../../ui/primitives/useFill';
import { Dome } from './Gloss';
import type { HeroColours } from './heroColours';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export const RING_SIZE = 64;
const STROKE = 4;
const BUTTON = 48;

/**
 * The portion hero's one button and its progress in one mark: a round button with the day's ring
 * drawn around it. An arrow, not a play symbol: play means the recitation in this app. Drawing
 * only; whoever hosts it takes the tap and says what it does.
 */
export function PortionRing({ value, colours }: { value: number; colours: Pick<HeroColours, 'ink' | 'buttonFill' | 'buttonInk'> }) {
  const v = clamp01(value);
  const c = RING_SIZE / 2;
  const r = c - STROKE / 2;
  const length = 2 * Math.PI * r;
  const fill = useFill(v);
  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - fill.value),
    opacity: fill.value <= 0.001 ? 0 : 1,
  }));
  return (
    <View pointerEvents="none" style={{ width: RING_SIZE, height: RING_SIZE, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={RING_SIZE} height={RING_SIZE} style={{ position: 'absolute' }}>
        <Circle cx={c} cy={c} r={r} fill="none" stroke={withAlpha(colours.ink, 0.25)} strokeWidth={STROKE} />
        <AnimatedCircle
          testID="portion-ring-fill"
          cx={c}
          cy={c}
          r={r}
          fill="none"
          stroke={colours.ink}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={[length, length]}
          transform={`rotate(-90 ${c} ${c})`}
          animatedProps={animatedProps}
        />
      </Svg>
      <View
        testID="portion-ring-button"
        style={{ width: BUTTON, height: BUTTON, borderRadius: BUTTON / 2, backgroundColor: colours.buttonFill, alignItems: 'center', justifyContent: 'center' }}
      >
        <Dome size={BUTTON} />
        <Icon name="chevron" color={colours.buttonInk} size={22} />
      </View>
    </View>
  );
}
