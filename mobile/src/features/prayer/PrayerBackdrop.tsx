import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, G, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';
import { starPath } from '../today/HeroBackdrop';
import { isRtlLayout } from '../../i18n/layoutDirection';
import { blend, contrast, withAlpha } from '../../theme/contrast';
import type { Jariya } from '../../theme/palettes';
import { useJariya } from '../../theme/theme';
import { useDecorStrength } from '../../ui/a11y';
import { instantToWallTime, PRAYER_NAMES, type PrayerName } from './times';

/**
 * Where the day stands between Fajr and Isha, 0 to 1, or null at night (before Fajr or after Isha).
 * Both must be on the same clock: see `skyNow`.
 */
export function dayProgress(times: Partial<Record<PrayerName, Date>>, now: Date): number | null {
  const fajr = times.Fajr?.getTime();
  const isha = times.Isha?.getTime();
  if (fajr === undefined || isha === undefined || isha <= fajr) return null;
  const t = now.getTime();
  if (t < fajr || t > isha) return null;
  return (t - fajr) / (isha - fajr);
}

const DAY_MS = 86_400_000;

/**
 * What is in the sky now, and how far along the arc: the sun from Fajr to Isha, the moon from Isha to
 * the next Fajr. Prayer times are kept as the city's wall clock, so with a `timeZone` the instant `now`
 * is read on that clock first. Yesterday's Isha and tomorrow's Fajr are taken as today's, a day apart:
 * they differ by a minute or two, which the arc cannot show.
 */
export function skyNow(
  times: Partial<Record<PrayerName, Date>>,
  now: Date,
  timeZone?: string,
): { body: 'sun' | 'moon'; t: number } | null {
  const fajr = times.Fajr?.getTime();
  const isha = times.Isha?.getTime();
  if (fajr === undefined || isha === undefined || isha <= fajr || isha >= fajr + DAY_MS) return null;
  const clock = timeZone ? instantToWallTime(now, timeZone) : now;
  // Before Fajr it is still last night: look at it as the end of a day that began at the last Fajr.
  const at = clock.getTime() < fajr ? new Date(clock.getTime() + DAY_MS) : clock;
  const day = dayProgress(times, at);
  if (day !== null) return { body: 'sun', t: day };
  const t = (at.getTime() - isha) / (fajr + DAY_MS - isha);
  return { body: 'moon', t: Math.min(1, Math.max(0, t)) };
}

/** Where the arc starts and ends, as a share of the card's height: just above the row of prayers. */
const HORIZON = 0.31;

/**
 * The point on the arc at progress t: the part of an ellipse that stands above the prayers, so the
 * filled tile of the next prayer never covers the sun or the moon.
 */
export function arcPoint(t: number, width: number, height: number) {
  const rx = width / 2 - 18;
  const ry = height * 0.46;
  const centre = height * 0.6;
  const rise = Math.asin((0.6 - HORIZON) / 0.46);
  const angle = Math.PI - rise - t * (Math.PI - 2 * rise);
  return { x: width / 2 + rx * Math.cos(angle), y: centre - ry * Math.sin(angle), rx, ry };
}

const TILE = 36;
const TILE_STAR = starPath(TILE / 2, TILE / 2, 9);
/**
 * Where no words lie over the arc, in points at normal text size, since words do not grow with the card:
 * past the end of the title, short of the Qibla button, and above the line under the title.
 */
const OPEN_SKY = { afterTitle: 136, beforeQibla: 126, lowest: 31 };
/** Past this text size the title reaches the middle, so no stretch is clear of words. */
const OPEN_SKY_MAX_FONT_SCALE = 1.3;
/** The most the sun or moon shows while words lie over it. */
const BEHIND_WORDS = 0.55;
const GLOW = 0.28;
const SUN = 0.8;
const MOON = 0.7;

/** Whether a point is clear of the words; in Arabic the title and the button change sides. */
export function inOpenSky(at: { x: number; y: number }, width: number, rtl: boolean, fontScale = 1): boolean {
  const x = rtl ? width - at.x : at.x;
  const grown = Math.max(1, fontScale);
  return x >= OPEN_SKY.afterTitle * grown && x <= width - OPEN_SKY.beforeQibla * grown && at.y <= OPEN_SKY.lowest;
}

/** The card under the middle of the sun, the strongest it gets, when it is drawn at `opacity`. */
export function underMarker(j: Jariya, opacity: number): string {
  const gold = 1 - (1 - GLOW) * (1 - SUN);
  return blend(withAlpha(j.gold, gold * opacity), j.card);
}

