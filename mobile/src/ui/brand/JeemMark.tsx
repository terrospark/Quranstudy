import Svg, { Circle, G, Path } from 'react-native-svg';
import { useJariya } from '../../theme/theme';
import { JEEM } from './jeemPath';

interface Props {
  size?: number;
  color?: string;
}

/** The static ج mark in one flat colour (defaults to `ink`). */
export function JeemMark({ size = 28, color }: Props) {
  const { ink } = useJariya();
  const c = color ?? ink;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${JEEM.viewBox} ${JEEM.viewBox}`} accessibilityElementsHidden>
      <G transform={JEEM.transform}>
        <Path d={JEEM.d} fill={c} />
        <Circle cx={JEEM.dot.cx} cy={JEEM.dot.cy} r={JEEM.dot.r} fill={c} />
        <Path d={JEEM.ring.d} fill="none" stroke={c} strokeWidth={JEEM.ring.strokeWidth} strokeLinecap="round" />
      </G>
    </Svg>
  );
}
