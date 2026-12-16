import { router } from '../../navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useHifzDue } from '../../api/hifz';
import { useHifzSummary } from '../../api/queries';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { ErrorCard } from '../../ui/ErrorCard';
import { Card } from '../../ui/primitives/Card';
import { Shimmer } from '../../ui/Shimmer';

const CHIP_HEIGHT = 76;

function Chip({ value, label, accent = false }: { value: number; label: string; accent?: boolean }) {
  const j = useJariya();
  return (
    <Card style={styles.chip}>
      <View accessible accessibilityLabel={copy.tileAyat(label, value)}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.value, { color: accent ? j.accent : j.ink }]}>
          {value}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.soft }]}>
          {label}
        </Text>
      </View>
    </Card>
  );
}

/** Memorized and Learning, from the summary. Nothing is shown as a number until the server has answered. */
export function SummaryChips({ learnerId }: { learnerId: string | null }) {
  const summary = useHifzSummary(learnerId);
  if (summary.data) {
    return (
      <View style={styles.row}>
        <Chip value={summary.data.memorized} label={copy.journeyMemorized} />
        <Chip value={summary.data.learning} label={copy.journeyLearning} accent />
      </View>
    );
  }
  if (summary.error) {
    return <ErrorCard error={summary.error} message={copy.errorMemorize} onRetry={() => void summary.refetch()} />;
  }
  return (
    <View accessible accessibilityLabel={copy.grammarLoading} accessibilityRole="progressbar" style={styles.pad}>
      <Shimmer width="100%" height={CHIP_HEIGHT} radius={14} />
    </View>
  );
}

/** "Start review (N due)" when something is due; nothing at all when nothing is. */
export function ReviewButton({ learnerId }: { learnerId: string | null }) {
  const j = useJariya();
  const due = useHifzDue(learnerId);
  if (due.data) {
    const n = due.data.length;
    if (n === 0) return null;
    return (
      <View style={styles.pad}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/review')}
          style={({ pressed }) => [styles.button, { backgroundColor: j.buttonFill, opacity: pressed ? 0.85 : 1 }]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.buttonInk }]}>
            {copy.startReviewDue(n)}
          </Text>
        </Pressable>
      </View>
    );
  }
  if (due.error) return <ErrorCard error={due.error} message={copy.errorReview} onRetry={() => void due.refetch()} />;
  return (
    <View accessible accessibilityLabel={copy.grammarLoading} accessibilityRole="progressbar" style={styles.pad}>
      <Shimmer width="100%" height={52} radius={26} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 20 },
  chip: { flexGrow: 1, flexBasis: 96, minHeight: CHIP_HEIGHT, padding: 14, justifyContent: 'center' },
  value: { fontFamily: 'Fraunces-SemiBold', fontSize: 24 },
  label: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  pad: { paddingHorizontal: 20 },
  button: {
    minHeight: 52,
    borderRadius: 26,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
});
