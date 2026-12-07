import { Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityAddTraits, accessibilityElement, accessibilityLabel, font, foregroundStyle, frame, kerning } from '@expo/ui/swift-ui/modifiers';
import { useActiveLearnerId } from '../../../api/queries';
import { useVocabSummary } from '../../../api/vocab';
import { copy } from '../../../copy';
import { PracticeHeaderSwift } from '../../../screens/practice/PracticeHeaderSwift';
import { PracticeListSwift } from '../../../screens/practice/PracticeListSwift';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftCard, SwiftIconButton, SwiftPage, swiftFont } from '../../../ui/swift';
import { HostedArabic } from '../../grammar/swift/shared';
import { spacedRoot } from '../heroWord';
import { useHeroWord, type HeroWord } from '../useHeroWord';
import { leaveWords, openWords, WORDS_ROUTES } from '../WordsHome';

/** Words home in SwiftUI: the twin of WordsHome, with the same rows and routes. */
export function WordsHomeSwift() {
  const j = useJariya();
  const learnerId = useActiveLearnerId();
  const vocab = useVocabSummary(learnerId);
  const summary = vocab.data;
  const hero = useHeroWord(learnerId);

  return (
    <SwiftPage
      testID="words-home-swift"
      leading={<SwiftIconButton hitArea systemImage="chevron.backward" label={copy.readerBack} onPress={leaveWords} />}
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
          <WordHeroSwift hero={hero} due={summary?.due ?? 0} allKnown={!!summary && summary.remaining === 0 && summary.learning === 0} />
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

/** The SwiftUI twin of WordHero: one word to work on now, its root, and one main action. */
function WordHeroSwift({ hero, due, allKnown }: { hero: HeroWord | null; due: number; allKnown: boolean }) {
  const j = useJariya();
  const review = due > 0;
  const why = review ? copy.wordsHeroDue(due) : copy.wordsHeroNew;
  return (
    <SwiftCard testID="words-hero">
      {hero ? (
        <VStack
          spacing={6}
          modifiers={[
            frame({ maxWidth: Infinity }),
            accessibilityElement('combine'),
            accessibilityLabel([hero.lemma, hero.root ? copy.wordsHeroRoot(hero.root) : null, hero.gloss, why].filter(Boolean).join(', ')),
          ]}
        >
          <HostedArabic text={hero.lemma} size={52} color={j.ink} passThrough />
          {hero.root ? (
            <Text testID="words-hero-root" modifiers={[font({ family: 'AmiriQuran-Regular', size: 20 }), kerning(6), foregroundStyle(j.goldText)]}>
              {spacedRoot(hero.root)}
            </Text>
          ) : null}
          <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>{hero.gloss}</Text>
          <Text modifiers={[swiftFont('uiMedium', 15), foregroundStyle(j.soft)]}>{why}</Text>
        </VStack>
      ) : (
        <Text modifiers={[swiftFont('uiMedium', 15), foregroundStyle(j.soft)]}>{allKnown ? copy.wordsAllKnown : copy.quickPracticeBody}</Text>
      )}
      {review ? (
        <SwiftButton label={copy.wordsReviewN(due)} variant="filled" onPress={() => openWords(WORDS_ROUTES.review)} />
      ) : (
        <SwiftButton label={copy.quickPractice} variant="filled" onPress={() => openWords(WORDS_ROUTES.quick)} />
      )}
    </SwiftCard>
  );
}
