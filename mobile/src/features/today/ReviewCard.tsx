import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';

/** Memorized ayat that are due again. Drawn only when there are some. */
export function ReviewCard({ due }: { due: number }) {
  const j = useJariya();
  if (due <= 0) return null;
  const count = copy.dueCount(due);
  return (
    <Pressable
      testID="review-card"
      accessibilityRole="button"
      accessibilityLabel={`${copy.reviewStrengthen}, ${count}`}
      onPress={() => {
        void haptics.select();
        router.push('/review');
      }}
      style={({ pressed }) => [styles.pad, pressed && styles.pressed]}
    >
      <Card style={styles.card}>
        <Text style={[styles.title, { color: j.ink }]}>{copy.reviewStrengthen}</Text>
        <Text style={[styles.count, { color: j.accent }]}>{count}</Text>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  pressed: { opacity: 0.78 },
  card: { padding: 18, gap: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' },
  title: { flexShrink: 1, fontFamily: 'Fraunces-SemiBold', fontSize: 18, lineHeight: 26 },
  count: { fontFamily: 'Inter-SemiBold', fontSize: 14, lineHeight: 20 },
});
