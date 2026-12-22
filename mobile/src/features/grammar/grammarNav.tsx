import { router } from '../../navigation/router';
import { Pressable, StyleSheet } from 'react-native';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { Icon } from '../../ui/icons';

/** Round 44 pt back button, as on the boards. */
export function RoundBack({ onPress, label = copy.readerBack }: { onPress: () => void; label?: string }) {
  const j = useJariya();
  return (
    <Pressable
      testID="grammar-back"
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.back, { backgroundColor: j.card, borderColor: j.cardBorder }, pressed && styles.pressed]}
    >
      <Icon name="back" color={j.ink} size={20} />
    </Pressable>
  );
}

/** Leave a grammar screen: back where the Learner came from, else the Learn tab. */
export function leaveGrammar() {
  if (router.canGoBack()) router.back();
  else router.replace('/learn' as never);
}

/** Go straight on to another rung. It takes this one's place, so Back still leads to the ladder. */
export const openStep = (waypointId: string) =>
  router.replace(`/practice/grammar-chapter?wp=${encodeURIComponent(waypointId)}` as never);

const styles = StyleSheet.create({
  back: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.85 },
});
