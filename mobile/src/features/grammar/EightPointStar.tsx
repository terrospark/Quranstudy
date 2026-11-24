import Svg, { Path } from 'react-native-svg';

/**
 * The eight-point star of two overlapping squares (as in the Rub el Hizb), drawn as one
 * 16-point outline in a 24×24 box: outer points every 45°, inner corners between them.
 */
function starPath(): string {
  const c = 12;
  const outer = 11;
  const inner = outer * (Math.cos(Math.PI / 4) / Math.cos(Math.PI / 8));
  const pts: string[] = [];
  for (let k = 0; k < 16; k++) {
    const r = k % 2 === 0 ? outer : inner;
    const a = (k * Math.PI) / 8 - Math.PI / 2;
    pts.push(`${(c + r * Math.cos(a)).toFixed(2)} ${(c + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join(' L')} Z`;
}

const STAR = starPath();

/** Filled (a mastered topic) or outlined (the summary ornament). Decorative: hidden from screen readers. */
export function EightPointStar({ size, color, filled }: { size: number; color: string; filled?: boolean }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        d={STAR}
        fill={filled ? color : 'none'}
        stroke={color}
        strokeWidth={filled ? 1 : 1.25}
        strokeLinejoin="round"
      />
    </Svg>
  );
}
