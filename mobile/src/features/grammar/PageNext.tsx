import { createContext, useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';

/** The way on that the open page offers, as the lesson's bottom bar shows it. */
export interface NextAction {
  testID: string;
  label: string;
  /** What a screen reader says, when it is more than the label. */
  said?: string;
  onPress: () => void;
}

/** Set by a screen with a bottom bar: the open page hands its way on to the bar instead of drawing it. */
export const NextBar = createContext<((action: NextAction | null) => void) | null>(null);

/**
 * The way on from a page. In a lesson it is always the one button at the bottom of the screen, so a
 * Learner never has two of them to choose from and never scrolls to find it. A screen without that bar
 * (steadying, finding a step) gets the button right here.
 */
export function PageNext({ testID, label = copy.routePracticeNext, said, onPress }: Partial<NextAction> & Pick<NextAction, 'testID' | 'onPress'>) {
  const j = useJariya();
  const offer = useContext(NextBar);
  const latest = useRef(onPress);
  useEffect(() => {
    latest.current = onPress;
  });
  useLayoutEffect(() => {
    if (!offer) return;
    offer({ testID, label, said, onPress: () => latest.current() });
    return () => offer(null);
  }, [offer, testID, label, said]);
  if (offer) return null;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={said}
      onPress={onPress}
      style={({ pressed }) => [styles.filled, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.text, { color: j.buttonInk }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  filled: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 10 },
  text: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  pressed: { opacity: 0.85 },
});
