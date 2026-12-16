import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse } from 'react-native-svg';
import { copy } from '../../copy';
import { size as fontSize, space } from '../../theme/scale';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, numeric, type as typeTokens } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { counterState } from './logic';

/** A misbaha holds 33 beads; a longer count is told on one ring, filled in proportion. */
export const MAX_BEADS = 33;
const RING = 168;
const THREAD = RING / 2 - 12;

/** How many beads the ring has for a step of `target`, and how many of them `inStep` fills. */
export function beadsFor(target: number, inStep: number): { beads: number; filled: number } {
  const beads = Math.min(Math.max(target, 1), MAX_BEADS);
  const filled = target <= MAX_BEADS ? inStep : Math.floor((inStep * beads) / target);
  return { beads, filled: Math.min(Math.max(filled, 0), beads) };
}

/**
 * The tap counter as a string of prayer beads: one bead per count of the current step (33 at most),
 * strung round a thread with the long leading bead at the top. Each tap fills the next bead; the
 * count shows in the middle ("2 / 3"), then "Done". The whole ring and the space around it is one
 * button, so a thumb finds it without looking. A count of one still waits for its tap.
 */
export function BeadCounter({ steps, taps, onTap }: { steps: number[]; taps: number; onTap(): void }) {
  const j = useJariya();
  const s = counterState(steps, taps);
  const { beads, filled } = beadsFor(s.stepTarget, s.done ? s.stepTarget : s.inStep);
  const left = s.stepTarget - s.inStep;
  const stepText = s.steps > 1 ? copy.adhkar.step(s.step, s.steps) : null;
  const label = s.done ? copy.adhkar.counterDone : [stepText, copy.adhkar.counterLabel(left)].filter(Boolean).join(', ');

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
      testID="adhkar-counter"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: s.done }}
      disabled={s.done}
      onPress={onTap}
      style={({ pressed }) => [styles.zone, pressed && styles.pressed]}
    >
      {stepText ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.step, { color: j.goldText }]}>
          {stepText}
        </Text>
      ) : null}
      <View style={styles.ring} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`} accessible={false}>
          <Circle cx={c} cy={c} r={THREAD} stroke={j.ringTrack} strokeWidth={1.2} fill="none" />
          <Ellipse cx={c} cy={c - THREAD} rx={bead * 0.75} ry={bead * 1.5} fill={j.gold} />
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
                fill={on ? j.gold : j.bg}
                stroke={on ? j.gold : j.outline}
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
  step: { fontFamily: typeTokens.uiMedium, fontSize: fontSize.footnote, lineHeight: 18, letterSpacing: 0.4, marginBottom: space.xs, ...numeric },
  ring: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  centre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: space.hair },
  tally: { fontFamily: typeTokens.display, fontSize: 30, lineHeight: 38, ...numeric },
  done: { fontFamily: typeTokens.uiMedium, fontSize: fontSize.subhead, lineHeight: 20 },
});
