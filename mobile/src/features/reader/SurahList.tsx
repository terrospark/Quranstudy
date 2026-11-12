import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useChapters } from '../../api/queries';
import type { Chapter } from '../../api/types';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { ShimmerList } from '../../ui/Shimmer';

/** A 34 pt ring holding a surah or juz number. */
export function NumberRing({ n }: { n: number }) {
  const j = useJariya();
  return (
    <View style={[styles.ring, { borderColor: j.muted }]}>
      <Text maxFontSizeMultiplier={1.3} style={[styles.ringText, { color: j.soft }]}>
        {n}
      </Text>
    </View>
  );
}

export function openReader(path: string) {
  void haptics.select();
  router.push(path);
}

export type OpenReader = (path: string) => void;

const SurahRow = memo(function SurahRow({ c, selected, onOpen }: { c: Chapter; selected: boolean; onOpen: OpenReader }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${c.id}. ${c.nameSimple}, ${c.translatedName}, ${c.versesCount} ayahs`}
      accessibilityState={{ selected }}
      onPress={() => onOpen(`/reader/${c.id}`)}
      style={[styles.row, { borderBottomColor: j.glassEdge }]}
    >
      <NumberRing n={c.id} />
      <View style={styles.names}>
        <Text numberOfLines={1} style={[styles.title, { color: j.ink }]}>
          {c.nameSimple}
        </Text>
        <Text numberOfLines={1} style={[styles.subtitle, { color: j.muted }]}>
          {`${c.translatedName} · ${c.versesCount} ayahs`}
        </Text>
      </View>
      <Text style={[styles.arabic, { color: j.ink }]}>{c.nameArabic}</Text>
    </Pressable>
  );
});

/** `onOpen` defaults to pushing the reader; `selected` marks one surah's row (the map sheet). */
export function SurahList({ onOpen = openReader, selected = null }: { onOpen?: OpenReader; selected?: number | null } = {}) {
  const { data, isLoading, error, refetch } = useChapters();
  if (error) return <ErrorCard error={error} onRetry={() => void refetch()} />;
  if (isLoading || !data) {
    return (
      <View style={styles.loading}>
        <ShimmerList rows={10} />
      </View>
    );
  }
  return (
    <View>
      {data.map((c) => (
        <SurahRow key={c.id} c={c} selected={c.id === selected} onOpen={onOpen} />
      ))}
    </View>
  );
}

export const listStyles = StyleSheet.create({
  ring: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringText: { fontFamily: 'Inter-Medium', fontSize: 13 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 64,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  names: { flex: 1, gap: 2 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  subtitle: { fontFamily: 'Inter-Regular', fontSize: 13 },
  arabic: { fontFamily: 'NotoKufiArabic-Regular', fontSize: 20, textAlign: 'right', writingDirection: 'rtl' },
  loading: { paddingHorizontal: 20, paddingTop: 8 },
});
const styles = listStyles;
