import { StyleSheet, Text, View } from 'react-native';
import { useChapters, useReflection, useVerses } from '../../api/queries';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { ShimmerList } from '../../ui/Shimmer';
import { translationForDisplay } from '../reader/VerseTile';
import { useReaderSettings } from '../reader/readerSettings';

const split = (key: string): [number, number] => {
  const [c, v] = key.split(':').map(Number);
  return [Number.isInteger(c) && c > 0 ? c : 0, Number.isInteger(v) ? v : 0];
};

/** The day's few ayahs (one surah) with their translation and reference. */
export function ReflectionCard() {
  const j = useJariya();
  const reflection = useReflection();
  const translationId = useReaderSettings((s) => s.translationId);
  const [chapter, first] = split(reflection.data?.from ?? '');
  const [, last] = split(reflection.data?.to ?? '');
  const verses = useVerses(chapter, translationId);
  const chapters = useChapters().data ?? [];

  const error = reflection.error ?? verses.error;
  if (error) {
    return (
      <ErrorCard
        error={error}
        onRetry={() => void (reflection.error ? reflection.refetch() : verses.refetch())}
      />
    );
  }
  // A malformed range has nothing to show.
  if (reflection.data && chapter === 0) return null;
  if (!reflection.data || !verses.data) {
    return (
      <View style={styles.pad}>
        <ShimmerList rows={1} rowHeight={180} />
      </View>
    );
  }

  const picked = verses.data.filter((v) => v.verseNumber >= first && v.verseNumber <= last);
  if (picked.length === 0) return null;
  const arabic = picked.map((v) => v.textUthmani).join(' ');
  const translation = picked
    .map((v) => translationForDisplay(v.translations[0]?.text ?? '').trim())
    .filter((t) => t.length > 0)
    .join(' ');
  const translator = picked[0].translations[0]?.resourceName ?? '';
  const name = chapters.find((c) => c.id === chapter)?.nameSimple ?? `Surah ${chapter}`;
  const reference = first === last ? `${name} ${chapter}:${first}` : `${name} ${chapter}:${first}–${last}`;
  const credit = [reference, translator].filter((s) => s.length > 0).join(' · ');

  return (
    <Glass kind="card" radius={24} testID="reflection-card" style={styles.card}>
      <Text style={[styles.label, { color: j.soft }]}>Reflection of the day</Text>
      <Text style={[styles.arabic, { color: j.ink }]}>{arabic}</Text>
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
