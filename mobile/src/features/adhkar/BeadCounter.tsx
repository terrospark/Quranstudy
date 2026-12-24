import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { copy } from '../../copy';
import { isRtl } from '../../i18n/language';
import { useLanguageCode } from '../../i18n/store';
import { radius, size as fontSize, space } from '../../theme/scale';
import { MAX_FONT_SCALE, numeric, type as typeTokens } from '../../theme/type';
import { useA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { isCompact } from './counting';
import { Rosette, useLacquer } from './Lacquer';
import { counterState } from './logic';

const MEDALLION = 156;
/** The glow of a dhikr just finished: over before the page turns (400 ms after the last tap). */
const GLOW_MS = 380;
/** The compact bar of a dhikr said once. */
const BAR = 66;
const BAR_SCALE = 1.4;
/** Where the screen is narrower than this for its text size, the bar's words take the medallion's room. */
const BAR_ROOM = 280;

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
 * The tap counter as an illuminator's medallion: a petal turns gold for each count of the current
 * step (33 petals at most, a longer count fills them in proportion). The count shows in the middle
 * ("2 / 3"), then "Done". The whole medallion and the space around it is one button, so a thumb
 * finds it without looking. A count of one still waits for its tap. Pressing and holding takes one
 * count back (also for a dhikr already done), for a tap that came one too many. It is drawn in the
 * lacquer's colours, for the dock it sits on.
 */
export function BeadCounter({ steps, taps, onTap, onUntap }: { steps: number[]; taps: number; onTap(): void; onUntap?(): void }) {
  const l = useLacquer();
  const rtl = isRtl(useLanguageCode());
  const { width, fontScale } = useWindowDimensions();
  const barMedallion = width / Math.min(fontScale, BAR_SCALE) >= BAR_ROOM;
  const s = counterState(steps, taps);
  const filled = s.done ? s.stepTarget : s.inStep;
  const stepText = s.steps > 1 ? copy.adhkar.step(s.step, s.steps) : null;
  const label = counterLabel(steps, taps);

  // The last tap of a dhikr sends one soft ring of gold out from the petals. Only that tap: a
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

  // A dhikr said once needs no count: one bar to press, which turns gold.
  if (isCompact(steps)) {
    const ink = s.done ? l.onFlap : l.paper;
    return (
      <Pressable {...press} style={({ pressed }) => [styles.bar, { borderColor: l.metal, backgroundColor: s.done ? l.metal : l.ground }, pressed && styles.pressed]}>
        <Animated.View testID="adhkar-counter-glow" pointerEvents="none" style={[styles.barGlow, { borderColor: l.metalHi }, glow.style]} />
        <View style={styles.barBody} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {s.done ? <Icon name="check" color={ink} size={24} /> : barMedallion ? <Rosette size={46} total={s.stepTarget} done={filled} rtl={rtl} l={l} /> : null}
          <Text maxFontSizeMultiplier={BAR_SCALE} style={[styles.barText, { color: ink }]}>
            {s.done ? copy.adhkar.counterDone : copy.adhkar.tapWhenSaid}
          </Text>
        </View>
      </Pressable>
    );
  }

  return (
    <Pressable {...press} style={({ pressed }) => [styles.zone, pressed && styles.pressed]}>
      {stepText ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.step, { color: l.metalHi }]}>
          {stepText}
        </Text>
      ) : null}
      <View style={styles.medallion} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Animated.View testID="adhkar-counter-glow" pointerEvents="none" style={[styles.glow, { borderColor: l.metalHi }, glow.style]} />
        <Rosette size={MEDALLION} petal={12.5} total={s.stepTarget} done={filled} rtl={rtl} l={l}>
          {s.done ? (
            <>
              <Icon name="check" color={l.metalHi} size={28} />
              <Text maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit style={[styles.done, { color: l.metalHi }]}>
                {copy.adhkar.counterDone}
              </Text>
            </>
          ) : (
            <Text maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit style={[styles.tally, { color: l.paper }]}>
              {copy.adhkar.tally(s.inStep, s.stepTarget)}
            </Text>
          )}
        </Rosette>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  zone: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.78 },
  bar: { flex: 1, minHeight: BAR, marginHorizontal: space.md, borderRadius: radius.pill, borderWidth: 1.6, alignItems: 'center', justifyContent: 'center' },
  barGlow: { ...StyleSheet.absoluteFill, borderRadius: radius.pill, borderWidth: 3 },
  barBody: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.md, paddingVertical: space.sm },
  barText: { flexShrink: 1, fontFamily: typeTokens.uiSemiBold, fontSize: fontSize.body, lineHeight: 22 },
  step: { fontFamily: typeTokens.uiSemiBold, fontSize: fontSize.footnote, lineHeight: 18, marginBottom: space.xs, ...numeric },
  medallion: { width: MEDALLION, height: MEDALLION, alignItems: 'center', justifyContent: 'center' },
  glow: { ...StyleSheet.absoluteFill, borderRadius: MEDALLION / 2, borderWidth: 3 },
  // The disc inside the petals is 78 points across.
  tally: { maxWidth: 70, fontFamily: typeTokens.display, fontSize: 28, lineHeight: 34, textAlign: 'center', ...numeric },
  done: { maxWidth: 66, fontFamily: typeTokens.uiSemiBold, fontSize: fontSize.subhead, lineHeight: 20, textAlign: 'center' },
});
