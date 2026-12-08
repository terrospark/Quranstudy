import { memo, useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import type { ReciteWordState } from '../useReciteSession';
import { cellText } from './cellText';

/** How a cell on the page is drawn. Plain values only, so `memo` skips every cell whose word did not change. */
export interface ReciteWordCellProps {
  glyph: string | null;
  text: string;
  /** The QCF page font family, or null to draw Uthmani text in `fallbackFamily`. */
  family: string | null;
  fallbackFamily: string;
  fontSize: number;
  lineHeight: number;
  ink: string;
  /** Peeks and words said for the learner. */
  accent: string;
  /** The thread under recited words and the knots. */
  rule: string;
  /** Not in the passage: printed faintly as context. */
  faint: boolean;
  /** Ayah-end medallion. */
  end: boolean;
  /** The passage word's state; null for cells outside the passage. */
  state: ReciteWordState | null;
  paused: boolean;
  tries: number;
  /** The learner is holding to peek at this (current) word. */
  peeking: boolean;
  /** The word's ayah is complete: glow once, `gildDelay` ms after the ayah completes. */
  gild: boolean;
  gildDelay: number;
  /** Changes each time a finished-thread mark asks the page to point at this word. */
  pulse: number;
  reduced: boolean;
}

const FAINT = 0.18;
const INK_MS = 450;

function ReciteWordCellImpl(p: ReciteWordCellProps) {
  const drawn = cellText(p.glyph, p.text, p.family !== null);
  const font = { fontFamily: p.family ?? p.fallbackFamily, fontSize: p.fontSize, lineHeight: p.lineHeight };
  const shown = p.state === null || p.state === 'said' || p.state === 'helped' || p.state === 'correcting';
  const color =
    p.state === 'helped' || p.state === 'correcting' ? p.accent : p.peeking ? p.accent : p.ink;
  const opacity = p.faint ? FAINT : p.peeking && !shown ? 0.55 : 1;
  const visible = shown || p.peeking;
  const inked = p.state === 'said' || p.state === 'helped';

  return (
    <View style={styles.cell}>
      {p.gild ? <Gild color={p.accent} delay={p.gildDelay} reduced={p.reduced} /> : null}
      {p.state === 'retry' ? (
        <View style={[styles.smudge, { backgroundColor: p.ink, opacity: Math.min(0.36, 0.12 * Math.max(1, p.tries)) }]} />
      ) : null}
      {p.state === 'correcting' ? <Rings color={p.accent} reduced={p.reduced} /> : null}
      {/* A hidden word keeps its glyph for the line's width, drawn clear; a said word is remounted so it inks in. */}
      {visible && !p.reduced && p.state !== null && !p.faint ? (
        <InkIn key="ink">
          <Text style={[font, { color, opacity }]} allowFontScaling={false}>
            {drawn}
          </Text>
        </InkIn>
      ) : (
        <Text key="still" style={[font, { color: visible ? color : 'transparent', opacity }]} allowFontScaling={false}>
          {drawn}
        </Text>
      )}
      {inked && !p.end ? <View style={[styles.thread, { backgroundColor: p.rule }]} /> : null}
      {inked && p.paused ? <View style={[styles.knot, { borderColor: p.rule }]} /> : null}
      {p.state === 'current' && !p.peeking ? <Nib color={p.accent} reduced={p.reduced} /> : null}
      {p.pulse > 0 ? <Pulse key={p.pulse} color={p.accent} reduced={p.reduced} /> : null}
    </View>
  );
}

export const ReciteWordCell = memo(ReciteWordCellImpl);

/**
 * A said word inks in. Driven by a shared value rather than a layout (`entering`) animation: on iOS those
 * could leave said words at opacity 0 on the full-screen recite page.
 */
function InkIn({ children }: { children: ReactNode }) {
  const o = useSharedValue(0);
  useEffect(() => {
    o.value = withTiming(1, { duration: INK_MS, easing: Easing.out(Easing.cubic) });
  }, [o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** The pen nib at the next word: a dot that breathes while it waits (still when motion is reduced). */
function Nib({ color, reduced }: { color: string; reduced: boolean }) {
  const o = useSharedValue(1);
  useEffect(() => {
    if (reduced) return;
    o.value = withRepeat(withTiming(0.35, { duration: 900, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(o);
  }, [o, reduced]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[styles.nib, { backgroundColor: color }, style]} />;
}

/** The reciter is saying the word: two rings spread from it. */
function Rings({ color, reduced }: { color: string; reduced: boolean }) {
  return (
    <>
      <Ring color={color} delay={0} reduced={reduced} />
      <Ring color={color} delay={300} reduced={reduced} />
    </>
  );
}

function Ring({ color, delay, reduced }: { color: string; delay: number; reduced: boolean }) {
  const t = useSharedValue(reduced ? 0.5 : 0);
  useEffect(() => {
    if (reduced) return;
    t.value = withDelay(delay, withRepeat(withTiming(1, { duration: 1200, easing: Easing.out(Easing.quad) }), -1, false));
    return () => cancelAnimation(t);
  }, [t, delay, reduced]);
  const style = useAnimatedStyle(() => ({
    opacity: reduced ? 0.5 : 0.6 * (1 - t.value),
    transform: [{ scale: 0.6 + 1.6 * t.value }],
  }));
  return <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: color }, style]} />;
}

/** A completed ayah warms once, word after word. */
function Gild({ color, delay, reduced }: { color: string; delay: number; reduced: boolean }) {
  const o = useSharedValue(reduced ? 0.12 : 0);
  useEffect(() => {
    if (reduced) return;
    o.value = withDelay(delay, withSequence(withTiming(0.32, { duration: 350 }), withTiming(0.12, { duration: 900 })));
  }, [o, delay, reduced]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View pointerEvents="none" style={[styles.gild, { backgroundColor: color }, style]} />;
}

/** A finished-thread mark points here: two soft flashes. */
function Pulse({ color, reduced }: { color: string; reduced: boolean }) {
  const o = useSharedValue(reduced ? 0.3 : 0);
  useEffect(() => {
    if (reduced) return;
    const flash = withSequence(withTiming(0.4, { duration: 220 }), withTiming(0, { duration: 380 }));
    o.value = withSequence(flash, flash);
  }, [o, reduced]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View pointerEvents="none" style={[styles.gild, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  cell: { position: 'relative', alignItems: 'center' },
  smudge: { position: 'absolute', left: -2, right: -2, top: '22%', bottom: '18%', borderRadius: 10 },
  thread: { position: 'absolute', left: -3, right: -3, bottom: '14%', height: StyleSheet.hairlineWidth * 3, opacity: 0.55 },
  knot: {
    position: 'absolute',
    right: -6,
    bottom: '14%',
    width: 7,
    height: 7,
    marginBottom: -3,
    borderRadius: 4,
    borderWidth: 1.25,
  },
  nib: { position: 'absolute', alignSelf: 'center', bottom: '12%', width: 6, height: 6, borderRadius: 3 },
  ring: { position: 'absolute', alignSelf: 'center', top: '20%', width: '80%', aspectRatio: 1, borderRadius: 999, borderWidth: 1.5 },
  gild: { position: 'absolute', left: -2, right: -2, top: '18%', bottom: '14%', borderRadius: 8 },
});
