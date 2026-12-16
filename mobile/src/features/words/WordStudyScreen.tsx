import { QuranText } from '../../ui/QuranText';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { router } from '../../navigation/router';
import { useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isRootsUnavailable, useLemmaOccurrences, type LemmaOccurrence } from '../../api/roots';
import { useChapters } from '../../api/queries';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Shimmer } from '../../ui/Shimmer';
import { WordStudyRow } from './WordStudyRow';
import { EmptyState } from '../../ui/EmptyState';

type Item =
  | { kind: 'header'; key: string; chapter: number; count: number }
  | { kind: 'row'; key: string; occurrence: LemmaOccurrence };

const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/read'));

/** Every use of one word, grouped by surah and in reading order. */
export function WordStudyScreen({ lemma }: { lemma: string }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const q = useLemmaOccurrences(lemma);
  const chapters = useChapters();
  const names = useMemo(() => new Map((chapters.data ?? []).map((c) => [c.id, c.nameSimple])), [chapters.data]);

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    let last = 0;
    for (const page of q.data?.pages ?? []) {
      for (const o of page.occurrences) {
        if (o.chapter !== last) {
          last = o.chapter;
          out.push({ kind: 'header', key: `h-${o.chapter}`, chapter: o.chapter, count: o.chapterCount });
        }
        out.push({ kind: 'row', key: o.location, occurrence: o });
      }
    }
    return out;
  }, [q.data]);

  const total = q.data?.pages[0]?.total ?? 0;

  const renderItem = useCallback<ListRenderItem<Item>>(
    ({ item }) =>
      item.kind === 'header' ? (
        <Text
          accessibilityRole="header"
          style={[styles.surah, { color: j.ink, backgroundColor: j.bg }]}
        >
          {copy.wordStudySurahHeader(item.chapter, names.get(item.chapter) ?? `Surah ${item.chapter}`, item.count)}
        </Text>
      ) : (
        <WordStudyRow occurrence={item.occurrence} />
      ),
    [j.ink, j.bg, names],
  );

  const header = (
    <View style={styles.title}>
      <QuranText accessibilityRole="header" accessibilityLanguage="ar" style={[styles.lemma, { color: j.ink }]}>{lemma}</QuranText>
      {total > 0 && <Text style={[styles.counts, { color: j.muted }]}>{copy.wordOccurrencesLabel(total)}</Text>}
    </View>
  );

  let body;
  if (q.data && items.length === 0) {
    body = <EmptyState title={copy.emptyWordStudyTitle} message={copy.emptyWordStudyMessage} />;
  } else if (q.error && isRootsUnavailable(q.error)) {
    body = <Text style={[styles.note, { color: j.soft }]}>{copy.rootsUnavailable}</Text>;
  } else if (q.error && !q.data) {
    body = <ErrorCard error={q.error} message={copy.errorWord} onRetry={() => void q.refetch()} />;
  } else if (!q.data) {
    body = <Shimmer width="100%" height={160} radius={16} />;
  }

  return (
    <View style={[styles.root, { backgroundColor: j.bg, paddingTop: insets.top + 8 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={leave} style={styles.back}>
        <Text style={[styles.backText, { color: j.accent }]}>‹ Back</Text>
      </Pressable>
      {q.data && items.length > 0 ? (
        <FlashList
          testID="word-study-list"
          data={items}
          keyExtractor={(i) => i.key}
          renderItem={renderItem}
          getItemType={(i) => i.kind}
          ListHeaderComponent={header}
          onEndReached={() => {
            if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
          }}
          onEndReachedThreshold={0.8}
          ListFooterComponent={q.isFetchingNextPage ? <Shimmer width="100%" height={60} radius={12} /> : null}
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        />
      ) : (
        <View style={styles.pad}>
          {header}
          {body}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  back: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 20, alignSelf: 'flex-start' },
  backText: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  pad: { padding: 20, gap: 12 },
  title: { paddingHorizontal: 20, paddingBottom: 12, gap: 6 },
  lemma: { fontFamily: 'AmiriQuran', fontSize: 52, lineHeight: 96, textAlign: 'center', writingDirection: 'rtl' },
  counts: { fontFamily: 'Inter-Regular', fontSize: 15, textAlign: 'center' },
  note: { fontFamily: 'Inter-Regular', fontSize: 16, lineHeight: 24 },
  surah: { fontFamily: 'Fraunces-SemiBold', fontSize: 17, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 6 },
});
