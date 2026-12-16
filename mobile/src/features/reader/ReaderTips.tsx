import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, I18nManager, Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { haptics } from '../../haptics';
import { useTips } from '../../state/tips';
import { useJariya } from '../../theme/theme';
import { useA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { quranLtr } from '../../ui/quranDirection';
import { holeFor, pageBand, placeCard, trimHole, EDGE, type Hole, type Rect, type Size } from './guide/place';
import { guideSteps, stepIndex, type GuideStep } from './guide/steps';
import { useGuideTargets, type GuideNode, type GuideTargetId } from './guide/targets';
import { shellText } from './text/shell';

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface Props {
  /** Held back while a sheet, the meaning ribbon or the first-run chooser is open. */
  hidden?: boolean;
  /** Leaves out the last tip (the microphone) when voice commands are not in this build. */
  voice?: boolean;
  /** False while the header and dock are tucked away: the guide waits for them to come back. */
  revealed?: boolean;
}

const TARGET_IDS: readonly GuideTargetId[] = ['play', 'mode', 'surah', 'panel', 'mic'];
const CARD_MAX = 360;
/** Stands in for a card's height until its hidden copy has been laid out. */
const CARD_ESTIMATE = 200;
/** As long as a press must be held on the page itself before its menu opens. */
export const HOLD_MS = 500;
/** How long "That's it" stays before the guide moves on by itself. */
export const HOLD_DONE_MS = 1400;
const GLIDE = { duration: 420, easing: Easing.bezier(0.2, 0.8, 0.2, 1) };
const ARROW = 14;

type Rects = Partial<Record<GuideTargetId, Rect | null>>;

/** Where a mounted view sits in the window; null when it cannot say (not laid out, or in tests). */
function measure(node: GuideNode | null | undefined): Promise<Rect | null> {
  return new Promise((resolve) => {
    if (!node || typeof node.measureInWindow !== 'function') return resolve(null);
    let settled = false;
    const finish = (rect: Rect | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(rect);
    };
    const timer = setTimeout(() => finish(null), 300);
    try {
      node.measureInWindow((x, y, width, height) =>
        finish([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0 ? { x, y, width, height } : null),
      );
    } catch {
      finish(null);
    }
  });
}

const sameRect = (a: Rect | null | undefined, b: Rect | null | undefined) =>
  a === b || (!!a && !!b && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5);

/** The dimmed screen with a rounded window cut out of it, as one even-odd path. */
function dimPath(w: number, h: number, x: number, y: number, hw: number, hh: number, r: number): string {
  'worklet';
  const outer = `M0 0H${w}V${h}H0Z`;
  if (hw < 1 || hh < 1) return outer;
  const k = Math.max(0, Math.min(r, hw / 2, hh / 2));
  return (
    `${outer}M${x + k} ${y}H${x + hw - k}A${k} ${k} 0 0 1 ${x + hw} ${y + k}V${y + hh - k}` +
    `A${k} ${k} 0 0 1 ${x + hw - k} ${y + hh}H${x + k}A${k} ${k} 0 0 1 ${x} ${y + hh - k}V${y + k}A${k} ${k} 0 0 1 ${x + k} ${y}Z`
  );
}

interface CardBodyProps {
  tip: { title: string; body: string };
  n: number;
  total: number;
  onSkip?: () => void;
  onBack?: () => void;
  onNext?: () => void;
  /** The hidden copy used to measure each card's height: no buttons to find or press. */
  ghost?: boolean;
}

/** The card's words and buttons, the same in the live card and in its hidden measuring copies. */
function CardBody({ tip, n, total, onSkip, onBack, onNext, ghost }: CardBodyProps) {
  const j = useJariya();
  const first = n === 1;
  const last = n === total;
  const id = (name: string) => (ghost ? undefined : name);
  return (
    <View style={styles.content}>
      <View style={styles.top}>
        <View style={styles.dots}>
          {Array.from({ length: total }, (_, i) => (
            <View
              key={i}
              style={[styles.dot, i + 1 === n && styles.dotOn, { backgroundColor: i + 1 <= n ? j.gold : j.track }]}
            />
          ))}
        </View>
        <Text style={[styles.step, { color: j.muted }]}>{shellText.tipStep(n, total)}</Text>
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{tip.title}</Text>
      <Text style={[styles.body, { color: j.soft }]}>{tip.body}</Text>
      <View style={styles.row}>
        {!last && (
          <Pressable testID={id('reader-tips-skip')} accessibilityRole="button" disabled={ghost} onPress={onSkip} style={[styles.button, styles.skip]}>
            <Text style={[styles.skipText, { color: j.muted }]}>{shellText.skipTips}</Text>
          </Pressable>
        )}
        <View style={styles.pair}>
          {!first && (
            <Pressable testID={id('reader-tips-back')} accessibilityRole="button" disabled={ghost} onPress={onBack} style={[styles.button, styles.outline, { borderColor: j.cardBorder }]}>
              <Text style={[styles.backText, { color: j.ink }]}>{shellText.back}</Text>
            </Pressable>
          )}
          <Pressable testID={id('reader-tips-next')} accessibilityRole="button" disabled={ghost} onPress={onNext} style={[styles.button, styles.primary, { backgroundColor: j.buttonFill }]}>
            <Text style={[styles.primaryText, { color: j.buttonInk }]}>{last ? shellText.gotIt : shellText.next}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/** Moves a shared value: at once on the first placing or under Reduce Motion, else in a glide. */
function move(value: SharedValue<number>, to: number, now: boolean) {
  value.set(now ? to : withTiming(to, GLIDE));
}

/**
 * The reader's first-use guide. The screen dims, the control each tip is about is lit through a
 * rounded window with a gold ring, and the card glides to sit beside it with a pointer: below what
 * is near the top, above what is near the bottom, never over it. Back, Next and Skip tips move
 * through it; tapping the lit control also moves on, without setting the control off. The second
 * stop asks the Learner to press and hold the page, as they would to save or share an ayah.
 * Seen once, under the `reader` tip id; "Show tips again" in Settings brings it back.
 */
export function ReaderTips({ hidden = false, voice = true, revealed = true }: Props) {
  const seen = useTips((s) => s.seen.includes('reader'));
  // Kept here, so a guide held back for a moment (the bars tucked by a recitation) resumes where it was.
  const [stepId, setStepId] = useState('tap');
  if (seen || hidden || !revealed) return null;
  return <Guide voice={voice} stepId={stepId} setStepId={setStepId} />;
}

function Guide({ voice, stepId, setStepId }: { voice: boolean; stepId: string; setStepId: (id: string) => void }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { reduceMotion } = useA11y();
  const nodes = useGuideTargets((s) => s.nodes);
  const present = useMemo(() => new Set(TARGET_IDS.filter((id) => !!nodes[id])), [nodes]);
  const steps = useMemo(() => guideSteps(voice, present), [voice, present]);
  const index = stepIndex(steps, stepId);
  const step: GuideStep = steps[index] ?? steps[0];
  const tips = shellText.tips;

  const rootRef = useRef<GuideNode>(null);
  const window = useWindowDimensions();
  const [laidOut, setLaidOut] = useState<Size | null>(null);
  // The window stands in until the guide's own layout arrives: the guide covers the reader, which fills it.
  const frame: Size = laidOut ?? { width: window.width, height: window.height };
  const [rects, setRects] = useState<Rects>({});
  const [heights, setHeights] = useState<Record<string, number>>({});
  // The stop the hold was finished on: moving to another stop clears it without an effect.
  const [heldOn, setHeldOn] = useState<string | null>(null);
  const held = heldOn === stepId;
  const doneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onRootLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width <= 0 || height <= 0) return;
    setLaidOut((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
  };

  // Measured on each step, on rotation and when a control mounts, then again once the header and
  // dock have finished sliding in, so the window lands on where the control really is.
  useEffect(() => {
    let alive = true;
    const run = async () => {
      const origin = await measure(rootRef.current);
      const found = await Promise.all(TARGET_IDS.map((id) => measure(nodes[id])));
      if (!alive) return;
      const ox = origin?.x ?? 0;
      const oy = origin?.y ?? 0;
      const next: Rects = {};
      TARGET_IDS.forEach((id, i) => {
        const r = found[i];
        next[id] = r ? { x: r.x - ox, y: r.y - oy, width: r.width, height: r.height } : null;
      });
      setRects((prev) => (TARGET_IDS.every((id) => sameRect(prev[id], next[id])) ? prev : next));
    };
    void run();
    const again = setTimeout(() => void run(), 450);
    return () => {
      alive = false;
      clearTimeout(again);
    };
  }, [frame.width, frame.height, nodes, stepId]);

  const cardW = Math.max(Math.min(frame.width - 2 * EDGE, CARD_MAX), 0);
  // Until its hidden copy is measured the card stays unseen (still pressable), then appears in place.
  const measured = heights[step.id] !== undefined;
  const card = { width: cardW, height: heights[step.id] ?? CARD_ESTIMATE };
  const edges = { top: insets.top, bottom: insets.bottom };
  const rawHole = step.target === 'page' ? pageBand(frame, edges, TARGET_IDS.map((id) => rects[id])) : holeFor(rects[step.target] ?? null, frame);
  const hole: Hole | null = trimHole(rawHole, card, frame, edges);
  const place = placeCard(hole, card, frame, edges);

  // Shared values for the window, the card and the pointer, so they glide on the UI thread.
  const fw = useSharedValue(0);
  const fh = useSharedValue(0);
  const hx = useSharedValue(0);
  const hy = useSharedValue(0);
  const hw = useSharedValue(0);
  const hh = useSharedValue(0);
  const hr = useSharedValue(0);
  const cx = useSharedValue(0);
  const cy = useSharedValue(0);
  const ax = useSharedValue(0);
  const shown = useSharedValue(0);
  const cardIn = useSharedValue(0);
  const pulse = useSharedValue(1);
  const fill = useSharedValue(0);
  const placed = useRef(false);

  useEffect(() => {
    shown.set(reduceMotion ? 1 : withTiming(1, { duration: 280 }));
  }, [reduceMotion, shown]);

  const holeKey = hole ? `${hole.x},${hole.y},${hole.width},${hole.height},${hole.radius}` : 'none';
  const placeKey = `${place.top},${place.left},${place.side}`;
  useEffect(() => {
    if (!measured) return;
    fw.set(frame.width);
    fh.set(frame.height);
    const now = reduceMotion || !placed.current;
    if (hole) {
      move(hx, hole.x, now);
      move(hy, hole.y, now);
      move(hw, hole.width, now);
      move(hh, hole.height, now);
      move(hr, hole.radius, now);
    } else {
      // The window closes into its own centre, so nothing is lit while the card stands alone.
      move(hx, hx.get() + hw.get() / 2, now);
      move(hy, hy.get() + hh.get() / 2, now);
      move(hw, 0, now);
      move(hh, 0, now);
    }
    move(cx, place.left, now);
    move(cy, place.top, now);
    const target = hole ? hole.x + hole.width / 2 - place.left - ARROW / 2 : 0;
    move(ax, Math.min(Math.max(target, 18), Math.max(cardW - 18 - ARROW, 18)), now);
    if (!placed.current) {
      placed.current = true;
      cardIn.set(reduceMotion ? 1 : withTiming(1, { duration: 220 }));
    }
    // Keyed on the values themselves: new objects for the same place must not restart a glide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holeKey, placeKey, measured, frame.width, frame.height, reduceMotion, cardW]);

  // One soft pulse of the ring on each new stop.
  const ring = useCallback(() => {
    if (reduceMotion) return;
    pulse.set(0);
    pulse.set(withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) }));
  }, [pulse, reduceMotion]);
  useEffect(() => {
    ring();
    cancelAnimation(fill);
    fill.set(0);
    return () => {
      if (doneTimer.current) clearTimeout(doneTimer.current);
      doneTimer.current = null;
    };
  }, [stepId, ring, fill]);

  const finish = useCallback(() => {
    void haptics.select();
    useTips.getState().markSeen('reader');
  }, []);
  const go = useCallback(
    (by: 1 | -1) => {
      const to = index + by;
      if (to >= steps.length) return finish();
      if (to < 0) return;
      void haptics.select();
      setStepId(steps[to].id);
    },
    [index, steps, finish, setStepId],
  );

  // Android's back button closes the guide rather than leaving the reader under it.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      finish();
      return true;
    });
    return () => sub.remove();
  }, [finish]);

  const holdStart = () => {
    if (!step.hold || held) return;
    fill.set(withTiming(1, { duration: HOLD_MS, easing: Easing.linear }));
  };
  const holdEnd = () => {
    if (!step.hold || held) return;
    cancelAnimation(fill);
    fill.set(withTiming(0, { duration: 160 }));
  };
  const holdDone = () => {
    if (!step.hold || held) return;
    setHeldOn(stepId);
    cancelAnimation(fill);
    fill.set(1);
    void haptics.success();
    AccessibilityInfo.announceForAccessibility(shellText.holdDone);
    doneTimer.current = setTimeout(() => {
      doneTimer.current = null;
      go(1);
    }, HOLD_DONE_MS);
  };
  const onTarget = () => {
    // On the hold stop a quick tap only shows the ring again: it is the holding that counts.
    if (step.hold) return ring();
    go(1);
  };

  const dimProps = useAnimatedProps(() => ({ d: dimPath(fw.value, fh.value, hx.value, hy.value, hw.value, hh.value, hr.value) }));
  const rootStyle = useAnimatedStyle(() => ({ opacity: shown.value }));
  const ringStyle = useAnimatedStyle(() => ({
    left: hx.value - 3,
    top: hy.value - 3,
    width: hw.value + 6,
    height: hh.value + 6,
    borderRadius: hr.value + 3,
    opacity: hw.value < 1 ? 0 : 1,
  }));
  const pulseStyle = useAnimatedStyle(() => ({
    left: hx.value - 3,
    top: hy.value - 3,
    width: hw.value + 6,
    height: hh.value + 6,
    borderRadius: hr.value + 3,
    opacity: hw.value < 1 ? 0 : 0.85 * (1 - pulse.value),
    transform: [{ scale: 1 + 0.12 * pulse.value }],
  }));
  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardIn.value,
    transform: [{ translateX: cx.value }, { translateY: cy.value }],
  }));
  const arrowStyle = useAnimatedStyle(() => ({ left: ax.value }));
  // The hold fills the lit lines from the right, the way the Mushaf reads.
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  const dim = j.dark ? 'rgba(0,0,0,0.72)' : 'rgba(12,14,22,0.6)';
  const textDirection = I18nManager.isRTL ? styles.rtl : styles.ltr;

  return (
    <Animated.View
      ref={rootRef}
      testID="reader-tips"
      accessibilityViewIsModal
      onLayout={onRootLayout}
      pointerEvents="box-none"
      style={[StyleSheet.absoluteFill, quranLtr, styles.root, rootStyle]}
    >
      {/* The dimmed screen catches every touch around the window, so nothing under it moves. */}
      <View
        testID="reader-tips-dim"
        style={StyleSheet.absoluteFill}
        onStartShouldSetResponder={() => true}
        onResponderRelease={ring}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Svg width={frame.width} height={frame.height} style={StyleSheet.absoluteFill}>
          <AnimatedPath animatedProps={dimProps} fill={dim} fillRule="evenodd" />
        </Svg>
      </View>
      <Animated.View pointerEvents="none" style={[styles.ring, { borderColor: j.gold }, ringStyle]} />
      <Animated.View pointerEvents="none" style={[styles.ring, styles.pulse, { borderColor: j.gold }, pulseStyle]} />

      {hole && (
        <Pressable
          testID="reader-tips-target"
          accessibilityRole="button"
          accessibilityLabel={tips[step.tip]?.title}
          onPress={onTarget}
          onPressIn={holdStart}
          onPressOut={holdEnd}
          onLongPress={step.hold ? holdDone : undefined}
          delayLongPress={HOLD_MS}
          style={[styles.target, { left: hole.x, top: hole.y, width: hole.width, height: hole.height, borderRadius: hole.radius }]}
        >
          {step.hold && (
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.fillTrack, { borderRadius: hole.radius }]}>
              <Animated.View style={[styles.fill, { backgroundColor: j.gold }, fillStyle]} />
            </View>
          )}
          {step.hold && held && (
            <View testID="reader-tips-hold-done" pointerEvents="none" style={styles.doneWrap}>
              <View style={[styles.done, textDirection, { backgroundColor: j.card, borderColor: j.gold }]}>
                <Icon name="check" color={j.goldText} size={18} mirror={false} />
                <Text style={[styles.doneText, { color: j.ink }]}>{shellText.holdDone}</Text>
              </View>
            </View>
          )}
        </Pressable>
      )}

      <Animated.View pointerEvents="box-none" style={[styles.cardSpot, { width: cardW }, cardStyle]}>
        {place.side !== 'center' && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.arrow,
              place.side === 'below' ? styles.arrowTop : styles.arrowBottom,
              { backgroundColor: j.card, borderColor: j.cardBorder },
              arrowStyle,
            ]}
          />
        )}
        <View
          style={[styles.card, textDirection, { backgroundColor: j.card, borderColor: j.cardBorder, shadowColor: j.ink }]}
        >
          <CardBody
            key={step.id}
            tip={tips[step.tip]}
            n={index + 1}
            total={steps.length}
            onSkip={finish}
            onBack={() => go(-1)}
            onNext={() => go(1)}
          />
        </View>
      </Animated.View>

      {/* Every card laid out unseen at the live width, so each stop is placed knowing its height. */}
      {cardW > 0 && (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.measure, { width: cardW }]}
        >
          {steps.map((s, i) => (
            <View
              key={s.id}
              onLayout={(e) => {
                const h = Math.ceil(e.nativeEvent.layout.height);
                setHeights((prev) => (prev[s.id] === h ? prev : { ...prev, [s.id]: h }));
              }}
              style={[styles.card, textDirection, styles.ghost]}
            >
              <CardBody ghost tip={tips[s.tip]} n={i + 1} total={steps.length} />
            </View>
          ))}
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { zIndex: 30, elevation: 30 },
  ltr: { direction: 'ltr' },
  rtl: { direction: 'rtl' },
  ring: { position: 'absolute', borderWidth: 2 },
  pulse: { borderWidth: 3 },
  target: { position: 'absolute', overflow: 'hidden' },
  fillTrack: { ...quranLtr, overflow: 'hidden', flexDirection: 'row-reverse' },
  fill: { height: '100%', opacity: 0.22 },
  doneWrap: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 8 },
  done: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    maxWidth: '100%',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1.5,
  },
  doneText: { fontFamily: 'Inter-SemiBold', fontSize: 14, flexShrink: 1 },
  cardSpot: { position: 'absolute', left: 0, top: 0 },
  arrow: {
    position: 'absolute',
    width: ARROW,
    height: ARROW,
    borderWidth: StyleSheet.hairlineWidth,
    transform: [{ rotate: '45deg' }],
  },
  arrowTop: { top: -ARROW / 2 + 1 },
  arrowBottom: { bottom: -ARROW / 2 + 1 },
  card: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 8,
  },
  ghost: { shadowOpacity: 0, elevation: 0 },
  measure: { position: 'absolute', left: 0, top: 0, opacity: 0 },
  content: { gap: 6 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 2 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotOn: { width: 16 },
  step: { fontFamily: 'Inter-SemiBold', fontSize: 12 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  body: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 6 },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 8, marginStart: 'auto' },
  button: { minHeight: 44, minWidth: 44, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  skip: { paddingHorizontal: 6, flexShrink: 1 },
  outline: { borderWidth: 1 },
  primary: { paddingHorizontal: 20 },
  skipText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  backText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  primaryText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
});
