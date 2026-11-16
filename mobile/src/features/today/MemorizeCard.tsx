import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import type { HifzSummary, Juz } from '../../api/types';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { ShimmerList } from '../../ui/Shimmer';
import { useMemorizeSummary } from './useMemorizeSummary';

const DEFAULT_JUZ = 30;

/** The summary does not say which juz was touched last: use the busiest one, or juz 30. */
export function busiestJuz(summary: HifzSummary): number {
  let juz = DEFAULT_JUZ;
  let best = 0;
  for (const p of Object.values(summary.juzs)) {
    const n = p.memorized + p.learning;
    if (n > best) {
      best = n;
      juz = p.key;
    }
  }
  return juz;
}

/** Ayahs in a juz, from its "first-last" ranges per chapter. */
export function juzAyahCount(juz: Juz): number {
  return Object.values(juz.verseMapping).reduce((sum, range) => {
    const [a, b] = range.split('-').map(Number);
    return Number.isInteger(a) && Number.isInteger(b) && b >= a ? sum + b - a + 1 : sum;
  }, 0);
}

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
    <Glass kind="card" radius={24} testID="memorize-card" style={styles.card}>
      <Text style={[styles.label, { color: j.accent }]}>Memorize</Text>
      <Text style={[styles.count, { color: j.ink }]}>{total > 0 ? `${memorized} / ${total}` : `${memorized}`}</Text>
      <Text style={[styles.detail, { color: j.soft }]}>{`Juz ${juz}`}</Text>
    </Glass>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { marginHorizontal: 20, padding: 18, gap: 6 },
  label: { fontFamily: 'Inter-SemiBold', fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' },
  count: { fontFamily: 'Sora-SemiBold', fontSize: 28 },
  detail: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
});
