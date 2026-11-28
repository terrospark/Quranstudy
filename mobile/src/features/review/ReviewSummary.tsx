import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { RippleStreak } from '../../ui/ripple/RippleStreak';

interface ReviewSummaryProps {
  good: number;
  total: number;
  onDone: () => void;
}

/** The end of a session: one ring per remembered ayah (up to 7). */
export function ReviewSummary({ good, total, onDone }: ReviewSummaryProps) {
  const j = useJariya();
  return (
    <View style={styles.wrap}>
      <RippleStreak days={Math.min(good, 7)} size={140} celebrate={good > 0} />
      <Text accessibilityRole="header" style={[styles.headline, { color: j.ink }]}>
        {copy.reviewScore(good, total)}
      </Text>
      <Text style={[styles.body, { color: j.soft }]}>{copy.reviewSummaryBody}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={onDone}
        style={[styles.button, { backgroundColor: j.buttonFill }]}
      >
        <Text style={[styles.buttonText, { color: j.buttonInk }]}>{copy.done}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 24, paddingHorizontal: 20, paddingVertical: 32 },
  headline: { fontFamily: 'Fraunces-SemiBold', fontSize: 24, lineHeight: 32, textAlign: 'center' },
  body: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  button: {
    minHeight: 48,
    minWidth: 160,
    paddingHorizontal: 28,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
});
