import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useJariya } from '../../theme/theme';
import { useDecorStrength } from '../../ui/a11y';

/** The eight-point star (two squares turned 45° apart) as one outline, centred on (cx, cy). */
export function starPath(cx: number, cy: number, r: number): string {
  const inner = r * (Math.SQRT1_2 / Math.cos(Math.PI / 8));
  const points: string[] = [];
  for (let i = 0; i < 16; i += 1) {
    const radius = i % 2 === 0 ? r : inner;
    const angle = (Math.PI / 8) * i - Math.PI / 2;
    points.push(`${(cx + radius * Math.cos(angle)).toFixed(2)},${(cy + radius * Math.sin(angle)).toFixed(2)}`);
  }
  return `M${points.join('L')}Z`;
}

const TILE = 40;
const TILE_STAR = starPath(TILE / 2, TILE / 2, 11);
const MEDALLION = [starPath(0, 0, 92), starPath(0, 0, 66), starPath(0, 0, 40)];

interface Props {
  /** The hero's text colour: the lattice is drawn in it, faintly, so it never fights the words. */
  ink: string;
  /** The theme's metal (gold, champagne, copper): the glow in the corner. */
  metal: string;
}

/**
 * What sits behind the portion hero's glass: a faint eight-point-star lattice, a larger medallion
 * cut off at the trailing corner, a warm glow of the theme's metal and a sheen along the top edge.
 * Decoration only: hidden from VoiceOver and TalkBack, and dropped under Increase Contrast.
 */
export function HeroBackdrop({ ink, metal }: Props) {
  const { highContrast } = useJariya();
  const k = useDecorStrength();
  const [width, setWidth] = useState(0);
  if (highContrast || k === 0) return null;
  return (
    <View
      testID="hero-backdrop"
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={StyleSheet.absoluteFill}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="lattice" width={TILE} height={TILE} patternUnits="userSpaceOnUse">
            <Path d={TILE_STAR} fill="none" stroke={ink} strokeOpacity={0.07 * k} strokeWidth={1} />
          </Pattern>
          <RadialGradient id="glow" cx="100%" cy="0%" r="75%">
            <Stop offset="0" stopColor={metal} stopOpacity={0.32 * k} />
            <Stop offset="1" stopColor={metal} stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.14} />
            <Stop offset="0.35" stopColor="#FFFFFF" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#lattice)" />
        <Rect width="100%" height="100%" fill="url(#glow)" />
        {width > 0 ? (
          <G transform={`translate(${width - 24} 24)`}>
            {MEDALLION.map((d, i) => (
              <Path key={d} d={d} fill="none" stroke={metal} strokeOpacity={(0.3 - i * 0.07) * k} strokeWidth={1.2} />
            ))}
          </G>
        ) : null}
        <Rect width="100%" height="100%" fill="url(#sheen)" />
      </Svg>
    </View>
  );
}
