import { QuranText } from '../../ui/QuranText';
import { router } from '../../navigation/router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { localDate, useChapters } from '../../api/queries';
import { isRootsUnavailable, useRoot, useRootOfTheDay, type RootForm } from '../../api/roots';
import { ApiError } from '../../api/errors';
import { copy } from '../../copy';
import { useReaderPosition } from '../../state/readerPosition';
import { contrast, withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { Icon } from '../../ui/icons';
import { quranLtr } from '../../ui/quranDirection';
import { Shimmer } from '../../ui/Shimmer';
import { heroColours } from '../today/heroColours';
import { RootAyahCard } from './RootAyahCard';
import { firstPlace, rootAyat, type RootAyah } from './rootAyat';
import { RootSurahMap } from './RootSurahMap';
import { rootSummary } from './rootSummary';
import { rootText } from './rootText';
import { RootWordTile } from './RootWordTile';
import { chapterOfPath } from './useRootOfTheDayCard';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/read'));

/** Widest the reading column gets, so the page keeps its shape on an iPad. */
const COLUMN = 720;
/** Height the list assumes for a row it has not measured yet, when asked to jump far ahead. */
const ROW_GUESS = 190;

type Row =
  | { kind: 'wordsHead'; key: string }
  | { kind: 'words'; key: string; first: number }
  | { kind: 'ayatHead'; key: string }
  | { kind: 'ayah'; key: string; ayah: RootAyah }
  | { kind: 'empty'; key: string };

/** One root: its letters, where it lives across the 114 surahs, its words, and every ayah it appears in. */
export function RootScreen({ letters }: { letters: string }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { data, error, isPending, refetch } = useRoot(letters);
  const list = useRef<FlatList<Row>>(null);

  const summary = useMemo(() => (data ? rootSummary(data) : null), [data]);
  const chapters = useChapters()?.data;
  const surahName = useCallback(
    (chapter: number) => chapters?.find((c) => c.id === chapter)?.nameSimple ?? copy.surahNumber(chapter),
    [chapters],
  );

  // The page says "Root of the day" only when this root is today's.
  const today = useRootOfTheDay(chapterOfPath(useReaderPosition((s) => s.lastReaderPath)), localDate());
  const isRootOfTheDay = !!today?.data && today.data.letters !== '' && today.data.letters === data?.letters;

  /** The word tile that is filled. */
  const [pick, setPick] = useState(0);
  /** A surah chosen on the map; null while the map follows the chosen word. */
  const [mapPick, setMapPick] = useState<number | null>(null);

  const forms: RootForm[] = useMemo(() => data?.forms ?? [], [data]);
  const places = useMemo(() => forms.map(firstPlace), [forms]);
  const rows = useMemo<Row[]>(() => {
    if (!data) return [];
    if (forms.length === 0) return [{ kind: 'empty', key: 'empty' }];
    const out: Row[] = [{ kind: 'wordsHead', key: 'words-head' }];
    for (let first = 0; first < forms.length; first += 2) out.push({ kind: 'words', key: `words-${first}`, first });
    out.push({ kind: 'ayatHead', key: 'ayat-head' });
    for (const ayah of rootAyat(data)) out.push({ kind: 'ayah', key: ayah.verseKey, ayah });
    return out;
  }, [data, forms]);

  const surah = mapPick ?? places[pick]?.chapter ?? summary?.top[0]?.[0] ?? null;

  const selectWord = useCallback((index: number) => {
    setPick(index);
    setMapPick(null);
  }, []);

  /** A touch on the map chooses that surah and brings its first ayah up. */
  const goToSurah = useCallback(
    (chapter: number) => {
      setMapPick(chapter);
      const index = rows.findIndex((row) => row.kind === 'ayah' && row.ayah.chapter === chapter);
      if (index >= 0) list.current?.scrollToIndex({ index, animated: true, viewOffset: 12 });
    },
    [rows],
  );

  const hero = heroColours(j);
  const heroFill = hero.stops[0];
  const heroInk = hero.ink;
  const lightBar = contrast('#FFFFFF', heroFill) >= contrast('#000000', heroFill);

  const back = (ink: string, fill: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copy.readerBack}
      onPress={leave}
      style={[styles.back, { backgroundColor: fill }]}
    >
      <Icon name="back" color={ink} size={20} />
    </Pressable>
  );

  if (!data || !summary) {
    return (
      <View style={[styles.root, { backgroundColor: j.bg, paddingTop: insets.top + 8 }]}>
        <View style={styles.pad}>
          {back(j.ink, j.track)}
          {error && isRootsUnavailable(error) ? (
            <Text style={[styles.note, { color: j.soft }]}>{copy.rootsUnavailable}</Text>
          ) : error ? (
            <ErrorCard
              error={error}
              message={error instanceof ApiError && error.status === 404 ? error.message : copy.errorWord}
              onRetry={() => void refetch()}
            />
          ) : isPending ? (
            <View style={styles.skeleton}>
              <Shimmer width="100%" height={230} radius={32} />
              <Shimmer width="100%" height={150} radius={24} />
              <Shimmer width="100%" height={112} radius={20} />
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  const header = (
    <View style={styles.header}>
      <View style={[styles.hero, { backgroundColor: heroFill, paddingTop: insets.top + 20 }]}>
        <View style={styles.column}>
          <View style={styles.heroTop}>
            {back(heroInk, withAlpha(heroInk, 0.14))}
            {isRootOfTheDay ? <Text style={[styles.heroSmall, { color: heroInk }]}>{copy.rootOfTheDay}</Text> : null}
          </View>
          <View
            accessible
            accessibilityRole="text"
            accessibilityLanguage="ar"
            accessibilityLabel={data.letters.split('').join(' ')}
            style={styles.letters}
          >
            {data.letters.split('').map((letter, index) => (
              <View
                key={`${letter}-${index}`}
                style={[styles.letterTile, { backgroundColor: withAlpha(heroInk, 0.12), borderColor: withAlpha(heroInk, 0.28) }]}
              >
                <QuranText maxFontSizeMultiplier={1.3} style={[styles.letter, { color: heroInk }]}>
                  {letter}
                </QuranText>
              </View>
            ))}
          </View>
          <View style={styles.heroText}>
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.headline, { color: heroInk }]}
            >
              {copy.rootWordsInAyat(summary.words, summary.ayat)}
            </Text>
            <Text style={[styles.heroSmall, styles.centre, { color: heroInk }]}>{copy.rootEveryPlace}</Text>
            {data.meaning.length > 0 ? (
              <Text
                accessibilityLabel={`${copy.rootMeanings}: ${data.meaning.join(', ')}`}
                style={[styles.heroSmall, styles.centre, { color: heroInk }]}
              >
                {data.meaning.join(' · ')}
              </Text>
            ) : null}
          </View>
        </View>
      </View>

      {surah !== null ? (
        <View style={[styles.column, styles.inset]}>
          <View style={[styles.card, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
            <View style={styles.cardHead}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, { color: j.ink }]}>
                {copy.rootAcrossSurahs}
              </Text>
              <Text testID="root-map-line" style={[styles.sub, { color: j.muted }]}>
                {rootText.mapLine(surah, surahName(surah), summary.perSurah[surah - 1] ?? 0)}
              </Text>
            </View>
            <RootSurahMap
              perSurah={summary.perSurah}
              selected={surah}
              label={copy.rootAcrossSpoken(summary.surahs)}
              value={rootText.mapLine(surah, surahName(surah), summary.perSurah[surah - 1] ?? 0)}
              hint={rootText.mapHint}
              onTouch={goToSurah}
              onStep={setMapPick}
            />
          </View>
        </View>
      ) : null}
    </View>
  );

  const tile = (index: number) => {
    const form = forms[index];
    if (!form) return <View key={`gap-${index}`} style={styles.tileGap} />;
    const place = places[index];
    const where = place ? `${surahName(place.chapter)} ${place.verseKey}` : '';
    return (
      <RootWordTile
        key={`${form.lemma ?? form.formLabel}-${index}`}
        index={index}
        arabic={form.lemma}
        meaning={form.gloss ?? form.formLabel}
        place={form.count > 1 ? [where, copy.countTimes(form.count)].filter(Boolean).join(' · ') : where}
        selected={index === pick}
        onSelect={selectWord}
      />
    );
  };

  const renderRow = ({ item }: { item: Row }) => {
    switch (item.kind) {
      case 'wordsHead':
        return (
          <View style={[styles.column, styles.inset, styles.head]}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: j.ink }]}>
              {copy.rootTheWords(forms.length)}
            </Text>
            <Text style={[styles.hint, { color: j.muted }]}>{rootText.touchAWord}</Text>
          </View>
        );
      case 'words':
        return (
          <View style={[styles.column, styles.inset, styles.tiles]}>
            {tile(item.first)}
            {tile(item.first + 1)}
          </View>
        );
      case 'ayatHead':
        return (
          <View style={[styles.column, styles.inset, styles.ayatHead]}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: j.ink }]}>
              {copy.rootInItsAyat}
            </Text>
          </View>
        );
      case 'ayah':
        return (
          <View style={[styles.column, styles.inset]}>
            <RootAyahCard
              verseKey={item.ayah.verseKey}
              place={`${surahName(item.ayah.chapter)} ${item.ayah.verseKey}`}
              locations={item.ayah.locations}
            />
          </View>
        );
      case 'empty':
        return (
          <View style={[styles.column, styles.inset]}>
            <View style={[styles.card, styles.empty, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
              <Text accessibilityRole="header" style={[styles.sectionTitle, styles.centre, { color: j.ink }]}>
                {copy.rootNoForms}
              </Text>
              <Text style={[styles.hint, styles.centre, { color: j.muted }]}>{copy.rootNoFormsBody}</Text>
            </View>
          </View>
        );
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: j.bg }]}>
      <StatusBar style={lightBar ? 'light' : 'dark'} />
      <FlatList
        ref={list}
        testID="root-list"
        data={rows}
        keyExtractor={(row) => row.key}
        renderItem={renderRow}
        extraData={[pick, surahName]}
        ListHeaderComponent={header}
        ListFooterComponent={
          <View style={[styles.column, styles.inset]}>
            <Text style={[styles.credit, { color: j.muted }]}>{copy.rootsCredit}</Text>
          </View>
        }
        ItemSeparatorComponent={Gap}
        initialNumToRender={6}
        windowSize={7}
        onScrollToIndexFailed={({ index, averageItemLength }) => {
          // The row is not measured yet: go near it, then land on it once it is drawn.
          list.current?.scrollToOffset({ offset: (averageItemLength || ROW_GUESS) * index, animated: false });
          setTimeout(() => list.current?.scrollToIndex({ index, animated: true, viewOffset: 12 }), 80);
        }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      />
    </View>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  pad: { padding: 20, gap: 16 },
  skeleton: { gap: 14 },
  note: { fontFamily: 'Inter-Regular', fontSize: 16 },
  header: { gap: 18, paddingBottom: 18 },
  column: { width: '100%', maxWidth: COLUMN, alignSelf: 'center' },
  inset: { paddingHorizontal: 16 },
  hero: {
    paddingHorizontal: 20,
    paddingBottom: 26,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  heroSmall: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  // Pinned left-to-right so `row-reverse` keeps the first letter on the right in an Arabic interface too.
  letters: { ...quranLtr, flexDirection: 'row-reverse', justifyContent: 'center', gap: 12, marginBottom: 18 },
  letterTile: {
    flex: 1,
    maxWidth: 84,
    height: 96,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: { fontFamily: 'AmiriQuran', fontSize: 40, lineHeight: 80, textAlign: 'center', writingDirection: 'rtl' },
  heroText: { gap: 4 },
  headline: { fontFamily: 'Fraunces-SemiBold', fontSize: 26, lineHeight: 32, textAlign: 'center' },
  centre: { textAlign: 'center' },
  card: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 12 },
  cardHead: { gap: 2 },
  sectionTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 17 },
  sub: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  hint: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  head: { gap: 10 },
  ayatHead: { paddingTop: 8 },
  tiles: { flexDirection: 'row', gap: 10 },
  tileGap: { flex: 1 },
  empty: { alignItems: 'center', padding: 24, gap: 8 },
  credit: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 18, textAlign: 'center', paddingTop: 18 },
  gap: { height: 10 },
});
