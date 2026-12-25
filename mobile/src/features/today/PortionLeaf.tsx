import { useId, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { isRtlLayout } from '../../i18n/layoutDirection';
import { blend, contrast } from '../../theme/contrast';
import { mix, type Lacquer } from '../../theme/lacquer';
import type { Jariya } from '../../theme/palettes';
import { useJariya } from '../../theme/theme';
import { clamp01 } from '../../ui/primitives/arc';
import { useFill } from '../../ui/primitives/useFill';
import { useLacquer } from '../adhkar/Lacquer';
import { HERO_RADIUS, starPath } from './HeroBackdrop';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The star button, and where its middle lies: the drawing and both hosts place it by these. */
export const STAR_SIZE = 64;
export const STAR_CENTRE_Y = 57;
export const STAR_INSET = 6.5;
/** The coloured margin beyond the page, on the star's side; what lies under the star stops short of it. */
export const LEAF_MARGIN = 42;
/** With this the star is in the middle of the shortest card. */
export const LEAF_MIN_HEIGHT = STAR_CENTRE_Y * 2;

const PAGE_INSET = 8;
const RULE_INSET = 4.5;
const RULE_RADIUS = HERO_RADIUS - RULE_INSET;
/** The rule starts and ends in the middle of the star, so this much of each end is out of sight. */
const UNDER_STAR = 33;
/** Longer than the rounding in the measured length, so a finished rule closes. */
const SPARE = 9;
const FINIAL_FROM = 140;

/** The leaf gold: the theme's gold, lightened until it shows (3 to 1) on the margin. */
export function leafGold(j: Pick<Jariya, 'gold' | 'bg'>, l: Pick<Lacquer, 'fill'>): string {
  const gold = blend(j.gold, j.bg);
  const shows = (c: string) => l.fill.every((ground) => contrast(c, ground) >= 3);
  let m = 0;
  while (m < 1 && !shows(mix(gold, '#FFFFFF', m))) m = Math.min(1, m + 0.02);
  return mix(gold, '#FFFFFF', m);
}

/** What is written on the page of the portion card. */
export function pageColours(j: Jariya) {
  const page = blend(j.card, j.bg);
  return { page, ink: j.ink, soft: j.soft, action: j.accent, mark: j.goldText, pill: blend(j.goldFaint, page) };
}

/** The gold rule around the page, from the star's middle, over the top and back round to it. */
export function rulePath(w: number, h: number, star: boolean): { d: string; length: number } {
  const r = RULE_RADIUS;
  const x0 = RULE_INSET;
  const y0 = RULE_INSET;
  const x1 = star ? w - STAR_INSET - STAR_SIZE / 2 : w - RULE_INSET;
  const y1 = h - RULE_INSET;
  const from = star ? STAR_CENTRE_Y : h / 2;
  const d =
    `M${x1} ${from}V${y0 + r}A${r} ${r} 0 0 0 ${x1 - r} ${y0}H${x0 + r}A${r} ${r} 0 0 0 ${x0} ${y0 + r}` +
    `V${y1 - r}A${r} ${r} 0 0 0 ${x0 + r} ${y1}H${x1 - r}A${r} ${r} 0 0 0 ${x1} ${y1 - r}V${from}`;
  return { d, length: 2 * (x1 - x0) + 2 * (y1 - y0) - 8 * r + 2 * Math.PI * r };
}

/** How much of the rule is gilded at `value` (0 to 1): the first ayah already shows past the star. */
export function gilded(value: number, length: number): number {
  'worklet';
  if (value <= 0.001) return 0;
  if (value >= 0.999) return length + SPARE;
  return UNDER_STAR + value * (length - 2 * UNDER_STAR);
}

/** The gilding laid so far, and the bead that marks "read to here". */
function Gilding({ d, length, value, gold }: { d: string; length: number; value: number; gold: string }) {
  const fill = useFill(value);
  const dash = length + SPARE;
  const rule = useAnimatedProps(() => ({
    strokeDashoffset: dash - gilded(fill.value, length),
    opacity: fill.value <= 0.001 ? 0 : 1,
  }));
  const dot = 0.01;
  const bead = useAnimatedProps(() => ({
    strokeDashoffset: dot + 2 * dash - gilded(fill.value, length),
    opacity: fill.value <= 0.001 || fill.value >= 0.999 ? 0 : 1,
  }));
  return (
    <>
      <AnimatedPath testID="portion-gilding" d={d} fill="none" stroke={gold} strokeWidth={3} strokeLinecap="round" strokeDasharray={[dash, dash]} animatedProps={rule} />
      <AnimatedPath d={d} fill="none" stroke={gold} strokeWidth={8} strokeLinecap="round" strokeDasharray={[dot, 2 * dash]} animatedProps={bead} />
    </>
  );
}

/**
 * The Daily Portion card's drawing: a page in its coloured binding, framed by a gold rule that is
 * gilded as the portion is read and closes when it is done. Under Increase Contrast and Minimal the
 * colours go flat but the rule stays, because it carries the progress. `value` null draws a card with
 * no portion: an even margin and no star. Hidden from screen readers; the words say the same.
 */
export function PortionLeaf({ value }: { value: number | null }) {
  const j = useJariya();
  const l = useLacquer();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [{ w, h }, setBox] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox((was) => (was.w === width && was.h === height ? was : { w: width, h: height }));
  };
  const star = value !== null;
  const v = clamp01(value ?? 0);
  const done = v >= 1;
  const { d, length } = useMemo(() => rulePath(w, h, star), [w, h, star]);
  const gold = useMemo(() => leafGold(j, l), [j, l]);
  const stemX = w - 19;
  const stemTop = STAR_CENTRE_Y + 38;
  const stemFoot = h - 22;
  return (
    <View
      testID="portion-leaf"
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={onLayout}
      style={[StyleSheet.absoluteFill, { borderRadius: HERO_RADIUS, overflow: 'hidden', backgroundColor: l.ground }]}
    >
      {w > 0 && h > 0 ? (
        <Svg width={w} height={h}>
          <Defs>
            <LinearGradient id={`${id}m`} x1="0.4" y1="0" x2="0.6" y2="1">
              <Stop offset={0} stopColor={l.fill[0]} />
              <Stop offset={0.46} stopColor={l.fill[1]} />
              <Stop offset={1} stopColor={l.fill[2]} />
            </LinearGradient>
          </Defs>
          <Rect width={w} height={h} fill={`url(#${id}m)`} />
          {/* The page opens from the other side in Arabic, so the whole drawing is turned over. */}
          <G testID="portion-leaf-side" transform={isRtlLayout() ? `matrix(-1 0 0 1 ${w} 0)` : undefined}>
            <Rect
              x={PAGE_INSET}
              y={PAGE_INSET}
              width={Math.max(0, w - PAGE_INSET - (star ? LEAF_MARGIN : PAGE_INSET))}
              height={Math.max(0, h - 2 * PAGE_INSET)}
              rx={HERO_RADIUS - PAGE_INSET}
              fill={blend(j.card, j.bg)}
            />
            <Path d={d} fill="none" stroke={gold} strokeOpacity={0.55} strokeWidth={1} />
            {star && h > FINIAL_FROM ? (
              <G opacity={done ? 1 : 0.55}>
                <Path d={`M${stemX} ${stemTop}V${stemFoot}`} stroke={gold} strokeOpacity={0.7} strokeWidth={1} />
                <Circle cx={stemX} cy={stemTop} r={1.8} fill={gold} />
                <Circle cx={stemX} cy={stemFoot} r={1.8} fill={gold} />
                <Path d={starPath(stemX, (stemTop + stemFoot) / 2, 7)} fill={done ? gold : l.ground} stroke={gold} strokeWidth={1} />
              </G>
            ) : null}
            {star ? <Gilding d={d} length={length} value={v} gold={gold} /> : null}
          </G>
        </Svg>
      ) : null}
    </View>
  );
}

