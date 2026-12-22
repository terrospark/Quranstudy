/* eslint-disable react-hooks/immutability -- Reanimated shared values are written through `.value` by design. */
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { springs } from '../../theme/motion';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { shellText } from '../reader/text/shell';
import type { HintId } from './catalog';
import { DONE_MS } from './useHint';

const ENTER_MS = 220;
const SLIDE = 8;
const ARROW = 12;
const TICK_FROM = 0.6;

export interface HintBubbleProps {
  id: HintId;
  title?: string;
  body: string;
  /** 'show' while the person reads it; 'done' once they did the thing: a tick, then it fades. */
  phase: 'show' | 'done';
  /** Dots: `done` filled out of `total`. Omitted: no dots. */
  progress?: { done: number; total: number };
  /** Points at the control. `x` is points from the bubble's left edge (physical, also in Arabic); omitted: centred. */
  arrow?: { side: 'top' | 'bottom'; x?: number };
  /** A small tap mark inside the bubble. */
  motif?: 'tap';
  onNotNow(): void;
  /** Omitted: no Skip tips button. */
  onStopAll?(): void;
  style?: StyleProp<ViewStyle>;
}

/**
 * One hint as a speech bubble: text, "Not now", and optionally "Skip tips" and a pointer. A pure
 * view; the screen decides when it shows and what its buttons do. It slides in 8 pt from the
 * pointer's side over about 220 ms, and fades out after the tick. With Reduce Motion nothing moves.
 */
