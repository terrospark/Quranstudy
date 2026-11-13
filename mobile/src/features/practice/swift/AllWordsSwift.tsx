import { router } from 'expo-router';
import { Divider, HStack, LazyVStack, Picker, ProgressView, Text, TextField, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityLabel,
  autocorrectionDisabled,
  background,
  cornerRadius,
  font,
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
import { SwiftButton, SwiftError, SwiftIconButton, SwiftPage, swiftFont } from '../../../ui/swift';
import { useAllWords } from '../useAllWords';

const FILTERS: readonly { value: WordsFilter['state']; label: string }[] = [
  { value: 'all', label: copy.filterAll },
  { value: 'new', label: copy.filterNew },
  { value: 'learning', label: copy.filterLearning },
  { value: 'mastered', label: copy.filterMastered },
];

const stateLabel = (state: VocabWord['state']) =>
  state === 'new' ? copy.filterNew : state === 'learning' ? copy.filterLearning : copy.filterMastered;

/** Every vocabulary word, searchable and filterable by state, in SwiftUI (spec §6.5). */
export function AllWordsSwift() {
  const j = useJariya();
  const w = useAllWords();
  return (
    <SwiftPage
      testID="all-words-swift"
      leading={<SwiftIconButton hitArea systemImage="chevron.left" label={copy.readerBack} onPress={w.back} />}
      middle={<Text modifiers={[swiftFont('display', 18), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>{copy.allWordsTitle}</Text>}
    >
      <HStack spacing={12}>
        <SwiftButton label={copy.customPractice} variant="outlined" fill={false} onPress={() => router.push('/practice/surah')} />
        <SwiftButton label={copy.quickPractice} variant="filled" fill={false} onPress={() => router.push('/practice/length?mode=meaning')} />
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
      <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.wordsCount(w.total)}</Text>
      {w.error ? (
        <SwiftError error={w.error} onRetry={w.retry} />
      ) : (
        <LazyVStack alignment="leading" spacing={0}>
          <LazyVStack.ForEach data={w.words} keyExtractor={(x) => x.lemma}>
            {({ item }) => (
              <VStack alignment="leading" spacing={0}>
                <HStack
                  spacing={12}
                  alignment="center"
                  modifiers={[
                    frame({ minHeight: 56 }),
                    accessibilityElement('ignore'),
                    accessibilityLabel(`${item.lemma}, ${item.gloss}, ${stateLabel(item.state)}`),
                  ]}
                >
                  <Text modifiers={[font({ family: 'AmiriQuran', size: 20 }), foregroundStyle(j.ink)]}>{item.lemma}</Text>
                  <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft), frame({ maxWidth: Infinity, alignment: 'leading' })]}>{item.gloss}</Text>
                  <Text modifiers={[swiftFont('uiMedium', 12), foregroundStyle(j.soft), padding({ horizontal: 8, vertical: 3 }), background(j.sand), cornerRadius(10)]}>
                    {stateLabel(item.state)}
                  </Text>
                </HStack>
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
