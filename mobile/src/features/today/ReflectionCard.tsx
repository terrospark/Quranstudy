import { QuranText } from '../../ui/QuranText';
import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Card } from '../../ui/primitives/Card';
import { ShimmerList } from '../../ui/Shimmer';
import { useReflectionText } from './useReflectionText';

/** The day's few ayahs (one surah) with their translation and reference. */
export function ReflectionCard() {
  const j = useJariya();
  const reflection = useReflectionText();

  if (reflection.status === 'error') {
    return <ErrorCard error={reflection.error} message={copy.errorReflection} onRetry={reflection.retry} />;
  }
  if (reflection.status === 'empty') return null;
  if (reflection.status === 'loading') {
    return (
      <View style={styles.pad}>
        <ShimmerList rows={1} rowHeight={180} />
      </View>
    );
  }
  const { arabic, translation, credit } = reflection;

  return (
    <Card testID="reflection-card" style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={[styles.label, { color: j.ink }]}>Reflection of the day</Text>
        <View style={[styles.dot, { backgroundColor: j.accent }]} />
      </View>
      <View style={[styles.arabicBox, { backgroundColor: withAlpha(j.accent, 0.05), borderColor: withAlpha(j.accent, 0.14) }]}>
        <QuranText accessibilityLanguage="ar" style={[styles.arabic, { color: j.ink }]}>{arabic}</QuranText>
      </View>
      {translation.length > 0 && (
        <View style={[styles.quoteBlock, { borderLeftColor: withAlpha(j.accent, 0.5) }]}>
          <Text style={[styles.translation, { color: j.ink }]}>{`“${translation}”`}</Text>
        </View>
      )}
      <Text style={[styles.credit, { color: j.muted }]}>{credit}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { marginHorizontal: 20, padding: 18, gap: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  arabicBox: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 52, textAlign: 'center', writingDirection: 'rtl' },
  quoteBlock: { borderLeftWidth: 2.5, paddingLeft: 12 },
  translation: { fontFamily: 'CrimsonPro-Regular', fontSize: 18, lineHeight: 25 },
  credit: { fontFamily: 'Inter-Medium', fontSize: 12.5, lineHeight: 18 },
});
