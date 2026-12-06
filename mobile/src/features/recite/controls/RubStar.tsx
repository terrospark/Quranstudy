import { memo } from 'react';
import Svg, { Circle, Rect } from 'react-native-svg';

/**
 * The rub el hizb: two squares, one turned 45°, with a small ring at the centre. Drawn, not an icon, so it
 * takes the mushaf style's colours.
 */
export const RubStar = memo(function RubStar({ size, color, fill }: { size: number; color: string; fill?: string }) {
  const s = size * 0.62;
  const o = (size - s) / 2;
  const c = size / 2;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Rect x={o} y={o} width={s} height={s} fill={fill ?? 'none'} stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
      <Rect
        x={o}
        y={o}
        width={s}
        height={s}
        fill={fill ?? 'none'}
        stroke={color}
        strokeWidth={1.6}
        strokeLinejoin="round"
        transform={`rotate(45 ${c} ${c})`}
      />
      <Circle cx={c} cy={c} r={size * 0.11} fill="none" stroke={color} strokeWidth={1.4} />
    </Svg>
  );
});
