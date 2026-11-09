import { useEffect, useMemo, useRef, useState } from 'react';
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
import { LABEL_TOP, LABEL_W, RIVER_HEIGHT, riverLayout } from './layout';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedG = Animated.createAnimatedComponent(G);

/** A label's height before it is measured, and the gap between label rows. */
const LABEL_H = 44;
const ROW_GAP = 8;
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

/**
 * The solid stroke's dash for a fill: undefined draws it whole, null draws nothing.
 * A path with no length can only be drawn whole, so a partial fill on one draws nothing.
 */
export function fillDash(fraction: number, length: number): string | undefined | null {
  if (fraction >= 1) return undefined;
  if (fraction <= 0 || !(length > 0)) return null;
  return `${fraction * length} ${length}`;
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

  // Labels grow with Dynamic Type and wrapping: each row sits under the tallest label of the row above.
  const [heights, setHeights] = useState<Record<string, number>>({});
  const measure = (id: string, h: number) =>
    setHeights((prev) => (Math.abs((prev[id] ?? 0) - h) < 0.5 ? prev : { ...prev, [id]: h }));
  const rowCount = layout.streams.reduce((m, s) => Math.max(m, s.row + 1), 0);
  const rowTops: number[] = [];
  let next = LABEL_TOP;
  for (let r = 0; r < rowCount; r++) {
    rowTops.push(next);
    const tallest = shown.reduce(
      (m, l, i) => (layout.streams[i].row === r ? Math.max(m, heights[l.id] ?? LABEL_H) : m),
      LABEL_H,
    );
    next += tallest + ROW_GAP;
  }
  const overflowTop = next;
  const contentBottom = layout.overflow > 0 ? overflowTop + LABEL_H : next - ROW_GAP;
  // Labels must clear the merge point; past that, the drawing moves down and the view grows.
  const shift = Math.max(0, contentBottom - (layout.merge.y - 2 * ROW_GAP));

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
  // Unknown (not loaded or failed) is no baseline, so a learner who loads already full is not a crossing.
  const activeLearner = learners.find((l) => l.id === activeId);
  const activeFraction = !activeLearner || activeLearner.unknown ? null : (activeLearner.fill?.fraction ?? 0);
  const prev = useRef<{ id: string | null; fraction: number | null }>({ id: activeId, fraction: activeFraction });
  useEffect(() => {
    // Hidden under the reader, the baseline holds: the crossing plays once Today is back in view.
    if (!active) return;
    const before = prev.current;
    prev.current = { id: activeId, fraction: activeFraction };
    if (before.id !== activeId || before.fraction === null || activeFraction === null) return;
    if (before.fraction >= 1 || activeFraction < 1) return;
    if (reduceMotion) {
      join.set(1);
    } else {
      join.set(0);
      join.set(withTiming(1, { duration: FADE_MS }));
    }
    void haptics.success();
  }, [active, activeId, activeFraction, reduceMotion, join]);

  const activeShown = shown.find((l) => l.id === activeId);
  const showHint = shown.length > 1 && !!activeShown?.fill && activeShown.fill.fraction < 1;

  return (
    <View testID="river">
      <View testID="river-canvas" style={{ height: RIVER_HEIGHT + shift }}>
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[StyleSheet.absoluteFill, { top: shift }]}
        >
          <Svg width={width} height={RIVER_HEIGHT}>
            <Path d={layout.river} stroke={j.accent} strokeOpacity={0.28} strokeWidth={RIVER_GLOW_W} strokeLinecap="round" fill="none" />
            {shown.map((l, i) => {
              const s = layout.streams[i];
              const colour = streamColour(j, i);
              const fraction = l.fill?.fraction ?? 0;
              const isActive = l.id === activeId;
              const dash = fillDash(fraction, s.length);
              const solid = (
                <Path
                  testID={`stream-fill-${l.id}`}
                  d={s.d}
                  stroke={colour}
                  strokeWidth={STREAM_W}
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={dash ?? undefined}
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
                  {dash !== null &&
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
              onLayout={(e) => measure(l.id, e.nativeEvent.layout.height)}
              style={[
                styles.label,
                {
                  left: s.labelX - LABEL_W / 2,
                  top: rowTops[s.row],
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
            style={[
              styles.overflow,
              {
                // Under the last stream's label, below every label row.
                left: layout.streams[layout.streams.length - 1].labelX - LABEL_H / 2,
                top: overflowTop,
                backgroundColor: j.surface,
                borderColor: j.outline,
              },
            ]}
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
    minWidth: LABEL_H,
    minHeight: LABEL_H,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, textAlign: 'center', paddingHorizontal: 20 },
});