/**
 * The card's one button: a gilt disc in an eight-point star, solid gold once the portion is done. An
 * arrow, not a play symbol: play means the recitation in this app. Drawing only; whoever hosts it
 * takes the tap and says what it does.
 */
export function PortionStar({ done }: { done: boolean }) {
  const j = useJariya();
  const l = useLacquer();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const gold = useMemo(() => leafGold(j, l), [j, l]);
  const c = STAR_SIZE / 2;
  return (
    <View pointerEvents="none" style={styles.star}>
      <Svg width={STAR_SIZE} height={STAR_SIZE}>
        <Defs>
          <LinearGradient id={`${id}d`} x1="0" y1="0" x2="0.7" y2="1">
            <Stop offset={0} stopColor={l.flap[0]} />
            <Stop offset={0.42} stopColor={l.flap[1]} />
            <Stop offset={1} stopColor={l.flap[2]} />
          </LinearGradient>
        </Defs>
        <Path testID={done ? 'portion-star-done' : 'portion-star-open'} d={starPath(c, c, c - 1)} fill={done ? gold : l.ground} stroke={gold} strokeWidth={1.25} />
        <Circle cx={c} cy={c} r={23.5} fill={`url(#${id}d)`} stroke={l.ground} strokeWidth={1.5} />
        {/* Part of the drawing, not an icon laid over it: on the web the drawing would cover the icon. */}
        <Path
          testID="portion-star-arrow"
          d={isRtlLayout() ? `M${c + 3.5},${c - 7}l-7,7l7,7` : `M${c - 3.5},${c - 7}l7,7l-7,7`}
          fill="none"
          stroke={l.onFlap}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  star: { width: STAR_SIZE, height: STAR_SIZE },
});
