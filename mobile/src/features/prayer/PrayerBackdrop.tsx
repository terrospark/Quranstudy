import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, G, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';
import { starPath } from '../today/HeroBackdrop';
import { useJariya } from '../../theme/theme';
import { useDecorStrength } from '../../ui/a11y';
import { PRAYER_NAMES, type PrayerName } from './times';

/**
 * Where the day stands between Fajr and Isha, 0 to 1, or null at night (before Fajr or after Isha).
 * The sun rides the arc during the day; at night a crescent takes its place.
 */
export function dayProgress(times: Partial<Record<PrayerName, Date>>, now: Date): number | null {
  const fajr = times.Fajr?.getTime();
  const isha = times.Isha?.getTime();
  if (fajr === undefined || isha === undefined || isha <= fajr) return null;
  const t = now.getTime();
  if (t < fajr || t > isha) return null;
  return (t - fajr) / (isha - fajr);
}

/** The point on the day arc at progress t: an ellipse from the leading to the trailing edge. */
export function arcPoint(t: number, width: number, height: number) {
  const rx = width / 2 - 18;
  const ry = height * 0.46;
  const base = height * 0.6;
  const angle = Math.PI * (1 - t);
  return { x: width / 2 + rx * Math.cos(angle), y: base - ry * Math.sin(angle), rx, ry, base };
}

const TILE = 36;
const TILE_STAR = starPath(TILE / 2, TILE / 2, 9);
/** The night moon stands at the top of the arc: clear of the Qibla button, whichever side that is on. */
export const moonPoint = (width: number) => ({ x: width / 2, y: 22 });
/** Past this text size the card's title reaches the middle, so the moon is left out. */
const MOON_MAX_FONT_SCALE = 1.3;
/** A crescent: a full disc with a smaller disc cut out towards the top-right. */
const CRESCENT = 'M0,-9A9,9 0 1 0 9,0A7,7 0 1 1 0,-9Z';

interface Props {
  times: Partial<Record<PrayerName, Date>>;
  now?: Date;
}

/**
 * What sits behind the prayer card: a faint star lattice, the day's arc from Fajr to Isha with a tick
 * for each prayer, and the sun on it now (a crescent at night) with a glow in the theme's metal.
 * Decoration only: hidden from screen readers, and dropped under Increase Contrast.
 */
export function PrayerBackdrop({ times, now = new Date() }: Props) {
  const j = useJariya();
  const k = useDecorStrength();
  const { fontScale } = useWindowDimensions();
  const [size, setSize] = useState({ width: 0, height: 0 });
  if (j.highContrast || k === 0) return null;
  const { width, height } = size;
  const progress = dayProgress(times, now);
  const fajr = times.Fajr?.getTime();
  const isha = times.Isha?.getTime();
  const span = fajr !== undefined && isha !== undefined && isha > fajr ? isha - fajr : null;
  const ticks =
    span === null
      ? []
      : PRAYER_NAMES.map((name) => {
          const at = times[name]?.getTime();
          return at === undefined ? null : Math.min(1, Math.max(0, (at - (fajr as number)) / span));
        }).filter((t): t is number => t !== null);
  const moon = fontScale <= MOON_MAX_FONT_SCALE ? moonPoint(width) : null;
  const marker = width > 0 ? (progress === null ? moon : arcPoint(progress, width, height)) : null;
  const arc = width > 0 ? arcPoint(0, width, height) : null;

  return (
    <View
      testID="prayer-backdrop"
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
      style={StyleSheet.absoluteFill}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="prayer-lattice" width={TILE} height={TILE} patternUnits="userSpaceOnUse">
            <Path d={TILE_STAR} fill="none" stroke={j.ink} strokeOpacity={0.05 * k} strokeWidth={1} />
          </Pattern>
          <RadialGradient id="prayer-glow" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={j.gold} stopOpacity={Math.min(1, 0.4 * k)} />
            <Stop offset="1" stopColor={j.gold} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#prayer-lattice)" />
        {arc ? (
          <Path
            testID="prayer-day-arc"
            d={`M${arc.x},${arc.base}A${arc.rx},${arc.ry} 0 0 1 ${width - 18},${arc.base}`}
            fill="none"
            stroke={j.gold}
            strokeOpacity={Math.min(1, 0.28 * k)}
            strokeWidth={1.2}
            strokeDasharray="3 5"
          />
        ) : null}
        {width > 0
          ? ticks.map((t) => {
              const p = arcPoint(t, width, height);
              return <Circle key={t} cx={p.x} cy={p.y} r={2.2} fill={j.gold} fillOpacity={0.45} />;
            })
          : null}
        {marker ? (
          <G transform={`translate(${marker.x} ${marker.y})`}>
            <Circle r={34} fill="url(#prayer-glow)" />
            {progress === null ? (
              <Path testID="prayer-moon" d={CRESCENT} fill={j.gold} fillOpacity={0.7} />
            ) : (
              <Circle testID="prayer-sun" r={6} fill={j.gold} fillOpacity={0.8} />
            )}
          </G>
        ) : null}
      </Svg>
    </View>
  );
}
