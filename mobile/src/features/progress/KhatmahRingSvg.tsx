import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Polygon, Stop } from 'react-native-svg';
import { arcPath, polar } from '../../ui/primitives/arc';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { type as fonts } from '../../theme/type';
import { isJuzComplete } from './quranIndex';

const SEGMENTS = 30;
const GAP = 2.6; // degrees between juz

export interface KhatmahRingColors {
  gold: string;
  goldDeep: string;
  track: string;
  ink: string;
  muted: string;
}

/** Points of an eight-pointed star (rub' el hizb outline) centred on cx, cy. */
export function starPoints(cx: number, cy: number, r: number, turn = 0): string {
  const inner = r * 0.765;
  const pts: string[] = [];
  for (let i = 0; i < 16; i++) {
    const p = polar(cx, cy, i % 2 === 0 ? r : inner, i * 22.5 + turn);
    pts.push(`${p.x},${p.y}`);
  }
  return pts.join(' ');
}

type Props = {
  juz: readonly number[];
  size: number;
  colors: KhatmahRingColors;
  title: string;
  caption: string;
  label: string;
};

/**
 * The 30-juz khatmah ring drawn with react-native-svg: Android, Expo Go, and any iOS build
 * without the native JariyaUI view. Same geometry as the SwiftUI ring, without the motion.
 */
export function KhatmahRingSvg({ juz, size, colors, title, caption, label }: Props) {
  const stroke = size * 0.06;
  const r = (size - stroke * 2.4) / 2;
  const c = size / 2;
  const span = 360 / SEGMENTS;
  return (
    <View
      testID="khatmah-ring-svg"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={{ width: size, height: size }}
    >
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id="khatmahGold" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors.goldDeep} />
            <Stop offset="0.45" stopColor={colors.gold} />
            <Stop offset="0.6" stopColor={colors.gold} stopOpacity={0.8} />
            <Stop offset="1" stopColor={colors.goldDeep} />
          </LinearGradient>
        </Defs>
        <Polygon points={starPoints(c, c, r * 0.31)} fill="none" stroke={colors.gold} strokeOpacity={0.35} strokeWidth={1.2} />
        <Polygon points={starPoints(c, c, r * 0.31, 11.25)} fill="none" stroke={colors.gold} strokeOpacity={0.18} strokeWidth={1} />
        {Array.from({ length: SEGMENTS }, (_, i) => {
          const start = i * span + GAP / 2;
          return (
            <Path key={`t${i}`} d={arcPath(c, c, r, start, span - GAP)} stroke={colors.track} strokeWidth={stroke} fill="none" />
          );
        })}
        {Array.from({ length: SEGMENTS }, (_, i) => {
          const v = Math.min(1, Math.max(0, juz[i] ?? 0));
          if (v <= 0.002) return null;
          return (
            <Path
              key={`f${i}`}
              d={arcPath(c, c, r, i * span + GAP / 2, (span - GAP) * v)}
              stroke="url(#khatmahGold)"
              strokeWidth={stroke}
              fill="none"
            />
          );
        })}
        {Array.from({ length: SEGMENTS }, (_, i) => {
          if (!isJuzComplete(juz[i] ?? 0)) return null;
          const p = polar(c, c, r + stroke * 1.05, (i + 0.5) * span);
          return (
            <Polygon
              key={`s${i}`}
              testID="khatmah-star"
              points={starPoints(p.x, p.y, stroke * 0.62)}
              fill="url(#khatmahGold)"
              stroke={colors.goldDeep}
              strokeOpacity={0.6}
              strokeWidth={0.6}
            />
          );
        })}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.centre]} pointerEvents="none">
        <Text style={[styles.title, { color: colors.ink, fontSize: size * 0.15 }]}>{title}</Text>
        {caption ? (
          <Text style={[styles.caption, { color: colors.muted, fontSize: Math.max(11, size * 0.058), maxWidth: r * 1.3 }]}>{caption}</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.display, fontVariant: ['tabular-nums'] },
  caption: { fontFamily: fonts.uiMedium, textAlign: 'center' },
});
