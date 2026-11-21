import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Card } from '../../ui/primitives/Card';
import { ShimmerList } from '../../ui/Shimmer';
import { busiestJuz, juzAyahCount, useMemorizeSummary } from './useMemorizeSummary';

export { busiestJuz, juzAyahCount };

/** How much of the current juz is memorized. Read-only in stage 1. */
export function MemorizeCard() {
  const j = useJariya();
  const card = useMemorizeSummary();

  if (card.status === 'error') return <ErrorCard error={card.error} message={copy.errorMemorize} onRetry={card.retry} />;
  if (card.status === 'hidden') return null;
  if (card.status === 'loading') {
    return (
      <View style={styles.pad}>
        <ShimmerList rows={1} rowHeight={116} />
      </View>
    );
  }
  const { juz, memorized, total } = card;
  return (
    <Card testID="memorize-card" style={styles.card}>
      <Text style={[styles.label, { color: j.accent }]}>Memorize</Text>
      <Text style={[styles.count, { color: j.ink }]}>{total > 0 ? `${memorized} / ${total}` : `${memorized}`}</Text>
      <Text style={[styles.detail, { color: j.soft }]}>{`Juz ${juz}`}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { marginHorizontal: 20, padding: 18, gap: 6 },
  label: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  count: { fontFamily: 'Fraunces-SemiBold', fontSize: 28 },
  detail: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
});
