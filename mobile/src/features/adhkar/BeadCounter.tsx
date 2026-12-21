import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse } from 'react-native-svg';
import { copy } from '../../copy';
import { radius, size as fontSize, space } from '../../theme/scale';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, numeric, type as typeTokens } from '../../theme/type';
import { useA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { isCompact } from './counting';
import { counterState } from './logic';

/** A misbaha holds 33 beads; a longer count is told on one ring, filled in proportion. */
export const MAX_BEADS = 33;
const RING = 168;
const THREAD = RING / 2 - 12;
/** The glow of a dhikr just finished: over before the page turns (400 ms after the last tap). */
const GLOW_MS = 380;
/** The compact bar of a dhikr said once. */
const BAR = 76;

/** How many beads the ring has for a step of `target`, and how many of them `inStep` fills. */
export function beadsFor(target: number, inStep: number): { beads: number; filled: number } {
  const beads = Math.min(Math.max(target, 1), MAX_BEADS);
  const filled = target <= MAX_BEADS ? inStep : Math.floor((inStep * beads) / target);
  return { beads, filled: Math.min(Math.max(filled, 0), beads) };
}

/** What a screen reader says of the counter: "Done", or the step and what is left. */
export function counterLabel(steps: number[], taps: number): string {
  const s = counterState(steps, taps);
  if (s.done) return copy.adhkar.counterDone;
  const stepText = s.steps > 1 ? copy.adhkar.step(s.step, s.steps) : null;
  return [stepText, copy.adhkar.counterLabel(s.stepTarget - s.inStep)].filter(Boolean).join(', ');
}

/** The counter's two extras for a hand that over-counted: a long press, and the screen reader's own action, each take one back. */
export function untapProps(onUntap: (() => void) | undefined) {
  if (!onUntap) return {};
  return {
    onLongPress: onUntap,
    accessibilityHint: copy.adhkar.takeOneBackHint,
    accessibilityActions: [{ name: 'decrement', label: copy.adhkar.takeOneBack }],
    onAccessibilityAction: (e: { nativeEvent: { actionName: string } }) => {
      if (e.nativeEvent.actionName === 'decrement') onUntap();
    },
  };
}

/**
 * The tap counter as a string of prayer beads: one bead per count of the current step (33 at most),
 * strung round a thread with the long leading bead at the top. Each tap fills the next bead; the
 * count shows in the middle ("2 / 3"), then "Done". The whole ring and the space around it is one
 * button, so a thumb finds it without looking. A count of one still waits for its tap. Pressing and
 * holding takes one count back (also for a dhikr already done), for a tap that came one too many.
 */
export function BeadCounter({ steps, taps, onTap, onUntap }: { steps: number[]; taps: number; onTap(): void; onUntap?(): void }) {
  const j = useJariya();
  const s = counterState(steps, taps);
  const { beads, filled } = beadsFor(s.stepTarget, s.done ? s.stepTarget : s.inStep);
  const stepText = s.steps > 1 ? copy.adhkar.step(s.step, s.steps) : null;
  const label = counterLabel(steps, taps);

  // The last tap of a dhikr sends one soft ring of gold out from the thread. Only that tap: a
  // dhikr already done when its page opens is simply done, and with Reduce Motion nothing moves.
  const { reduceMotion } = useA11y();
  const [glow] = useState(() => {
    const value = new Animated.Value(0);
    return {
      value,
      style: {
        opacity: value.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.6, 0] }),
        transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.1] }) }],
      },
    };
  });
  const wasDone = useRef(s.done);
  useEffect(() => {
    const before = wasDone.current;
    wasDone.current = s.done;
    if (!s.done || before || reduceMotion) return;
    const anim = Animated.timing(glow.value, { toValue: 1, duration: GLOW_MS, easing: Easing.out(Easing.quad), useNativeDriver: true });
    anim.start();
    return () => {
      anim.stop();
      glow.value.setValue(0);
    };
  }, [s.done, reduceMotion, glow]);

  const press = {
    testID: 'adhkar-counter',
    accessibilityRole: 'button' as const,
    accessibilityLabel: label,
    accessibilityState: { disabled: s.done },
    // A done counter is not "disabled" to the touch: its long press still takes one back.
    onPress: s.done ? undefined : onTap,
    ...untapProps(onUntap),
  };

  // A dhikr said once needs no ring: one bar to press, one bead in it.
  if (isCompact(steps)) {
    return (
      <Pressable {...press} style={({ pressed }) => [styles.bar, { borderColor: s.done ? j.goldText : j.outline }, pressed && styles.pressed]}>
        <Animated.View testID="adhkar-counter-glow" pointerEvents="none" style={[styles.barGlow, { borderColor: j.gold }, glow.style]} />
        <View style={styles.barBody} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <View
            testID={s.done ? 'bead-on' : 'bead'}
            style={[styles.barBead, s.done ? { backgroundColor: j.goldText, borderColor: j.goldText } : { backgroundColor: j.bg, borderColor: j.outline }]}
          />
          {s.done ? <Icon name="check" color={j.goldText} size={22} /> : null}
          <Text maxFontSizeMultiplier={1.4} style={[styles.barText, { color: s.done ? j.goldText : j.ink }]}>
            {s.done ? copy.adhkar.counterDone : copy.adhkar.tapWhenSaid}
          </Text>
        </View>
      </Pressable>
    );
  }

  const c = RING / 2;
  // The leading bead takes the slot at the top; the counted beads share the rest of the thread.
  const slots = beads + 1;
  const bead = Math.min(7.5, ((Math.PI * THREAD) / slots) * 0.78);
  const at = (slot: number) => {
    const a = -Math.PI / 2 + (slot * 2 * Math.PI) / slots;
    return { x: c + THREAD * Math.cos(a), y: c + THREAD * Math.sin(a) };
  };

  return (
    <Pressable
      {...press}
      style={({ pressed }) => [styles.zone, pressed && styles.pressed]}
    >
      {stepText ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.step, { color: j.goldText }]}>
          {stepText}
        </Text>
      ) : null}
      <View style={styles.ring} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Animated.View testID="adhkar-counter-glow" pointerEvents="none" style={[styles.glow, { borderColor: j.gold }, glow.style]} />
        <Svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`} accessible={false}>
          <Circle cx={c} cy={c} r={THREAD} stroke={j.ringTrack} strokeWidth={1.2} fill="none" />
          <Ellipse cx={c} cy={c - THREAD} rx={bead * 0.75} ry={bead * 1.5} fill={j.goldText} />
          {Array.from({ length: beads }, (_, i) => {
            const p = at(i + 1);
            const on = i < filled;
            return (
              <Circle
                key={i}
                testID={on ? 'bead-on' : 'bead'}
                cx={p.x}
                cy={p.y}
                r={bead}
                fill={on ? j.goldText : j.bg}
                stroke={on ? j.goldText : j.outline}
                strokeWidth={on ? 0 : 1}
              />
            );
          })}
        </Svg>
        <View style={styles.centre} pointerEvents="none">
          {s.done ? (
            <>
              <Icon name="check" color={j.goldText} size={28} />
              <Text maxFontSizeMultiplier={1.4} style={[styles.done, { color: j.goldText }]}>
                {copy.adhkar.counterDone}
              </Text>
            </>
          ) : (
            <Text maxFontSizeMultiplier={1.4} style={[styles.tally, { color: j.ink }]}>
              {copy.adhkar.tally(s.inStep, s.stepTarget)}
            </Text>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  zone: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: space.sm, minHeight: RING + space.xl },
  pressed: { opacity: 0.78 },
  bar: { flex: 1, minHeight: BAR, marginHorizontal: space.sm, borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth * 2, alignItems: 'center', justifyContent: 'center' },
  barGlow: { ...StyleSheet.absoluteFill, borderRadius: radius.card, borderWidth: 3 },
  barBody: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  barBead: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5 },
  barText: { fontFamily: typeTokens.uiMedium, fontSize: fontSize.body, lineHeight: 22 },
  step: { fontFamily: typeTokens.uiMedium, fontSize: fontSize.footnote, lineHeight: 18, letterSpacing: 0.4, marginBottom: space.xs, ...numeric },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', top: RING / 2 - THREAD, left: RING / 2 - THREAD, width: THREAD * 2, height: THREAD * 2, borderRadius: THREAD, borderWidth: 3 },
  centre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: space.hair },
  tally: { fontFamily: typeTokens.display, fontSize: 30, lineHeight: 38, ...numeric },
  done: { fontFamily: typeTokens.uiMedium, fontSize: fontSize.subhead, lineHeight: 20 },
});