/**
 * How strongly the sun or moon is drawn while words lie over it: as much as leaves the title, the line
 * under it and the Qibla button (`accent`, which a Learner may pick) at 4.5 in this theme.
 */
export function behindWords(j: Jariya, accent: string = j.accent): number {
  const inks = [j.ink, j.muted, accent].filter((ink) => contrast(ink, j.card) >= 4.5);
  for (let opacity = BEHIND_WORDS; opacity > 0; opacity -= 0.01) {
    const ground = underMarker(j, opacity);
    if (inks.every((ink) => contrast(ink, ground) >= 4.5)) return opacity;
  }
  return 0;
}

/** The crescent leans with the arc: this many degrees either way at its two ends. */
const MOON_LEAN = 28;
/** A crescent: a full disc with a smaller disc cut out towards the top-right. */
const CRESCENT = 'M0,-9A9,9 0 1 0 9,0A7,7 0 1 1 0,-9Z';
const SUN_EDGE = 'M6,0A6,6 0 1 1 -6,0A6,6 0 1 1 6,0Z';

interface Props {
  times: Partial<Record<PrayerName, Date>>;
  now?: Date;
  /** The zone the times are written in; without one they are taken as true instants. */
  timeZone?: string;
  /** The Qibla button's colour, when the Learner has picked one. */
  accent?: string;
}

/**
 * What sits behind the prayer card: a faint star lattice, the day's arc from Fajr to Isha with a tick
 * for each prayer, and the sun on it now (at night the moon, on the same arc) with a glow in the theme's metal.
 * Decoration only: hidden from screen readers, and dropped under Increase Contrast.
 */
export function PrayerBackdrop({ times, now = new Date(), timeZone, accent }: Props) {
  const j = useJariya();
  const k = useDecorStrength();
  const { fontScale } = useWindowDimensions();
  const [size, setSize] = useState({ width: 0, height: 0 });
  if (j.highContrast || k === 0) return null;
  const { width, height } = size;
  const sky = skyNow(times, now, timeZone);
  const fajr = times.Fajr?.getTime();
  const isha = times.Isha?.getTime();
  const span = fajr !== undefined && isha !== undefined && isha > fajr ? isha - fajr : null;
  // At night only the two ends mean anything: Isha, where the moon rises, and Fajr, where it sets.
  const ticks =
    span === null
      ? []
      : sky?.body === 'moon'
      ? [0, 1]
      : PRAYER_NAMES.map((name) => {
          const at = times[name]?.getTime();
          return at === undefined ? null : Math.min(1, Math.max(0, (at - (fajr as number)) / span));
        }).filter((t): t is number => t !== null);
  const marker = width > 0 && sky ? arcPoint(sky.t, width, height) : null;
  const open = marker !== null && fontScale <= OPEN_SKY_MAX_FONT_SCALE && inOpenSky(marker, width, isRtlLayout(), fontScale);
  const lean = sky?.body === 'moon' ? (sky.t - 0.5) * 2 * MOON_LEAN : 0;
  const arc = width > 0 ? { from: arcPoint(0, width, height), to: arcPoint(1, width, height) } : null;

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
            <Stop offset="0" stopColor={j.gold} stopOpacity={GLOW} />
            <Stop offset="1" stopColor={j.gold} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#prayer-lattice)" />
        {arc ? (
          <Path
            testID="prayer-day-arc"
            d={`M${arc.from.x},${arc.from.y}A${arc.from.rx},${arc.from.ry} 0 0 1 ${arc.to.x},${arc.to.y}`}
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
              return <Circle testID="prayer-tick" key={t} cx={p.x} cy={p.y} r={2.2} fill={j.gold} fillOpacity={0.45} />;
            })
          : null}
        {marker && sky ? (
          <G testID="prayer-marker" transform={`translate(${marker.x} ${marker.y}) rotate(${lean})`}>
            <G testID="prayer-marker-fill" opacity={open ? 1 : behindWords(j, accent)}>
              <Circle r={34} fill="url(#prayer-glow)" />
              {sky.body === 'moon' ? (
                <Path testID="prayer-moon" d={CRESCENT} fill={j.gold} fillOpacity={MOON} />
              ) : (
                <Circle testID="prayer-sun" r={6} fill={j.gold} fillOpacity={SUN} />
              )}
            </G>
            {open ? null : (
              // A fill strong enough to notice would drown the words, so a hairline carries the shape.
              <Path testID="prayer-marker-outline" d={sky.body === 'moon' ? CRESCENT : SUN_EDGE} fill="none" stroke={j.gold} strokeOpacity={0.85} strokeWidth={1.1} strokeLinejoin="round" />
            )}
          </G>
        ) : null}
      </Svg>
    </View>
  );
}
