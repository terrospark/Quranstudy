import { useIsFocused } from 'expo-router';
import { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { ZoomIn, ZoomOut } from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { haptics } from '../../haptics';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { SkyPalette } from '../orbits/skyPalette';
import { useReduceMotion } from '../orbits/useSkyMotion';
import type { MethodId } from './methods';
import type { Weekday } from './weekdayPlan';

const TAU = Math.PI * 2;
const WEEK: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

/** An SVG arc path, clockwise from angle a0 to a1 (radians, 0 = 3 o'clock). */
export function arcPath(cx: number, cy: number, r: number, a0: number, a1: number): string {
  // iOS crashes on NaN in a path, so a bad number draws nothing.
  if (![cx, cy, r, a0, a1].every(Number.isFinite)) return 'M0 0';
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

/** Angle of a weekday's segment centre: Sunday at the top, going clockwise. */
export const dayAngle = (d: Weekday): number => -Math.PI / 2 + (d * TAU) / 7;

/**
 * The week as a ring of seven tappable segments around the surah. Lit segments are learning days.
 * The thin inner ring shows the surah: the planned range in the accent, ayat already held in gold.
 */
export const WeekDial = memo(function WeekDial({
  size,
  weekdays,
  dayLabel,
  onToggle,
  range,
  held,
  sky,
  children,
}: {
  size: number;
  weekdays: readonly Weekday[];
  dayLabel: (d: Weekday) => string;
  onToggle: (d: Weekday) => void;
  /** Planned range as shares of the surah, 0..1. */
  range: { start: number; end: number };
  /** Share of the surah already memorized, 0..1. */
  held: number;
  sky: SkyPalette;
  children: React.ReactNode;
}) {
  const c = size / 2;
  const stroke = Math.round(size * 0.11);
  const R = c - stroke / 2 - 2;
  const inner = R - stroke / 2 - 16;
  const step = TAU / 7;
  const gap = 0.07;
  const on = new Set(weekdays);
  const top = -Math.PI / 2;
  const button = Math.max(44, stroke + 10);
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} pointerEvents="none">
        {WEEK.map((d) => {
          const mid = dayAngle(d);
          return (
            <Path
              key={d}
              d={arcPath(c, c, R, mid - step / 2 + gap, mid + step / 2 - gap)}
              stroke={on.has(d) ? sky.button : sky.chip}
              strokeWidth={stroke}
              strokeLinecap="round"
              fill="none"
            />
          );
        })}
        {/* Friday: a small gold mark outside its segment. */}
        <Circle
          cx={c + (R + stroke / 2 + 0.5) * Math.cos(dayAngle(5))}
          cy={c + (R + stroke / 2 + 0.5) * Math.sin(dayAngle(5))}
          r={2.5}
          fill={sky.gold}
        />
        <Circle cx={c} cy={c} r={inner} stroke={sky.line} strokeWidth={2} fill="none" />
        {range.end > range.start ? (
          <Path
            d={arcPath(c, c, inner, top + range.start * TAU, top + Math.min(range.end, 0.9999) * TAU)}
            stroke={sky.button}
            strokeOpacity={0.55}
            strokeWidth={4}
            strokeLinecap="round"
            fill="none"
          />
        ) : null}
        {held > 0 ? (
          <Path
            d={arcPath(c, c, inner - 7, top, top + Math.min(held, 0.9999) * TAU)}
            stroke={sky.gold}
            strokeWidth={2.5}
            strokeLinecap="round"
            fill="none"
          />
        ) : null}
      </Svg>
      {WEEK.map((d) => {
        const mid = dayAngle(d);
        const selected = on.has(d);
        return (
          <Pressable
            key={d}
            onPress={() => {
              haptics.select();
              onToggle(d);
            }}
            accessibilityRole="checkbox"
            accessibilityLabel={dayLabel(d)}
            accessibilityState={{ checked: selected }}
            style={[
              styles.dayHit,
              {
                width: button,
                height: button,
                borderRadius: button / 2,
                left: c + R * Math.cos(mid) - button / 2,
                top: c + R * Math.sin(mid) - button / 2,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
              style={[styles.dayText, { color: selected ? sky.buttonInk : sky.soft }]}
            >
              {dayLabel(d)}
            </Text>
          </Pressable>
        );
      })}
      <View style={[styles.centre, { left: c - inner + 14, top: c - inner + 14, width: (inner - 14) * 2, height: (inner - 14) * 2 }]}>
        {children}
      </View>
    </View>
  );
});

/** An ayah-end medallion: two overlapping squares with a dot, in gold. */
function Medallion({ color, size = 26 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 26 26">
      <G fill="none" stroke={color} strokeWidth={1.6}>
        <Rect x={6} y={6} width={14} height={14} rx={2} />
        <Rect x={6} y={6} width={14} height={14} rx={2} transform="rotate(45 13 13)" />
      </G>
      <Circle cx={13} cy={13} r={3} fill={color} />
    </Svg>
  );
}

/** One medallion per new ayah a day; they pop in and out as the count changes. */
export function PaceBeads({ count, sky }: { count: number; sky: SkyPalette }) {
  const beads = Array.from({ length: count }, (_, i) => i);
  return (
    <View style={styles.beads} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {beads.map((i) => (
        <Animated.View key={i} entering={ZoomIn.springify().damping(12)} exiting={ZoomOut.duration(150)}>
          <Medallion color={sky.gold} />
        </Animated.View>
      ))}
    </View>
  );
}

/** A clock that ticks while the screen is in view and motion is allowed; null when still. */
export function useDemoTick(active: boolean, ms = 650): number | null {
  const focused = useIsFocused();
  const reduce = useReduceMotion();
  const running = active && focused && !reduce;
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setTick((t) => t + 1), ms);
    return () => clearInterval(id);
  }, [running, ms]);
  return running ? tick : null;
}

