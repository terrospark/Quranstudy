import { Stack, useLocalSearchParams } from 'expo-router';
import { router } from '../../../src/navigation/router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { SearchBarCommands } from 'react-native-screens';
import { useChapters, useQuranSearch, useVerseByKey } from '../../../src/api/queries';
import type { QuranSearchHit } from '../../../src/api/types';
import { useReaderSettings } from '../../../src/features/reader/readerSettings';
import { translationForDisplay } from '../../../src/features/reader/VerseTile';
import { copy } from '../../../src/copy';
import { highlightParts, markedWords, matches, queryWords } from '../../../src/features/search/highlight';
import { searchText, suggestedSearches } from '../../../src/features/search/searchText';
import { MushafAyah } from '../../../src/features/teacher/MushafAyah';
import { useSettledQuery } from '../../../src/features/search/useSettledQuery';
import { useLanguageCode } from '../../../src/i18n/store';
import { haptics } from '../../../src/haptics';
import { withAlpha } from '../../../src/theme/contrast';
import { useJariya } from '../../../src/theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../src/theme/type';
import { AccessibleText } from '../../../src/ui/AccessibleText';
import { ErrorCard } from '../../../src/ui/ErrorCard';
import { Icon } from '../../../src/ui/icons';
import { useTabContentInset } from '../../../src/ui/NowPlaying';
import { OrnamentDivider } from '../../../src/ui/OrnamentDivider';
import { Card } from '../../../src/ui/primitives/Card';
import { SearchField } from '../../../src/ui/SearchField';
import { useTabBarScroll } from '../../../src/ui/tabs/tabBarCollapse';
import { readText } from '../../../src/screens/read/readText';

function verseLocation(key: string): { chapter: number; verse: number } | null {
  const match = /^(\d{1,3}):(\d{1,3})$/.exec(key.trim());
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
  query: string;
}

/** Text with the searched words marked. Whole words only, so Arabic words are never split. */
function Marked({ text, terms, fill }: { text: string; terms: string[]; fill: string }) {
  return (
    <>
      {highlightParts(text, terms).map((part, index) =>
        part.hit ? (
          <Text key={index} style={{ backgroundColor: fill }}>
            {part.text}
          </Text>
        ) : (
          part.text
        ),
      )}
    </>
  );
}