export function HintBubble({ id, title, body, phase, progress, arrow, motif, onNotNow, onStopAll, style }: HintBubbleProps) {
  const j = useJariya();
  const reduceMotion = useReducedMotion();
  const done = phase === 'done';

  // The bubble grows out of the side its pointer is on: a pointer on top means it sits below its control.
  const fromY = arrow?.side === 'top' ? -SLIDE : SLIDE;
  const opacity = useSharedValue(reduceMotion ? 1 : 0);
  const slide = useSharedValue(reduceMotion ? 0 : fromY);
  const tick = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withTiming(1, { duration: ENTER_MS });
    slide.value = withTiming(0, { duration: ENTER_MS, easing: Easing.out(Easing.cubic) });
    // Entering is once per mount; a changing arrow side must not replay it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!done || reduceMotion) return;
    tick.value = TICK_FROM;
    tick.value = withSpring(1, springs.snappy);
    opacity.value = withDelay(Math.max(0, DONE_MS - ENTER_MS), withTiming(0, { duration: ENTER_MS }));
  }, [done, reduceMotion, tick, opacity]);

  const announced = useRef<HintId | null>(null);
  useEffect(() => {
    if (announced.current === id) return;
    announced.current = id;
    AccessibilityInfo.announceForAccessibility(title ? `${title}. ${body}` : body);
    // The text of one id does not change while it is up; announce on the id alone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const enter = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateY: slide.value }] }));
  const tickStyle = useAnimatedStyle(() => ({ transform: [{ scale: tick.value }] }));

  const press = (fn: () => void) => () => {
    void haptics.select();
    fn();
  };

  return (
    <Animated.View
      testID={`hint-${id}`}
      pointerEvents={done ? 'none' : 'auto'}
      style={[styles.card, { backgroundColor: j.card, borderColor: j.cardBorder, shadowColor: j.ink }, style, enter]}
    >
      {arrow && <Arrow id={id} side={arrow.side} x={arrow.x} fill={j.card} line={j.cardBorder} />}
      <View style={styles.head}>
        {motif === 'tap' && <TapMark id={id} color={j.accent} />}
        <View style={styles.copy}>
          {title ? (
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
              {title}
            </Text>
          ) : null}
          <Text style={[styles.body, { color: j.soft }]}>{body}</Text>
        </View>
      </View>
      <View style={styles.foot}>
        <View style={styles.grow}>{progress && <Dots id={id} progress={progress} on={j.accent} off={j.cardBorder} />}</View>
        {done ? (
          <Animated.View testID={`hint-${id}-tick`} style={[styles.tick, tickStyle]}>
            <Icon name="check" color={j.accent} size={28} />
          </Animated.View>
        ) : (
          <View style={styles.buttons}>
            {onStopAll && (
              <Pressable
                testID={`hint-${id}-stop`}
                accessibilityRole="button"
                accessibilityLabel={shellText.skipTips}
                onPress={press(onStopAll)}
                style={styles.button}
              >
                <Text style={[styles.quiet, { color: j.muted }]}>{shellText.skipTips}</Text>
              </Pressable>
            )}
            <Pressable
              testID={`hint-${id}-not-now`}
              accessibilityRole="button"
              accessibilityLabel={copy.hintNotNow}
              onPress={press(onNotNow)}
              style={styles.button}
            >
              <Text style={[styles.quiet, { color: j.accent }]}>{copy.hintNotNow}</Text>
            </Pressable>
          </View>
        )}
      </View>
    </Animated.View>
  );
}

/** The pointer. Its track is forced left to right, so `marginStart` there is the physical left and `x` stays a distance from the left edge in Arabic too. */
function Arrow({ id, side, x, fill, line }: { id: HintId; side: 'top' | 'bottom'; x?: number; fill: string; line: string }) {
  const top = side === 'top';
  return (
    <View
      testID={`hint-${id}-arrow`}
      pointerEvents="none"
      style={[styles.track, top ? styles.trackTop : styles.trackBottom, x === undefined && styles.trackCentre]}
    >
      <View
        testID={`hint-${id}-arrow-tip`}
        style={[
          styles.tip,
          { backgroundColor: fill, borderColor: line },
          top ? styles.tipTop : styles.tipBottom,
          x !== undefined && { marginStart: x - ARROW / 2 },
        ]}
      />
    </View>
  );
}

/** `done` filled dots out of `total`. */
function Dots({ id, progress, on, off }: { id: HintId; progress: { done: number; total: number }; on: string; off: string }) {
  const at = Math.min(progress.done + 1, progress.total);
  return (
    <View
      testID={`hint-${id}-dots`}
      accessible
      accessibilityLabel={shellText.tipStep(at, progress.total)}
      style={styles.dots}
    >
      {Array.from({ length: progress.total }, (_, i) => {
        const filled = i < progress.done;
        return (
          <View
            key={i}
            testID={`hint-${id}-dot-${filled ? 'filled' : 'empty'}`}
            style={[styles.dot, { backgroundColor: filled ? on : off }]}
          />
        );
      })}
    </View>
  );
}

/** A fingertip and a ring that spreads from it, drawn inside the bubble. Still with Reduce Motion. */
function TapMark({ id, color }: { id: HintId; color: string }) {
  const reduceMotion = useReducedMotion();
  const spread = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    spread.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.ease) }), -1, false);
    return () => cancelAnimation(spread);
  }, [reduceMotion, spread]);
  const ring = useAnimatedStyle(() => ({
    opacity: reduceMotion ? 0.5 : 1 - spread.value,
    transform: [{ scale: reduceMotion ? 1.4 : 0.8 + spread.value * 0.9 }],
  }));
  return (
    <View testID={`hint-${id}-motif`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.motif}>
      <Animated.View style={[styles.motifRing, { borderColor: color }, ring]} />
      <View style={[styles.motifDot, { backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 8,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 6,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  copy: { flex: 1, gap: 4 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  body: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 20 },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, marginTop: 4 },
  grow: { flex: 1 },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  button: { minHeight: 44, minWidth: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  quiet: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  tick: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 6, height: 6, borderRadius: 999 },
  track: { position: 'absolute', start: 0, end: 0, height: 0, direction: 'ltr', alignItems: 'flex-start' },
  trackTop: { top: 0 },
  trackBottom: { bottom: 0 },
  trackCentre: { alignItems: 'center' },
  tip: { width: ARROW, height: ARROW, marginTop: -ARROW / 2, transform: [{ rotate: '45deg' }] },
  tipTop: { borderTopWidth: StyleSheet.hairlineWidth, borderLeftWidth: StyleSheet.hairlineWidth },
  tipBottom: { borderBottomWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth },
  motif: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  motifRing: { position: 'absolute', width: 28, height: 28, borderRadius: 14, borderWidth: 2 },
  motifDot: { width: 10, height: 10, borderRadius: 999 },
});
