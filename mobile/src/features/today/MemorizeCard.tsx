import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Card } from '../../ui/primitives/Card';
import { ShimmerList } from '../../ui/Shimmer';
import { busiestJuz, juzAyahCount, useMemorizeSummary } from './useMemorizeSummary';

export { busiestJuz, juzAyahCount };

/** How much of the current juz is memorized, with a tap-through to the Memorize tab. */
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
  const fraction = total > 0 ? Math.min(1, Math.max(0, memorized / total)) : 0;
  const pct = total > 0 ? Math.round(fraction * 100) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Memorize: ${total > 0 ? `${memorized} of ${total}` : memorized} in Juz ${juz}`}
      onPress={() => {
        void haptics.select();
        router.navigate('/memorize');
      }}
      style={({ pressed }) => [styles.pad, pressed && styles.pressed]}
    >
      <Card testID="memorize-card" style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={[styles.label, { color: j.accent }]}>Memorize</Text>
          <View style={[styles.juzPill, { backgroundColor: withAlpha(j.accent, 0.12) }]}>
            <Text style={[styles.juzPillText, { color: j.accent }]}>{`Juz ${juz}`}</Text>
          </View>
        </View>
        <View style={styles.countRow}>
          <View style={styles.countGroup}>
            <Text style={[styles.count, { color: j.ink }]}>{total > 0 ? `${memorized} / ${total}` : `${memorized}`}</Text>
            <Text style={[styles.countUnit, { color: j.soft }]}>ayahs memorized</Text>
          </View>
          {pct !== null ? (
            <Text style={[styles.pct, { color: j.soft }]}>{`${pct}% · Open ›`}</Text>
          ) : (
            <Text style={[styles.pct, { color: j.soft }]}>Open ›</Text>
          )}
        </View>
        {total > 0 ? (
          <View style={[styles.track, { backgroundColor: withAlpha(j.accent, 0.14) }]}>
            <View style={[styles.fill, { width: `${fraction * 100}%`, backgroundColor: j.accent }]} />
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  card: { padding: 18, gap: 10 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  juzPill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  juzPillText: { fontFamily: 'Inter-SemiBold', fontSize: 12 },
  countRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  countGroup: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexShrink: 1 },
  count: { fontFamily: 'Fraunces-SemiBold', fontSize: 28, fontVariant: ['tabular-nums'] },
  countUnit: { fontFamily: 'Inter-Regular', fontSize: 13 },
  pct: { fontFamily: 'Inter-Medium', fontSize: 13 },
  track: { height: 5, width: '100%', borderRadius: 2.5, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2.5 },
});
