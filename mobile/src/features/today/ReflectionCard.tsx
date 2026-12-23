import { MushafAyah } from '../teacher/MushafAyah';
import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Card } from '../../ui/primitives/Card';
import { reflectionText } from './todayText';
import { useReflectionText } from './useReflectionText';

/** The day's few ayahs (one surah) with their translation and reference. */
export function ReflectionCard() {
  const j = useJariya();
  const reflection = useReflectionText();

  if (reflection.status === 'error') {
    return <ErrorCard error={reflection.error} message={copy.errorReflection} onRetry={reflection.retry} />;
  }
  // Today never shows a loading state: the card is left out until its ayahs are here.
  if (reflection.status === 'hidden' || reflection.status === 'empty') return null;
  const { passage, translation, credit } = reflection;

  return (
    <Card testID="reflection-card" style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={[styles.label, { color: j.ink }]}>{reflectionText.title}</Text>
        <Text style={[styles.tag, { color: j.accent }]}>{reflectionText.tag}</Text>
      </View>
      <MushafAyah verse={passage} size={26} asOne />
      {translation.length > 0 && (
        <Text style={[styles.translation, { color: j.ink }]}>{`“${translation}”`}</Text>
      )}
      <Text style={[styles.credit, { color: j.muted }]}>{credit}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, padding: 18, gap: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  tag: { fontFamily: 'Inter-SemiBold', fontSize: 11 },
  translation: { fontFamily: 'CrimsonPro-Regular', fontSize: 18, lineHeight: 25 },
  credit: { fontFamily: 'Inter-Medium', fontSize: 12.5, lineHeight: 18 },
});
