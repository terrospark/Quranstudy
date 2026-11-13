import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { VocabWord, WordsFilter } from '../../api/vocab';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Segmented } from '../../ui/Segmented';
import { SandButton } from '../../ui/sand/SandButton';
import { useAllWords } from './useAllWords';


const FILTERS: readonly { value: WordsFilter['state']; label: string }[] = [
  { value: 'all', label: copy.filterAll },
  { value: 'new', label: copy.filterNew },
  { value: 'learning', label: copy.filterLearning },
  { value: 'mastered', label: copy.filterMastered },
];

function stateLabel(state: VocabWord['state']): string {
  return state === 'new' ? copy.filterNew : state === 'learning' ? copy.filterLearning : copy.filterMastered;
}

function WordRow({ word }: { word: VocabWord }) {
  const j = useJariya();
  return (
    <View
      accessible
      accessibilityLabel={`${word.lemma}, ${word.gloss}, ${stateLabel(word.state)}`}
      style={[styles.row, { borderBottomColor: j.cardBorder }]}
    >
      <Text maxFontSizeMultiplier={1.3} style={[styles.lemma, { color: j.ink }]}>
        {word.lemma}
      </Text>
      <Text maxFontSizeMultiplier={1.3} style={[styles.gloss, { color: j.soft }]}>
        {word.gloss}
      </Text>
      <View style={[styles.chip, { borderColor: j.outline }]}>
        <Text maxFontSizeMultiplier={1.3} style={[styles.chipText, { color: j.soft }]}>
          {stateLabel(word.state)}
        </Text>
      </View>
    </View>
  );
}

/** Every vocabulary word, searchable and filterable by state (spec §6.5). */
export function AllWords() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const w = useAllWords();

  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={w.back} style={styles.back}>
          <Text style={[styles.backText, { color: j.accent }]}>‹ {copy.readerBack}</Text>
        </Pressable>
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={[styles.title, { color: j.ink }]}>
          {copy.allWordsTitle}
        </Text>
        <View style={styles.back} />
      </View>
      <View style={styles.toolbar}>
        <View style={styles.buttonSlot}>
          <SandButton label={copy.customPractice} variant="outline" onPress={() => router.push('/practice/surah')} />
        </View>
        <View style={styles.buttonSlot}>
          <SandButton label={copy.quickPractice} variant="filled" tone="teal" onPress={() => router.push('/practice/length?mode=meaning')} />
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
      <Text maxFontSizeMultiplier={1.3} style={[styles.count, { color: j.soft }]}>
        {copy.wordsCount(w.total)}
      </Text>
      {w.error ? (
        <ErrorCard error={w.error} onRetry={w.retry} />
      ) : (
        <FlashList
          testID="all-words-list"
          data={w.words}
          keyExtractor={(x) => x.lemma}
          renderItem={({ item }) => <WordRow word={item} />}
          onEndReached={w.loadMore}
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  back: { minHeight: 44, minWidth: 64, justifyContent: 'center' },
  backText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  title: { fontFamily: 'Sora-SemiBold', fontSize: 18 },
  toolbar: { flexDirection: 'row', gap: 12, paddingHorizontal: 20, paddingTop: 4 },
  buttonSlot: { flex: 1 },
  search: { minHeight: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 16, marginHorizontal: 20, marginTop: 14, fontFamily: 'Inter-Regular', fontSize: 16 },
  filterWrap: { paddingHorizontal: 20, marginTop: 12 },
  count: { fontFamily: 'Inter-Regular', fontSize: 14, paddingHorizontal: 20, marginTop: 10, marginBottom: 4 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth },
  lemma: { fontFamily: 'AmiriQuran', fontSize: 20, writingDirection: 'rtl' },
  gloss: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 15 },
  chip: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 4 },
  chipText: { fontFamily: 'Inter-Medium', fontSize: 12 },
});
