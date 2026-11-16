import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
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
      <Text style={[styles.label, { color: j.ink }]}>Reflection of the day</Text>
      <Text accessibilityLanguage="ar" style={[styles.arabic, { color: j.ink }]}>{arabic}</Text>
      {translation.length > 0 && (
        <Text style={[styles.translation, { color: j.ink }]}>{`“${translation}”`}</Text>
      )}
      <Text style={[styles.credit, { color: j.muted }]}>{credit}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { marginHorizontal: 20, padding: 18, gap: 14 },
  label: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 52, textAlign: 'center', writingDirection: 'rtl' },
  translation: { fontFamily: 'CrimsonPro-Regular', fontSize: 18, lineHeight: 25 },
  credit: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
});
