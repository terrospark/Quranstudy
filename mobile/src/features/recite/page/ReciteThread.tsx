import { memo, useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { copy } from '../../../copy';
import type { MarkKind, ReciteMark } from '../reciteMarks';
import type { ReciteWord } from '../useReciteSession';

const AnimatedPath = Animated.createAnimatedComponent(Path);
/** Dash maths on a path of length 1 (react-native-svg supports pathLength; its types omit it). */
const NORMALIZED = { pathLength: 1 };
const DRAW_MS = 1600;
const HEIGHT = 44;
const MID = 22;
const HIT = 44;
/** Room one ayah number takes under the thread. */
const NUMBER_W = 20;

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arabicNumber = (n: number) => String(n).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)]!);

export interface ReciteThreadProps {
  words: readonly ReciteWord[];
  marks: readonly ReciteMark[];
  width: number;
  /** The rule colour (thread and knots) and the accent (peeks, words said for the learner). */
  rule: string;
  accent: string;
  ink: string;
  /** Draw the thread in from the right once (the finished screen); the Memorize tab shows it still. */
  drawIn: boolean;
  reduced: boolean;
  /** A mark was pressed: show that word on the page. Without it, marks are not buttons. */
  onFocus?: (index: number) => void;
}

/** x of word i, reading right to left across the width. */
const xOf = (i: number, n: number, width: number) => (n <= 1 ? width / 2 : width - 8 - (i / (n - 1)) * (width - 16));
/** A gentle wave so the thread reads as thread, not a progress bar. */
const yOf = (x: number, width: number) => MID + Math.sin((x / Math.max(width, 1)) * Math.PI * 3) * 3;

/** Read at render, so the labels follow a change of Interface Language. */
function markLabel(kind: MarkKind, word: string): string {
  switch (kind) {
    case 'pause':
      return copy.reciteMarkPause(word);
    case 'slip':
      return copy.reciteMarkSlip(word);
    case 'peek':
      return copy.reciteMarkPeek(word);
    case 'saidForYou':
      return copy.reciteMarkSaidForYou(word);
  }
}

/**
 * The finished recitation as one thread across the passage: beads where each ayah starts, a knot where the learner
 * paused, a tick below a slip, a dot above a peek and a ring where the reciter said the word. Each mark is a
 * button that shows its word on the page. Static svg after the one draw-in, so it costs nothing while shown.
 */
export const ReciteThread = memo(function ReciteThread(p: ReciteThreadProps) {
  const n = p.words.length;
  const path = useMemo(() => {
    if (n === 0 || p.width <= 0) return '';
    const steps = Math.max(24, Math.round(p.width / 6));
    let d = '';
    for (let s = 0; s <= steps; s++) {
      const x = p.width - 8 - (s / steps) * (p.width - 16);
      d += `${s === 0 ? 'M' : 'L'}${x.toFixed(1)} ${yOf(x, p.width).toFixed(1)}`;
    }
    return d;
  }, [n, p.width]);

  const beads = useMemo(() => {
    const out: { index: number; ayah: number }[] = [];
    p.words.forEach((w, i) => {
      if (i === 0 || p.words[i - 1]!.ayah !== w.ayah) out.push({ index: i, ayah: w.ayah });
    });
    return out;
  }, [p.words]);

  // A long passage has more ayat than the thread has room to number: skip a number that would touch the last.
  const numbered = useMemo(() => {
    let last = Number.POSITIVE_INFINITY;
    return beads.filter((b) => {
      const x = xOf(b.index, n, p.width);
      if (last - x < NUMBER_W) return false;
      last = x;
      return true;
    });
  }, [beads, n, p.width]);

  const drawn = useSharedValue(p.drawIn && !p.reduced ? 0 : 1);
  useEffect(() => {
    if (p.drawIn && !p.reduced) drawn.value = withTiming(1, { duration: DRAW_MS, easing: Easing.out(Easing.cubic) });
  }, [drawn, p.drawIn, p.reduced]);
  const lineProps = useAnimatedProps(() => ({ strokeDashoffset: 1 - drawn.value }));

  if (n === 0 || p.width <= 0) return null;
  return (
    <View style={{ width: p.width, height: HEIGHT }} testID="recite-thread">
      <Svg width={p.width} height={HEIGHT} accessible={false} importantForAccessibility="no-hide-descendants">
        <AnimatedPath
          d={path}
          stroke={p.rule}
          strokeOpacity={0.7}
          strokeWidth={1.5}
          fill="none"
          strokeLinecap="round"
          strokeDasharray="1 1"
          animatedProps={lineProps}
          {...NORMALIZED}
        />
        {beads.map((b) => {
          const x = xOf(b.index, n, p.width);
          return <Circle key={`bead-${b.index}`} cx={x} cy={yOf(x, p.width)} r={2.5} fill={p.rule} />;
        })}
        {p.marks.map((m) => {
          const x = xOf(m.index, n, p.width);
          const y = yOf(x, p.width);
          const key = `${m.kind}-${m.index}`;
          if (m.kind === 'pause') return <Circle key={key} cx={x} cy={y} r={3.5} fill="none" stroke={p.rule} strokeWidth={1.5} />;
          if (m.kind === 'slip') return <Path key={key} d={`M${x} ${y + 6}L${x} ${y + 11}`} stroke={p.rule} strokeWidth={1.5} strokeLinecap="round" />;
          if (m.kind === 'peek') return <Circle key={key} cx={x} cy={y - 8} r={2.5} fill={p.accent} />;
          return <Circle key={key} cx={x} cy={y} r={5} fill="none" stroke={p.accent} strokeWidth={1.5} />;
        })}
      </Svg>
      {numbered.map((b) => (
        <Text
          key={`num-${b.index}`}
          style={[styles.bead, { color: p.ink, left: xOf(b.index, n, p.width) - NUMBER_W / 2 }]}
          accessible={false}
          importantForAccessibility="no"
        >
          {arabicNumber(b.ayah)}
        </Text>
      ))}
      {p.onFocus
        ? p.marks.map((m) => {
            const onFocus = p.onFocus!;
            return (
              <Pressable
                key={`hit-${m.kind}-${m.index}`}
                testID={`recite-mark-${m.kind}-${m.index}`}
                accessibilityRole="button"
                accessibilityLabel={markLabel(m.kind, p.words[m.index]?.text ?? '')}
                onPress={() => onFocus(m.index)}
                style={[styles.hit, { left: xOf(m.index, n, p.width) - HIT / 2 }]}
              />
            );
          })
        : null}
    </View>
  );
});

const styles = StyleSheet.create({
  bead: { position: 'absolute', top: MID + 6, width: NUMBER_W, textAlign: 'center', fontSize: 10, opacity: 0.75 },
  hit: { position: 'absolute', top: 0, width: HIT, height: HEIGHT },
});
