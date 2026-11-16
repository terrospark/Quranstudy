import { Pressable, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJuzs } from '../../api/queries';
import type { Juz } from '../../api/types';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { ShimmerList } from '../../ui/Shimmer';
import { NumberRing, listStyles as styles, openReader, type OpenReader } from './SurahList';
import { copy } from '../../copy';

/** The chapter and ayah a juz starts at, from the first entry of its verse mapping. */
export function juzStart(juz: Juz): { chapter: number; verse: number } | null {
  const first = Object.entries(juz.verseMapping)
    .map(([c, range]) => ({ chapter: Number(c), verse: Number(range.split('-')[0]) }))
    .sort((a, b) => a.chapter - b.chapter)[0];
  return first && Number.isFinite(first.verse) ? first : null;
}

function JuzRow({ juz, onOpen }: { juz: Juz; onOpen: OpenReader }) {
  const j = useJariya();
  const s = juzStart(juz);
  return (
    <Pressable
      accessibilityRole="button"
      disabled={!s}
      onPress={() => s && onOpen(`/reader/${s.chapter}?verse=${s.verse}`)}
      style={[styles.row, { borderBottomColor: j.glassEdge }]}
    >
      <NumberRing n={juz.number} />
      <View style={styles.names}>
        <Text style={[styles.title, { color: j.ink }]}>{`Juz ${juz.number}`}</Text>
        {s && (
          <Text style={[styles.subtitle, { color: j.muted }]}>{`Starts at ${s.chapter}:${s.verse}`}</Text>
        )}
      </View>
    </Pressable>
  );
}

export function JuzList({ onOpen = openReader }: { onOpen?: OpenReader } = {}) {
  const { data, isLoading, error, refetch } = useJuzs();
  if (error) return <ErrorCard error={error} message={copy.errorJuz} onRetry={() => void refetch()} />;
  if (isLoading || !data) {
    return (
      <View style={styles.loading}>
        <ShimmerList rows={10} />
      </View>
    );
  }
  return (
    <View>
      {data.map((juz) => (
        <JuzRow key={juz.number} juz={juz} onOpen={onOpen} />
      ))}
    </View>
  );
}