const THREE = [[0], [1], [2], [0, 1], [1, 2], [0, 1, 2], [0, 1, 2]];

/**
 * A tiny looping picture of how a method works. Still (showing the whole method) unless `tick` is a number.
 */
export function MethodDemo({ method, tick, sky }: { method: MethodId; tick: number | null; sky: SkyPalette }) {
  if (method === 'counter') {
    return (
      <Text style={[styles.counter, { color: sky.button }]} maxFontSizeMultiplier={1}>
        {tick === null ? '×' : String((tick % 21) + 1)}
      </Text>
    );
  }
  const n = method === 'kuttab' ? 5 : 3;
  const width = n === 5 ? 150 : 120;
  const xs = Array.from({ length: n }, (_, i) => 14 + (i * (width - 28)) / (n - 1));
  let lit: Set<number>;
  let big = false;
  if (tick === null) {
    lit = new Set(xs.map((_, i) => i));
  } else if (method === 'threeByThree') {
    lit = new Set(THREE[tick % THREE.length]);
  } else {
    const k = Math.floor(tick / 2) % 7;
    lit = new Set(Array.from({ length: Math.min(k, 5) }, (_, i) => i));
    if (k < 5 && tick % 2) lit.add(k);
    big = k >= 5;
  }
  return (
    <Svg width={width} height={32}>
      {xs.map((x, i) => (
        <Circle key={i} cx={x} cy={16} r={big ? 8 : 7} fill={sky.button} opacity={lit.has(i) ? 1 : 0.22} />
      ))}
    </Svg>
  );
}

/** Lit part of the moon for a Hijri day (1–30): a crescent waxing to full and waning back. */
const SYNODIC_DAYS = 29.530588853;
/** A known new moon: 6 January 2000, 18:14 UTC. */
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);

/** Days since the last new moon (0 to 29.5) at noon UTC on a YYYY-MM-DD date. */
export function moonAge(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const days = (Date.UTC(y, m - 1, d, 12) - NEW_MOON_MS) / 86_400_000;
  const age = ((days % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS;
  return Number.isFinite(age) ? age : 0;
}

/** The moon as it looks that night: its age in days since the new moon. */
export function Moon({ age, sky, size = 24 }: { age: number; sky: SkyPalette; size?: number }) {
  // A bad number must never reach the SVG path: the native parser crashes on NaN.
  const phase = Number.isFinite(age) ? (((age % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS) / SYNODIC_DAYS : 0.5;
  const k = Math.cos(phase * TAU);
  const waxing = phase < 0.5;
  const rx = Math.abs(k) * 11;
  const lit = `M13 2 A11 11 0 0 ${waxing ? 1 : 0} 13 24 A${rx.toFixed(2)} 11 0 0 ${k > 0 === waxing ? 0 : 1} 13 2`;
  return (
    <Svg width={size} height={size} viewBox="0 0 26 26">
      <Circle cx={13} cy={13} r={11} fill={sky.base} stroke={sky.line} strokeWidth={1.2} />
      <Path d={lit} fill={sky.gold} opacity={0.9} />
    </Svg>
  );
}

/** A five-pointed star for the finishing day. */
export function FinishStar({ sky, size = 24 }: { sky: SkyPalette; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 26 26">
      <Path d="M13 1l3.2 8.1 8.6.6-6.6 5.5 2.1 8.4L13 19l-7.3 4.6 2.1-8.4L1.2 9.7l8.6-.6z" fill={sky.gold} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  dayHit: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  dayText: { fontFamily: 'Inter-SemiBold', fontSize: 12.5, lineHeight: 16 },
  centre: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  beads: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
  },
  counter: { fontFamily: 'Inter-SemiBold', fontSize: 28, lineHeight: 34, fontVariant: ['tabular-nums'] },
});
