import { FlashList } from '@shopify/flash-list';
import { router } from '../../navigation/router';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { VocabWord, WordsFilter } from '../../api/vocab';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Chips } from '../../ui/Chips';
import { Segmented } from '../../ui/Segmented';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { useAllWords } from './useAllWords';
import { MAX_FONT_SCALE } from '../../theme/type';
import { EmptyState } from '../../ui/EmptyState';
import { Tip } from '../../ui/Tip';
import { usePlayer } from '../../audio/player';
import { hintDid } from '../hints';
import { withSessionLength } from '../settings/studyPrefs';
import { BackButton } from '../../ui/BackButton';


const FILTERS: readonly { value: WordsFilter['state']; label: string }[] = [
  { value: 'all', get label() { return copy.filterAll; } },
  { value: 'new', get label() { return copy.filterNew; } },
  { value: 'learning', get label() { return copy.filterLearning; } },
  { value: 'mastered', get label() { return copy.filterMastered; } },
];
const POSITIONS: readonly { value: NonNullable<WordsFilter['pos']>; label: string }[] = [
  { value: 'all', get label() { return copy.filterAll; } },
  { value: 'N', get label() { return copy.wordsPosNouns; } },
  { value: 'V', get label() { return copy.wordsPosVerbs; } },
  { value: 'ADJ', get label() { return copy.wordsPosAdjectives; } },
  { value: 'PN', get label() { return copy.wordsPosNames; } },
];
const SORTS: readonly { value: NonNullable<WordsFilter['sort']>; label: string }[] = [
  { value: 'frequency', get label() { return copy.wordsSortFrequency; } },
  { value: 'alpha', get label() { return copy.wordsSortAlpha; } },
];

function stateLabel(state: VocabWord['state']): string {
  return state === 'new' ? copy.filterNew : state === 'learning' ? copy.filterLearning : copy.filterMastered;
}

function WordRow({ word, onPress }: { word: VocabWord; onPress: () => void }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${word.lemma}, ${word.gloss}, ${stateLabel(word.state)}, ${copy.wordOccurrencesLabel(word.occurrences)}`}
      onPress={onPress}
      style={[styles.row, { borderBottomColor: j.cardBorder }]}
    >
      <View style={styles.wordText}>
        <Text accessibilityLanguage="ar" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.lemma, { color: j.ink }]}>
          {word.lemma}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.gloss, { color: j.soft }]}>
          {word.gloss}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.occurrences, { color: j.muted }]}>
          {copy.wordOccurrences(word.occurrences)}
        </Text>
      </View>
      <View style={[styles.chip, { borderColor: j.outline }]}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chipText, { color: j.soft }]}>
          {stateLabel(word.state)}
        </Text>
      </View>
    </Pressable>
  );
}

/** Every vocabulary word, searchable and filterable by state (spec §6.5). */
export function AllWords() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const w = useAllWords();
  const playing = usePlayer((state) => state.playing);
  const clearFilter = () => {
    w.setQuery('');
    w.setFilter('all');
    w.setPos('all');
  };

  const header = (
    <View>
      <View style={styles.tip}><Tip id="practice.word" hidden={playing} /></View>
      <View style={styles.toolbar}>
        <View style={styles.buttonSlot}>
          <ActionButton label={copy.customPractice} variant="tinted" onPress={() => router.push('/practice/surah')} />
        </View>
        <View style={styles.buttonSlot}>
          <ActionButton label={copy.quickPractice} variant="filled" onPress={() => router.push(withSessionLength('/practice/length?mode=meaning') as never)} />
        </View>
      </View>
      <TextInput
        accessibilityLabel={copy.searchWords}
        placeholder={copy.searchWords}
        placeholderTextColor={j.muted}
        value={w.query}
        onChangeText={w.setQuery}
        style={[styles.search, { color: j.ink, borderColor: j.outline }]}
      />
      <View style={styles.filterWrap}>
        <Segmented label={copy.filterWordsLabel} hideLabel options={FILTERS} value={w.filter} onChange={w.setFilter} />
      </View>
      <View style={styles.posWrap}>
        <Chips<NonNullable<WordsFilter['pos']>> label={copy.wordsPosLabel} options={POSITIONS} value={w.pos} onChange={w.setPos} />
      </View>
      <View style={styles.sortWrap}>
        <Segmented label={copy.wordsSortLabel} hideLabel options={SORTS} value={w.sort} onChange={w.setSort} />
      </View>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.count, { color: j.soft }]}>
        {copy.wordsCount(w.total)}
      </Text>
      {w.topShare !== undefined && (
        <Text accessibilityRole="text" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.insight, { color: j.soft }]}>
          {copy.topWordsInsight(w.topShare)}
        </Text>
      )}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <View style={styles.back}>
          <BackButton onPress={w.back} />
        </View>
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
          {copy.allWordsTitle}
        </Text>
        <View style={styles.back} />
      </View>
      {/* One page, as on iPhone: everything above the words scrolls away with them. */}
      <FlashList
        testID="all-words-list"
        data={w.error ? [] : w.words}
        keyExtractor={(x) => x.lemma}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        ListEmptyComponent={
          w.error ? (
            <ErrorCard error={w.error} message={copy.errorPractice} onRetry={w.retry} />
          ) : !w.isLoading && w.total === 0 ? (
            <EmptyState title={copy.emptyWordsTitle} message={copy.emptyWordsMessage} actionLabel={copy.clearFilter} onAction={clearFilter} />
          ) : null
        }
        ListFooterComponent={w.hasMore && !w.error ? <ActivityIndicator testID="all-words-more" color={j.accent} style={styles.more} /> : null}
        renderItem={({ item }) => (
          <WordRow
            word={item}
            onPress={() => {
              hintDid('practice.word');
              router.push(`/practice/word?lemma=${encodeURIComponent(item.lemma)}`);
            }}
          />
        )}
        onEndReached={w.loadMore}
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  tip: { paddingHorizontal: 20, paddingTop: 4 },
  back: { minHeight: 44, minWidth: 64, justifyContent: 'center' },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  toolbar: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 4 },
  buttonSlot: { flex: 1 },
  search: { minHeight: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 16, marginHorizontal: 20, marginTop: 14, fontFamily: 'Inter-Regular', fontSize: 16 },
  filterWrap: { paddingHorizontal: 20, marginTop: 12 },
  posWrap: { paddingHorizontal: 20, marginTop: 10 },
  sortWrap: { paddingHorizontal: 20, marginTop: 10 },
  count: { fontFamily: 'Inter-Regular', fontSize: 14, paddingHorizontal: 20, marginTop: 10, marginBottom: 4 },
  insight: { fontFamily: 'Inter-Regular', fontSize: 13, paddingHorizontal: 20, marginBottom: 6 },
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  wordText: { flex: 1 },
  lemma: { fontFamily: 'AmiriQuran', fontSize: 20, writingDirection: 'rtl' },
  gloss: { fontFamily: 'Inter-Regular', fontSize: 15 },
  occurrences: { fontFamily: 'Inter-Medium', fontSize: 12, marginTop: 2 },
  more: { paddingVertical: 16 },
  chip: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  chipText: { fontFamily: 'Inter-Medium', fontSize: 12 },
});