function SearchResultRow({ hit, rank, translationId, chapterName, query }: SearchResultRowProps) {
  const j = useJariya();
  const location = verseLocation(hit.key);
  const verseQuery = useVerseByKey(location ? hit.key : '', translationId);
  if (!location) return null;

  const arabic = resultArabic(hit);
  const rawMatch = hit.name && hit.name !== arabic ? translationForDisplay(hit.name) : '';
  const translation = verseQuery.data?.translations.find((item) => item.resourceId === translationId);
  const cleanTranslation = translation ? translationForDisplay(translation.text) : '';
  // The service marks its matches in the snippet; what the Learner typed covers Arabic and unmarked results.
  const terms = [...new Set([...markedWords(hit.name), ...queryWords(query)])];
  const fill = j.goldFaint;
  const verse = verseQuery.data;
  // Imlaei spelling is what Learners type; it is only compared, never shown.
  const found = verse?.words
    .filter((w) => w.charType !== 'end' && [w.textUthmani, w.textImlaei].some((form) => !!form && matches(form, terms)))
    .map((w) => w.location);
  const drawn = !!verse?.words.length;
  const failed = !drawn && !verseQuery.isLoading;
  const retry = () => void verseQuery.refetch();
  const reference = `${chapterName} · ${location.chapter}:${location.verse}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={searchText('rankLabel', { rank, surah: chapterName, n: location.verse })}
      // The row is one element to a screen reader, so the Retry inside it is offered as an action.
      accessibilityActions={failed ? [{ name: 'retry', label: copy.grammarRetry }] : undefined}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'retry' && retry()}
      onPress={() => router.push(`/reader/${location.chapter}?verse=${location.verse}` as never)}
      style={({ pressed }) => [
        styles.result,
        {
          borderColor: j.goldBadge ? withAlpha(j.goldBadge, 0.4) : j.outline,
          backgroundColor: j.card,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={styles.resultHeader}>
        <View style={[styles.refPill, { backgroundColor: j.goldFaint }]}>
          <AccessibleText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.reference, { color: j.goldText }]}>
            {reference}
          </AccessibleText>
        </View>
        <AccessibleText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rank, { color: j.muted }]}>
          {`#${rank}`}
        </AccessibleText>
      </View>
      {verse && drawn ? (
        <MushafAyah verse={verse} size={26} marked={found} />
      ) : failed ? (
        <View style={styles.wait}>
          <AccessibleText style={[styles.match, { color: j.soft }]}>{copy.grammarAyahError}</AccessibleText>
          <Pressable accessibilityRole="button" onPress={retry} style={styles.retry}>
            <AccessibleText style={[styles.moreText, { color: j.accent }]}>{copy.grammarRetry}</AccessibleText>
          </Pressable>
        </View>
      ) : (
        <View style={styles.wait}>
          <ActivityIndicator color={j.accent} accessibilityLabel={copy.grammarAyahLoading} />
        </View>
      )}
      {!!cleanTranslation && (
        <AccessibleText style={[styles.match, { color: j.ink }]}>
          <Marked text={cleanTranslation} terms={terms} fill={fill} />
        </AccessibleText>
      )}
      {!cleanTranslation && !rawMatch && verseQuery.isLoading && (
        <AccessibleText style={[styles.match, { color: j.soft }]}>{searchText('loadingTranslation')}</AccessibleText>
      )}
      {!cleanTranslation && !!verse && !rawMatch && (
        <AccessibleText style={[styles.match, { color: j.soft }]}>{searchText('translationMissing')}</AccessibleText>
      )}
      {!!rawMatch && !cleanTranslation && (
        <AccessibleText style={[styles.match, { color: j.ink }]}>
          <Marked text={rawMatch} terms={terms} fill={fill} />
        </AccessibleText>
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
  useLanguageCode(); // the words below follow the interface language
  const j = useJariya();
  const tabInset = useTabContentInset();
  const barScroll = useTabBarScroll();
  const chapterQuery = useChapters();
  const chapters = useMemo(() => chapterQuery.data ?? [], [chapterQuery.data]);
  const directJump = useMemo(() => verseLocation(query), [query]);
  const directChapter = directJump ? chapters.find((c) => c.id === directJump.chapter) : undefined;
  const directName = directJump ? (directChapter?.nameSimple ?? copy.surahNumber(directJump.chapter)) : '';
  const settled = useSettledQuery(query);
  const search = useQuranSearch(settled.query, translationId, page);
  const hits = search.data?.result?.verses ?? [];
  const chapterNames = useMemo(() => new Map(chapters.map((chapter) => [chapter.id, chapter.nameSimple])), [chapters]);

  useEffect(() => {
    if (initialQuery) searchBar.current?.setText(initialQuery);
  }, [initialQuery]);

  const changeQuery = (next: string) => {
    setSearchState({ routeQuery: initialQuery, query: next, page: 1 });
  };

  const applyChip = (term: string) => {
    void haptics.select();
    searchBar.current?.setText(term);
    changeQuery(term);
    settled.settle(term);
  };

  const submit = (text: string) => {
    if (text !== query) changeQuery(text);
    settled.settle(text);
  };

  return (
    <>
      <Stack.Title large>{searchText('title')}</Stack.Title>
      {Platform.OS === 'android' ? (
        // Android's own search bar hides behind an icon in the header, so the box is on the page.
        <View style={styles.field}>
          <SearchField
            testID="search-field"
            value={query}
            onChange={changeQuery}
            onSubmit={submit}
            label={searchText('placeholder')}
            clearLabel={readText.readClearFind}
          />
        </View>
      ) : (
        <Stack.SearchBar
          ref={searchBar}
          placeholder={searchText('placeholder')}
          placement="automatic"
          onChangeText={(event) => changeQuery(event.nativeEvent.text ?? '')}
          onSearchButtonPress={(event) => submit(event.nativeEvent.text ?? query)}
        />
      )}
      <ScrollView
        {...barScroll}
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: j.bg }}
        testID="search-scroll"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[styles.content, { paddingBottom: 36 + tabInset }]}
      >
        {directJump && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={searchText('openAyah', { surah: directName, key: `${directJump.chapter}:${directJump.verse}` })}
            onPress={() => router.push(`/reader/${directJump.chapter}?verse=${directJump.verse}` as never)}
          >
            <Card style={[styles.jumpCard, { borderColor: j.goldBadge, borderWidth: 1 }]}>
              <View style={styles.jumpLeft}>
                <View style={[styles.jumpIcon, { backgroundColor: j.goldFaint }]}>
                  <Icon name="book" color={j.goldText} size={18} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AccessibleText style={[styles.jumpEyebrow, { color: j.goldText }]}>{searchText('jumpTag')}</AccessibleText>
                  <AccessibleText style={[styles.jumpTitle, { color: j.ink }]}>
                    {`${directName} · ${directJump.chapter}:${directJump.verse}`}
                  </AccessibleText>
                </View>
              </View>
              <Icon name="chevron" color={j.accent} size={18} />
            </Card>
          </Pressable>
        )}

        {!query.trim() ? (
          <Card style={[styles.emptyCard, { borderColor: j.goldBadge ? withAlpha(j.goldBadge, 0.35) : j.outline, borderWidth: 1 }]}>
            <OrnamentDivider />
            <AccessibleText accessibilityRole="header" style={[styles.emptyHeading, { color: j.ink }]}>
              {searchText('emptyTitle')}
            </AccessibleText>
            <AccessibleText style={[styles.message, { color: j.soft }]}>
              {copy.emptySearchPrompt}
            </AccessibleText>
            <View style={styles.chipsWrap}>
              {suggestedSearches(translationId).map(({ label, term }) => (
                <Pressable
                  key={term}
                  accessibilityRole="button"
                  accessibilityLabel={searchText('searchFor', { term: label })}
                  onPress={() => applyChip(term)}
                  style={[styles.chip, { backgroundColor: j.goldFaint, borderColor: j.outline }]}
                >
                  <AccessibleText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chipText, { color: j.ink }]}>
                    {label}
                  </AccessibleText>
                </Pressable>
              ))}
            </View>
          </Card>
        ) : settled.waiting || search.isLoading ? (
          <ActivityIndicator accessibilityLabel={searchText('searching')} color={j.accent} style={styles.spinner} />
        ) : search.isError ? (
          <ErrorCard error={search.error} message={searchText('failed')} onRetry={() => void search.refetch()} />
        ) : hits.length === 0 ? (
          <AccessibleText style={[styles.message, { color: j.soft }]}>
            {searchText('noMatches', { query: query.trim() })}
          </AccessibleText>
        ) : (
          <>
            <AccessibleText style={[styles.resultCount, { color: j.soft }]}>
              {search.data?.pagination?.totalRecords != null
                ? searchText('resultCount', { n: search.data.pagination.totalRecords })
                : searchText('results')}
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
                  query={query}
                  chapterName={chapterNames.get(location.chapter) ?? copy.surahNumber(location.chapter)}
                />
              );
            })}
            {!!search.data?.pagination?.nextPage && (
              <Pressable
                accessibilityRole="button"
                onPress={() => setSearchState({ ...state, page: search.data?.pagination?.nextPage ?? page + 1 })}
                style={[styles.more, { backgroundColor: j.buttonFill }]}
              >
                <AccessibleText style={[styles.moreText, { color: j.buttonInk }]}>{searchText('moreResults')}</AccessibleText>
              </Pressable>
            )}
          </>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 36, gap: 14 },
  field: { paddingHorizontal: 20, paddingTop: 8 },
  spinner: { marginTop: 28 },
  emptyCard: { padding: 20, gap: 12, alignItems: 'center' },
  emptyHeading: { fontFamily: font.display, fontSize: 22, textAlign: 'center' },
  message: { fontFamily: font.reading, fontSize: 16.5, lineHeight: 24, textAlign: 'center' },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 4 },
  chip: { minHeight: 44, justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { fontFamily: font.uiSemiBold, fontSize: 13 },
  jumpCard: { padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  jumpLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  jumpIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  jumpEyebrow: { fontFamily: font.uiSemiBold, fontSize: 11, letterSpacing: 0.6 },
  jumpTitle: { fontFamily: font.display, fontSize: 18 },
  resultCount: { fontFamily: font.uiMedium, fontSize: 13, marginBottom: 2 },
  result: { borderWidth: 1, borderRadius: 18, padding: 16, gap: 10 },
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, alignItems: 'center' },
  refPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  rank: { fontFamily: font.uiSemiBold, fontSize: 12 },
  reference: { fontFamily: font.uiSemiBold, fontSize: 12.5 },
  wait: { minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 4 },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
  match: { fontFamily: font.reading, fontSize: 17, lineHeight: 25 },
  more: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  moreText: { fontFamily: font.uiSemiBold, fontSize: 15 },
});
