import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { radius, size as fontSize, space } from '../../theme/scale';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { useA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';

/** How long the way back stays offered. */
export const UNDO_MS = 5000;
const FADE_MS = 160;

/**
 * A quiet bar that says what just happened and offers to take it back, for a few seconds: used
 * after "Start again", which acts at once. It is announced to a screen reader when it appears,
 * fades in unless Reduce Motion is on, and goes by itself (`onExpire`) when the time is up. It
 * sits in the page's flow, so the controls at the foot of the screen never move under a thumb.
 */
export function UndoBar({ message, actionLabel, onUndo, onExpire, ms = UNDO_MS }: { message: string; actionLabel: string; onUndo(): void; onExpire(): void; ms?: number }) {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const [fade] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility?.(message);
  }, [message]);

  useEffect(() => {
    if (reduceMotion) return;
    const anim = Animated.timing(fade, { toValue: 1, duration: FADE_MS, easing: Easing.out(Easing.quad), useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [fade, reduceMotion]);

  useEffect(() => {
    const timer = setTimeout(onExpire, ms);
    return () => clearTimeout(timer);
  }, [onExpire, ms]);

  return (
    <Animated.View
      testID="adhkar-undo-bar"
      accessibilityLiveRegion="polite"
      style={[styles.bar, { backgroundColor: j.card, borderColor: j.cardBorder, opacity: fade }]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.message, { color: j.ink }]}>
        {message}
      </Text>
      <View>
        <Pressable
          testID="adhkar-undo"
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          hitSlop={8}
          onPress={onUndo}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.actionText, { color: j.tintInk }]}>
            {actionLabel}
          </Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    marginHorizontal: space.lg,
    marginBottom: space.xs,
    paddingStart: space.lg,
    paddingEnd: space.xs,
    minHeight: 48,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  message: { flexShrink: 1, fontFamily: typeTokens.ui, fontSize: fontSize.subhead, lineHeight: 22 },
  action: { minHeight: 44, minWidth: 44, paddingHorizontal: space.lg, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontFamily: typeTokens.uiMedium, fontSize: fontSize.subhead, lineHeight: 22 },
  pressed: { opacity: 0.72 },
});
