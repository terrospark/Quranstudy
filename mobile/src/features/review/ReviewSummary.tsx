import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { Glass } from '../../ui/Glass';
import { reviewText } from './reviewText';
import type { ReviewResult } from './session';

interface ReviewSummaryProps {
  good: number;
  total: number;
  /** Each ayah's saved result, in session order. */
  results: (ReviewResult | null)[];
  /** The same ayat again, from the first. */
  onAgain: () => void;
  onDone: () => void;
}

/** The end of a session: one ring per ayah (filled where remembered), the score, Start again and Done. */
export function ReviewSummary({ good, total, results, onAgain, onDone }: ReviewSummaryProps) {
  const j = useJariya();
  return (
    <View style={styles.wrap}>
      <Glass style={styles.card}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.rings}>
          {results.map((result, i) => (
            <View
              key={i}
              testID={result === 'good' ? 'review-ring-good' : 'review-ring'}
              style={[
                styles.ring,
                result === 'good'
                  ? { borderColor: j.accent, backgroundColor: j.tintFill }
                  : { borderColor: j.outline },
              ]}
            />
          ))}
        </View>
        <Text accessibilityRole="header" style={[styles.headline, { color: j.ink }]}>
          {copy.reviewScore(good, total)}
        </Text>
        <Text style={[styles.body, { color: j.soft }]}>{copy.reviewSummaryBody}</Text>
      </Glass>
      <View style={styles.buttons}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={reviewText.reviewStartAgain}
          onPress={onAgain}
          style={[styles.button, { backgroundColor: j.card, borderColor: j.cardBorder, borderWidth: 1 }]}
        >
          <Text style={[styles.buttonText, { color: j.ink }]}>{reviewText.reviewStartAgain}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.done}
          onPress={onDone}
          style={[styles.button, { backgroundColor: j.buttonFill }]}
        >
          <Text style={[styles.buttonText, { color: j.buttonInk }]}>{copy.done}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16, paddingHorizontal: 20, paddingTop: 8 },
  card: { alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingVertical: 32 },
  rings: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 },
  ring: { width: 36, height: 36, borderRadius: 999, borderWidth: 3 },
  headline: { fontFamily: 'Fraunces-SemiBold', fontSize: 28, lineHeight: 34, textAlign: 'center' },
  body: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 280 },
  buttons: { flexDirection: 'row', gap: 12 },
  button: {
    flex: 1,
    minHeight: 56,
    paddingHorizontal: 16,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 17, textAlign: 'center' },
});
