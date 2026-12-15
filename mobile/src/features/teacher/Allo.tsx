import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn, FadeInLeft, FadeOut } from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import { withAlpha } from '../../theme/contrast';
import type { Jariya } from '../../theme/palettes';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { useA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';

/**
 * The Learner's allo (wooden slate) of the Hausa makaranta (ADR 0009). The Mushaf stays above it,
 * drawn only by MushafAyah; the allo carries the meanings (fassara) the Malam gives and the Learner
 * reads back. It never holds Arabic: only Quran Foundation's English word-by-word glosses are
 * written on it, and washing wipes those meanings, never the Quran.
 */
export interface AlloColors {
  wood: string;
  grain: string;
  ink: string;
  faintInk: string;
  rule: string;
  edge: string;
}

/**
 * Wood and soot ink, in light and dark. Ink on wood is above 9:1 in both, faint ink (line numbers)
 * at least 4.5:1, and the edge at least 3:1 against the wood and the card, so the board reads as a
 * shape in dark mode too.
 */
export function alloColors(j: Pick<Jariya, 'dark' | 'highContrast'>): AlloColors {
  const ink = j.dark ? '#EFE3CC' : '#1E1A16';
  return {
    wood: j.dark ? '#3A2D20' : '#D8C29A',
    grain: withAlpha(j.dark ? '#000000' : '#6B5433', j.dark ? 0.35 : 0.18),
    ink,
    faintInk: withAlpha(ink, j.highContrast ? 0.88 : j.dark ? 0.66 : 0.78),
    rule: withAlpha(ink, j.dark ? 0.22 : 0.28),
    edge: j.dark ? '#9C8566' : '#7D6643',
  };
}

export function useAlloColors(): AlloColors {
  return alloColors(useJariya());
}

const HANDLE_H = 14;

/** The board itself: rounded plank, a few grain strokes and the carved handle at its head. */
export function AlloBoard({ children, testID, compact = false }: { children: ReactNode; testID?: string; compact?: boolean }) {
  const c = useAlloColors();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== size.w || height !== size.h) setSize({ w: width, h: height });
  };
  const { w, h } = size;
  const boardTop = HANDLE_H;
  const handleW = Math.min(96, w * 0.3);
  const grain = [0.22, 0.47, 0.71, 0.9].map((f, i) => {
    const y = boardTop + (h - boardTop) * f;
    const amp = 3 + i;
    return `M12 ${y} C ${w * 0.3} ${y - amp}, ${w * 0.6} ${y + amp}, ${w - 12} ${y - 1}`;
  });
  return (
    <View onLayout={onLayout} style={[styles.board, compact && styles.compact]} testID={testID}>
      {w > 0 ? (
        <Svg width={w} height={h} style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Rect x={(w - handleW) / 2} y={0} width={handleW} height={HANDLE_H + 12} rx={HANDLE_H / 2} fill={c.wood} stroke={c.edge} strokeWidth={1} />
          <Rect x={0.5} y={boardTop + 0.5} width={w - 1} height={h - boardTop - 1} rx={18} fill={c.wood} stroke={c.edge} strokeWidth={1} />
          {grain.map((d) => (
            <Path key={d} d={d} stroke={c.grain} strokeWidth={1.2} fill="none" />
          ))}
        </Svg>
      ) : null}
      {children}
    </View>
  );
}

export interface AlloLine {
  /** Stable key, the word's location. */
  key: string;
  /** The meaning written on this line, or null while it is still blank. */
  text: string | null;
  /** The line the Learner is on now. */
  current?: boolean;
}

/**
 * Numbered ruled lines, one per word, top to bottom in the Mushaf's order (right to left in the
 * ayah). A meaning is written in with a short reed-stroke reveal, or at once under Reduce Motion.
 */
export function AlloLines({ lines, washed = false }: { lines: readonly AlloLine[]; washed?: boolean }) {
  const c = useAlloColors();
  const j = useJariya();
  const { reduceMotion } = useA11y();
  return (
    <View style={styles.lines}>
      {lines.map((line, i) => (
        <View
          key={line.key}
          style={[styles.line, { borderBottomColor: c.rule }, line.current && { borderBottomColor: c.ink, borderBottomWidth: 2 }]}
          accessibilityElementsHidden={(line.text === null || washed) && !line.current}
          importantForAccessibility={(line.text === null || washed) && !line.current ? 'no-hide-descendants' : 'auto'}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.num, { color: line.current ? c.ink : c.faintInk }]}>
            {i + 1}
          </Text>
          {line.text !== null && !washed ? (
            <Animated.View
              entering={reduceMotion ? undefined : FadeInLeft.duration(260)}
              exiting={reduceMotion ? undefined : FadeOut.duration(700)}
              style={styles.inkWrap}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.ink, { color: c.ink, fontFamily: j.fonts.reading }]}>
                {line.text}
              </Text>
            </Animated.View>
          ) : line.current ? (
            <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(200)} style={styles.inkWrap}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.ink, { color: c.faintInk }]}>
                …
              </Text>
            </Animated.View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  board: { paddingTop: HANDLE_H + 14, paddingHorizontal: 18, paddingBottom: 16, gap: 8 },
  compact: { paddingTop: HANDLE_H + 8, paddingBottom: 10, paddingHorizontal: 14 },
  lines: { gap: 2 },
  line: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, minHeight: 34, paddingBottom: 4, borderBottomWidth: StyleSheet.hairlineWidth },
  num: { fontSize: 12, minWidth: 20, textAlign: 'right', paddingBottom: 3, fontVariant: ['tabular-nums'] },
  inkWrap: { flex: 1 },
  ink: { fontSize: 18, lineHeight: 24 },
});
