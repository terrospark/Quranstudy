import { HStack, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityAddTraits, foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { useActiveLearnerId } from '../../../api/queries';
import { useVocabSummary } from '../../../api/vocab';
import { copy } from '../../../copy';
import { PracticeHeaderSwift } from '../../../screens/practice/PracticeHeaderSwift';
import { PracticeListSwift } from '../../../screens/practice/PracticeListSwift';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftCard, SwiftIconButton, SwiftPage, swiftFont } from '../../../ui/swift';
import { leaveWords, openWords, WORDS_ROUTES } from '../WordsHome';

/** Words home in SwiftUI: the twin of WordsHome, with the same rows and routes. */
export function WordsHomeSwift() {
  const j = useJariya();
  const learnerId = useActiveLearnerId();
  const vocab = useVocabSummary(learnerId);
  const summary = vocab.data;

  return (
    <SwiftPage
      testID="words-home-swift"
      leading={<SwiftIconButton hitArea systemImage="chevron.left" label={copy.readerBack} onPress={leaveWords} />}
    >
      <VStack alignment="leading" spacing={4}>
        <Text modifiers={[swiftFont('display', 30), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>
          {copy.wordsHomeTitle}
        </Text>
        <Text modifiers={[swiftFont('uiMedium', 15), foregroundStyle(j.soft)]}>{copy.wordsHomeSub}</Text>
      </VStack>
      {learnerId ? (
        <>
          <PracticeHeaderSwift summary={summary} error={vocab.error ?? null} onRetry={() => void vocab.refetch()} />
          <SwiftCard>
            <Text modifiers={[swiftFont('uiMedium', 15), foregroundStyle(j.soft)]}>{copy.quickPracticeBody}</Text>
            <HStack spacing={10}>
              <SwiftButton label={copy.quickPractice} variant="filled" fill={false} onPress={() => openWords(WORDS_ROUTES.quick)} />
              <SwiftButton label={copy.customPractice} variant="tinted" fill={false} onPress={() => openWords(WORDS_ROUTES.custom)} />
            </HStack>
          </SwiftCard>
          <PracticeListSwift
            summary={summary}
            dueCount={summary?.due ?? 0}
            onWords={() => openWords(WORDS_ROUTES.words)}
            onAudio={() => openWords(WORDS_ROUTES.audio)}
            onReview={() => openWords(WORDS_ROUTES.review)}
            onWordsBySurah={() => openWords(WORDS_ROUTES.bySurah)}
            onWordPath={() => openWords(WORDS_ROUTES.wordPath)}
          />
        </>
      ) : (
        <SwiftCard>
          <Text modifiers={[swiftFont('uiMedium', 15), foregroundStyle(j.soft)]}>{copy.learnAddProfile}</Text>
        </SwiftCard>
      )}
    </SwiftPage>
  );
}
