import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { SearchBarCommands } from 'react-native-screens';
import { useChapters, useQuranSearch, useVerseByKey } from '../../../src/api/queries';
import type { QuranSearchHit } from '../../../src/api/types';
import { useReaderSettings } from '../../../src/features/reader/readerSettings';
import { useJariya } from '../../../src/theme/theme';
import { AccessibleText } from '../../../src/ui/AccessibleText';

function verseLocation(key: string): { chapter: number; verse: number } | null {
  const match = /^(\d{1,3}):(\d{1,3})$/.exec(key);
  if (!match) return null;
  const chapter = Number(match[1]);
  const verse = Number(match[2]);
  return chapter >= 1 && chapter <= 114 && verse >= 1 ? { chapter, verse } : null;
}

function resultArabic(hit: QuranSearchHit): string {
  if (hit.arabic?.trim()) return hit.arabic.trim();
  return /[\u0600-\u06ff]/u.test(hit.name) ? hit.name.trim() : '';
}

interface SearchResultRowProps {
  hit: QuranSearchHit;
  rank: number;
  translationId: number;
  chapterName: string;
}

function SearchResultRow({ hit, rank, translationId, chapterName }: SearchResultRowProps) {
  const j = useJariya();
  const location = verseLocation(hit.key);
  const verseQuery = useVerseByKey(location ? hit.key : '', translationId);
  if (!location) return null;

  const arabic = resultArabic(hit);
  const matchText = hit.name && hit.name !== arabic ? hit.name : '';
  const translation = verseQuery.data?.translations.find((item) => item.resourceId === translationId);
  const reference = `${chapterName}, ayah ${location.verse}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Rank ${rank}, ${reference}`}
      onPress={() => router.push(`/reader/${location.chapter}?verse=${location.verse}` as never)}
      style={[styles.result, { borderColor: j.outline, backgroundColor: j.surface }]}
    >
      <View style={styles.resultHeader}>
        <AccessibleText style={[styles.rank, { color: j.accent }]}>
          {`#${rank}`}
        </AccessibleText>
        <AccessibleText style={[styles.reference, { color: j.soft }]}>{reference}</AccessibleText>
      </View>
      {!!arabic && (
        <AccessibleText style={[styles.arabic, { color: j.ink }]}>{arabic}</AccessibleText>
      )}
      {!!translation && (
        <AccessibleText style={[styles.match, { color: j.ink }]}>{translation.text}</AccessibleText>
      )}
      {!translation && verseQuery.isLoading && (
        <AccessibleText style={[styles.match, { color: j.soft }]}>Loading translation…</AccessibleText>
      )}
      {!translation && !verseQuery.isLoading && (
        <AccessibleText style={[styles.match, { color: j.soft }]}>
          {verseQuery.isError ? 'Translation unavailable.' : 'Selected translation unavailable.'}
        </AccessibleText>
      )}
      {!!matchText && (
        <AccessibleText style={[styles.match, { color: j.ink }]}>{matchText}</AccessibleText>
      )}
    </Pressable>
  );
}

export default function Search() {
  const params = useLocalSearchParams<{ q?: string }>();
  const initialQuery = typeof params.q === 'string' ? params.q : '';
  const [searchState, setSearchState] = useState(() => ({
    routeQuery: initialQuery,
    query: initialQuery,
    page: 1,
  }));
  const state = searchState.routeQuery === initialQuery
    ? searchState
    : { routeQuery: initialQuery, query: initialQuery, page: 1 };
  const { query, page } = state;
  const searchBar = useRef<SearchBarCommands>(null);
  const translationId = useReaderSettings((s) => s.translationId);
  const j = useJariya();
  const chapterQuery = useChapters();
  const chapters = useMemo(() => chapterQuery.data ?? [], [chapterQuery.data]);
  const search = useQuranSearch(query, translationId, page);
  const hits = search.data?.result?.verses ?? [];
  const chapterNames = useMemo(() => new Map(chapters.map((chapter) => [chapter.id, chapter.nameSimple])), [chapters]);

  useEffect(() => {
    if (initialQuery) searchBar.current?.setText(initialQuery);
  }, [initialQuery]);

  const changeQuery = (next: string) => {
    setSearchState({ routeQuery: initialQuery, query: next, page: 1 });
  };

  return (
    <>
      <Stack.Title large>Search Quran</Stack.Title>
      <Stack.SearchBar
        ref={searchBar}
        placeholder="Search an approved translation"
        placement="automatic"
        onChangeText={(event) => changeQuery(event.nativeEvent.text ?? '')}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        {!query.trim() ? (
          <>
            <AccessibleText style={[styles.message, { color: j.soft }]}>
              Search for a word, phrase, or surah name.
            </AccessibleText>
            <AccessibleText style={[styles.message, { color: j.soft }]}>
              Search exact matches in the selected Quran Foundation translation. Results show the original Arabic ayah.
            </AccessibleText>
          </>
        ) : search.isLoading ? (
          <ActivityIndicator accessibilityLabel="Searching Quran" color={j.accent} style={styles.spinner} />
        ) : search.isError ? (
          <AccessibleText style={[styles.message, { color: j.soft }]}>
            Search is temporarily unavailable. Please try again.
          </AccessibleText>
        ) : hits.length === 0 ? (
          <AccessibleText style={[styles.message, { color: j.soft }]}>
            No exact matches for “{query.trim()}”.
          </AccessibleText>
        ) : (
          <>
            <AccessibleText style={[styles.resultCount, { color: j.soft }]}>
              {search.data?.pagination?.totalRecords != null
                ? `${search.data.pagination.totalRecords} ranked result${search.data.pagination.totalRecords === 1 ? '' : 's'}`
                : 'Ranked results'}
            </AccessibleText>
            {hits.map((hit, index) => {
              const location = verseLocation(hit.key);
              if (!location) return null;
              return (
                <SearchResultRow
                  key={`${hit.key}-${index}`}
                  hit={hit}
                  rank={((page - 1) * 30) + index + 1}
                  translationId={translationId}
                  chapterName={chapterNames.get(location.chapter) ?? `Surah ${location.chapter}`}
                />
              );
            })}
            {!!search.data?.pagination?.nextPage && (
              <Pressable
                accessibilityRole="button"
                onPress={() => setSearchState({ ...state, page: search.data?.pagination?.nextPage ?? page + 1 })}
                style={[styles.more, { backgroundColor: j.buttonFill }]}
              >
                <AccessibleText style={[styles.moreText, { color: j.buttonInk }]}>More ranked results</AccessibleText>
              </Pressable>
            )}
          </>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  spinner: { marginTop: 28 },
  message: { fontSize: 15, lineHeight: 23, paddingVertical: 20 },
  resultCount: { fontSize: 13, marginBottom: 2 },
  result: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, padding: 16, gap: 10 },
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, alignItems: 'center' },
  rank: { fontSize: 13, fontWeight: '700' },
  reference: { fontSize: 13 },
  arabic: { fontSize: 24, lineHeight: 42, textAlign: 'right' },
  match: { fontSize: 15, lineHeight: 22 },
  more: { minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  moreText: { fontSize: 15, fontWeight: '600' },
});
