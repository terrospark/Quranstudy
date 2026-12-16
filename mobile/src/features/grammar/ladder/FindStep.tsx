import { router } from '../../../navigation/router';
import { Pressable, StyleSheet } from 'react-native';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { ROUTE } from '../route';

export const PLACEMENT_ROUTE = '/practice/grammar-placement';

/** "Not a beginner? Find your step": opens the placement check. Hidden once every rung is climbed. */
export function FindStep({ learnerId, done }: { learnerId: string | null; done: readonly string[] }) {
  const j = useJariya();
  if (!learnerId || ROUTE.every((w) => done.includes(w.id))) return null;
  return (
    <Pressable
      testID="ladder-find"
      accessibilityRole="button"
      onPress={() => router.push(PLACEMENT_ROUTE as never)}
      style={({ pressed }) => [styles.press, pressed && styles.pressed]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.link, { color: j.accent }]}>
        {copy.ladderFind}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  press: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  link: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 20 },
  pressed: { opacity: 0.7 },
});
