import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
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
    <Glass kind="card" radius={24} testID="reflection-card" style={styles.card}>
      <Text style={[styles.label, { color: j.soft }]}>Reflection of the day</Text>
      <Text accessibilityLanguage="ar" style={[styles.arabic, { color: j.ink }]}>{arabic}</Text>
      {translation.length > 0 && (
        <Text style={[styles.translation, { color: j.ink }]}>{`“${translation}”`}</Text>
      )}
      <Text style={[styles.credit, { color: j.muted }]}>{credit}</Text>
    </Glass>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { marginHorizontal: 20, padding: 18, gap: 14 },
  label: { fontFamily: 'Inter-SemiBold', fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 52, textAlign: 'center', writingDirection: 'rtl' },
  translation: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
  credit: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
});
