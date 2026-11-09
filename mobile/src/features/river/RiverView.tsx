import { useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import type { Jariya } from '../../theme/palettes';
import { FADE_MS } from '../../theme/motion';
import { useJariya } from '../../theme/theme';
import { useA11y, useIsActive } from '../../ui/a11y';
import type { StreamFill } from './fill';
import { RIVER_HEIGHT, riverLayout } from './layout';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedG = Animated.createAnimatedComponent(G);

const LABEL_W = 110;
const STREAM_W = 10;
const DOT_W = 6;
const DOTS = '2 10';
const RIVER_W = 12;
const RIVER_GLOW_W = 30;
/** Dash + gap of the flow overlay; the loop moves it by exactly one period so it never jumps. */
const FLOW_DASH = '12 36';
const FLOW_PERIOD = 48;
const FLOW_MS = 2400;

export interface RiverLearner {
  id: string;
  name: string;
  fill: StreamFill | null;
  /** True while this learner's day has not loaded (or failed): the label shows only the name. */
  unknown?: boolean;
}

interface Props {
  learners: RiverLearner[];
  activeId: string | null;
  onPick: (id: string) => void;
}

/** Stream colours in order, repeating: the accent, then the two companions. */
export const streamColour = (j: Jariya, i: number) => [j.accent, j.stream2, j.stream3][i % 3];

/** Length of a layout path (`M x y L x y` or `M x y C x1 y1 x2 y2 x y`), sampled. */
export function pathLength(d: string): number {
  const n = d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  if (n.length === 4) return Math.hypot(n[2] - n[0], n[3] - n[1]);
  if (n.length !== 8) return 0;
  const [x0, y0, x1, y1, x2, y2, x3, y3] = n;
  const at = (t: number, a: number, b: number, c: number, e: number) =>
    (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * e;
  let len = 0;
  let px = x0;
  let py = y0;
  for (let i = 1; i <= 32; i++) {
    const t = i / 32;
    const x = at(t, x0, x1, x2, x3);
    const y = at(t, y0, y1, y2, y3);
    len += Math.hypot(x - px, y - py);
    px = x;
    py = y;
  }
  return len;
}

function detail(l: RiverLearner): string | null {
  if (l.unknown) return null;
  if (!l.fill) return copy.noGoal;
  const { done, goal, fraction, unit } = l.fill;
  // A day the server marked complete keeps its raw count; say it joined instead of "3 of 10".
  if (fraction >= 1 && done < goal) return copy.joinedRiver;
  return `${done} of ${goal} ${copy.unitLabel(goal, unit)}`;
}

/** Each learner's stream filling as they read, merging into one river. */
export function RiverView({ learners, activeId, onPick }: Props) {
  const j = useJariya();
  const { width } = useWindowDimensions();
  const { reduceMotion } = useA11y();
  const active = useIsActive();
  const layout = useMemo(() => riverLayout(learners.length, width), [learners.length, width]);
  const shown = learners.slice(0, layout.streams.length);
  const lengths = useMemo(() => layout.streams.map((s) => pathLength(s.d)), [layout]);

  // One clock moves the dashes along the river; it never runs hidden or under Reduce Motion.
  const flowing = active && !reduceMotion;
  const flow = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(flow);
    flow.set(0);
    if (!flowing) return;
    flow.set(withRepeat(withTiming(-FLOW_PERIOD, { duration: FLOW_MS, easing: Easing.linear }), -1));
    return () => cancelAnimation(flow);
  }, [flowing, flow]);
  const flowProps = useAnimatedProps(() => ({ strokeDashoffset: flow.value }));

  // When the active stream crosses to full, it turns from dotted to solid once.
  const join = useSharedValue(1);
  const joinProps = useAnimatedProps(() => ({ opacity: join.value }));
  const activeFraction = learners.find((l) => l.id === activeId)?.fill?.fraction ?? 0;
  const prev = useRef({ id: activeId, fraction: activeFraction });
  useEffect(() => {
    const before = prev.current;
    prev.current = { id: activeId, fraction: activeFraction };
    if (before.id !== activeId || before.fraction >= 1 || activeFraction < 1) return;
    if (reduceMotion) {
      join.set(1);
    } else {
      join.set(0);
      join.set(withTiming(1, { duration: FADE_MS }));
    }
    void haptics.success();
  }, [activeId, activeFraction, reduceMotion, join]);

  const activeShown = shown.find((l) => l.id === activeId);
  const showHint = shown.length > 1 && !!activeShown?.fill && activeShown.fill.fraction < 1;

  return (
    <View testID="river">
      <View style={{ height: RIVER_HEIGHT }}>
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={StyleSheet.absoluteFill}
        >
          <Svg width={width} height={RIVER_HEIGHT}>
            <Path d={layout.river} stroke={j.accent} strokeOpacity={0.28} strokeWidth={RIVER_GLOW_W} strokeLinecap="round" fill="none" />
            {shown.map((l, i) => {
              const s = layout.streams[i];
              const colour = streamColour(j, i);
              const fraction = l.fill?.fraction ?? 0;
              const isActive = l.id === activeId;
              const len = lengths[i];
              const solid = (
                <Path
                  testID={`stream-fill-${l.id}`}
                  d={s.d}
                  stroke={colour}
                  strokeWidth={STREAM_W}
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={fraction >= 1 ? undefined : `${fraction * len} ${len}`}
                />
              );
              return (
                <G key={l.id} testID={`stream-${l.id}`}>
                  {isActive && (
                    <>
                      <Path testID={`stream-outline-${l.id}`} d={s.d} stroke={j.outline} strokeWidth={STREAM_W + 7} strokeLinecap="round" fill="none" />
                      <Path d={s.d} stroke={j.bg} strokeWidth={STREAM_W + 3} strokeLinecap="round" fill="none" />
                    </>
                  )}
                  {(fraction < 1 || isActive) && (
                    <Path
                      testID={`stream-dots-${l.id}`}
                      d={s.d}
                      stroke={colour}
                      strokeWidth={DOT_W}
                      strokeLinecap="round"
                      strokeDasharray={DOTS}
                      fill="none"
                    />
                  )}
                  {fraction > 0 &&
                    (isActive && fraction >= 1 ? <AnimatedG animatedProps={joinProps}>{solid}</AnimatedG> : solid)}
                </G>
              );
            })}
            <Path d={layout.river} stroke={j.accent} strokeWidth={RIVER_W} strokeLinecap="round" fill="none" />
            <AnimatedPath
              testID="river-flow"
              d={layout.river}
              stroke={j.bg}
              strokeOpacity={0.45}
              strokeWidth={3}
              strokeLinecap="round"
              strokeDasharray={FLOW_DASH}
              fill="none"
              animatedProps={flowProps}
            />
          </Svg>
        </View>
        {shown.map((l, i) => {
          const s = layout.streams[i];
          const isActive = l.id === activeId;
          const name = isActive ? `You · ${l.name}` : l.name;
          const line = detail(l);
          return (
            <Pressable
              key={l.id}
              accessibilityRole="button"
              accessibilityLabel={line ? `${name}, ${line}` : name}
              accessibilityState={{ selected: isActive }}
              onPress={() => onPick(l.id)}
              style={[
                styles.label,
                {
                  left: s.labelX - LABEL_W / 2,
                  top: s.labelY,
                  backgroundColor: j.surface,
                  borderColor: isActive ? j.accent : streamColour(j, i),
                  borderWidth: isActive ? 2 : 1,
                },
              ]}
            >
              <Text maxFontSizeMultiplier={1.3} style={[styles.name, { color: j.ink }]}>
                {name}
              </Text>
              {line && (
                <Text maxFontSizeMultiplier={1.3} style={[styles.detail, { color: isActive ? j.ink : j.soft }]}>
                  {line}
                </Text>
              )}
            </Pressable>
          );
        })}
        {layout.overflow > 0 && (
          <View
            testID="river-overflow"
            accessible
            accessibilityLabel={`${layout.overflow} more in Family`}
            style={[styles.overflow, { backgroundColor: j.surface, borderColor: j.outline }]}
          >
            <Text maxFontSizeMultiplier={1.3} style={[styles.name, { color: j.ink }]}>
              {`+${layout.overflow}`}
            </Text>
          </View>
        )}
      </View>
      {showHint && <Text style={[styles.hint, { color: j.soft }]}>{copy.riverHint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    position: 'absolute',
    width: LABEL_W,
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontFamily: 'Inter-SemiBold', fontSize: 13, textAlign: 'center' },
  detail: { fontFamily: 'Inter-Regular', fontSize: 13, textAlign: 'center' },
  overflow: {
    position: 'absolute',
    right: 20,
    top: 190,
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, textAlign: 'center', paddingHorizontal: 20 },
});
