import { router } from '../../../navigation/router';
import { View } from 'react-native';
import { Button, Divider, HStack, LazyVStack, Picker, ProgressView, Text, TextField, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  autocorrectionDisabled,
  background,
  buttonStyle,
  cornerRadius,
  foregroundStyle,
  frame,
  onAppear,
  padding,
  pickerStyle,
  submitLabel,
  tag,
  textFieldStyle,
} from '@expo/ui/swift-ui/modifiers';
import type { VocabWord, WordsFilter } from '../../../api/vocab';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { AccessibleText } from '../../../ui/AccessibleText';
import { SwiftButton, SwiftError, SwiftIconButton, SwiftPage, SwiftRNHostView, swiftFont } from '../../../ui/swift';
import { SwiftChips } from '../../../ui/swift/SwiftChips';
import { useAllWords } from '../useAllWords';
import { EmptyState } from '../../../ui/EmptyState';
import { Tip } from '../../../ui/Tip';
import { usePlayer } from '../../../audio/player';
import { markTipSeen } from '../../../state/tips';
import { withSessionLength } from '../../settings/studyPrefs';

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

const stateLabel = (state: VocabWord['state']) =>
  state === 'new' ? copy.filterNew : state === 'learning' ? copy.filterLearning : copy.filterMastered;

/** Every vocabulary word, searchable and filterable by state, in SwiftUI (spec §6.5). */
export function AllWordsSwift() {
  const j = useJariya();
  const w = useAllWords();
  const playing = usePlayer((state) => state.playing);
  const clearFilter = () => {
    w.setQuery('');
    w.setFilter('all');
    w.setPos('all');
  };
  return (
    <SwiftPage
      testID="all-words-swift"
      leading={<SwiftIconButton hitArea systemImage="chevron.backward" label={copy.readerBack} onPress={w.back} />}
      middle={<Text modifiers={[swiftFont('display', 18), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>{copy.allWordsTitle}</Text>}
    >
      <SwiftRNHostView><View style={{ width: '100%', paddingHorizontal: 8 }}><Tip id="practice" hidden={playing} /></View></SwiftRNHostView>
      <HStack spacing={12}>
        <SwiftButton label={copy.customPractice} variant="tinted" fill={false} onPress={() => router.push('/practice/surah')} />
        <SwiftButton label={copy.quickPractice} variant="filled" fill={false} onPress={() => router.push(withSessionLength('/practice/length?mode=meaning') as never)} />
      </HStack>
      <TextField
        placeholder={copy.searchWords}
        onTextChange={w.setQuery}
        modifiers={[textFieldStyle('roundedBorder'), autocorrectionDisabled(), submitLabel('search'), accessibilityLabel(copy.searchWords)]}
      />
      <Picker label={copy.filterWordsLabel} selection={w.filter} onSelectionChange={(v) => w.setFilter(v as WordsFilter['state'])} modifiers={[pickerStyle('segmented')]}>
        {FILTERS.map((f) => (
          <Text key={f.value} modifiers={[tag(f.value), swiftFont('uiMedium', 14)]}>
            {f.label}
          </Text>
        ))}
      </Picker>
      <SwiftChips label={copy.wordsPosLabel} options={POSITIONS} value={w.pos} onChange={w.setPos} />
      <SwiftChips label={copy.wordsSortLabel} options={SORTS} value={w.sort} onChange={w.setSort} />
      <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.wordsCount(w.total)}</Text>
      {w.topShare !== undefined ? (
        <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{copy.topWordsInsight(w.topShare)}</Text>
      ) : null}
      {w.error ? (
        <SwiftError error={w.error} message={copy.errorPractice} onRetry={w.retry} />
      ) : !w.isLoading && w.words.length === 0 && w.total === 0 ? (
        <SwiftRNHostView>
          <View style={{ width: '100%' }}>
            <EmptyState title={copy.emptyWordsTitle} message={copy.emptyWordsMessage} actionLabel={copy.clearFilter} onAction={clearFilter} />
          </View>
        </SwiftRNHostView>
      ) : (
        <LazyVStack alignment="leading" spacing={0}>
          <LazyVStack.ForEach data={w.words} keyExtractor={(x) => x.lemma}>
            {({ item }) => (
              <VStack alignment="leading" spacing={0}>
                <Button
                  onPress={() => {
                    markTipSeen('practice');
                    router.push(`/practice/word?lemma=${encodeURIComponent(item.lemma)}`);
                  }}
                  modifiers={[
                    buttonStyle('plain'),
                    accessibilityLabel(`${item.lemma}, ${item.gloss}, ${stateLabel(item.state)}, ${copy.wordOccurrencesLabel(item.occurrences)}`),
                  ]}
                >
                  <HStack spacing={12} alignment="center" modifiers={[frame({ minHeight: 72 })]}>
                    <VStack alignment="leading" spacing={0}>
                      <SwiftRNHostView>
                        <AccessibleText accessibilityLanguage="ar" style={{ fontFamily: 'AmiriQuran', fontSize: 20, color: j.ink, writingDirection: 'rtl' }}>{item.lemma}</AccessibleText>
                      </SwiftRNHostView>
                      <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft)]}>{item.gloss}</Text>
                      <Text modifiers={[swiftFont('uiMedium', 12), foregroundStyle(j.muted)]}>{copy.wordOccurrences(item.occurrences)}</Text>
                    </VStack>
                    <Text modifiers={[swiftFont('uiMedium', 12), foregroundStyle(j.soft), padding({ horizontal: 8, vertical: 3 }), background(j.track), cornerRadius(10)]}>
                      {stateLabel(item.state)}
                    </Text>
                  </HStack>
                </Button>
                <Divider />
              </VStack>
            )}
          </LazyVStack.ForEach>
          {/* Appears when the list runs out; keyed by the page so a fresh one appears after each load. */}
          {w.hasMore ? <ProgressView key={w.words.length} testID="all-words-more" modifiers={[onAppear(w.loadMore), frame({ maxWidth: Infinity }), padding({ vertical: 16 })]} /> : null}
        </LazyVStack>
      )}
    </SwiftPage>
  );
}
