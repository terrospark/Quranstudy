import type { ReactNode } from 'react';
import { Divider, HStack, Image, RNHostView, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityAddTraits, foregroundStyle, frame, padding } from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';
import { useActiveLearnerId } from '../../../api/queries';
import { useVocabSummary, type VocabSummary } from '../../../api/vocab';
import { copy } from '../../../copy';
import { PracticeHeaderSwift } from '../../../screens/practice/PracticeHeaderSwift';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftCard, SwiftIconButton, SwiftPage, swiftFont, tappable } from '../../../ui/swift';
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
          <QuickPracticeSwift allKnown={!!summary && summary.total > 0 && summary.mastered === summary.total} />
          <PracticeCardSwift summary={summary} dueCount={summary?.due ?? 0} />
        </>
      ) : (
        <SwiftCard>
          <Text modifiers={[swiftFont('uiMedium', 15), foregroundStyle(j.soft)]}>{copy.learnAddProfile}</Text>
        </SwiftCard>
      )}
    </SwiftPage>
  );
}

/** The Quick practice card (Words board): a heading, one line, and the one main action. */
function QuickPracticeSwift({ allKnown }: { allKnown: boolean }) {
  const j = useJariya();
  return (
    <SwiftCard testID="words-quick">
      <VStack alignment="leading" spacing={12} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <Text modifiers={[swiftFont('display', 17), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>
          {copy.quickPractice}
        </Text>
        <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft)]}>{allKnown ? copy.wordsAllKnown : copy.quickPracticeBody}</Text>
        <SwiftButton label={copy.quickPractice} variant="filled" onPress={() => openWords(WORDS_ROUTES.quick)} />
      </VStack>
    </SwiftCard>
  );
}

/** One row of the Practice card: title, optional line, chevron; the whole row is the button. */
function PracticeRowSwift({ title, subtitle, onPress, children }: { title: string; subtitle?: string; onPress: () => void; children?: ReactNode }) {
  const j = useJariya();
  return (
    <HStack
      spacing={12}
      alignment="center"
      modifiers={[padding({ vertical: 12 }), frame({ maxWidth: Infinity, minHeight: 56, alignment: 'leading' }), ...tappable(subtitle ? `${title}, ${subtitle}` : title, onPress)]}
    >
      <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{title}</Text>
        {subtitle ? <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{subtitle}</Text> : null}
        {children}
      </VStack>
      <Image systemName="chevron.forward" size={14} color={j.soft} />
    </HStack>
  );
}

/** The Practice card (Words board): every way to practise, one row each, in one card. */
function PracticeCardSwift({ summary, dueCount }: { summary: VocabSummary | undefined; dueCount: number }) {
  const j = useJariya();
  const mastered = summary?.coverage.mastered ?? 0;
  const learning = summary?.coverage.learning ?? 0;
  const sum = mastered + learning;
  const scale = Math.max(1, sum);
  const masteredWidth = mastered / scale;
  const learningWidth = learning / scale;
  const newWidth = Math.max(0, 1 - masteredWidth - learningWidth);
  const wordsLine = summary ? copy.wordsCoverageLine(summary.mastered + summary.learning, summary.total, sum) : undefined;
  return (
    <SwiftCard testID="words-practice">
      <VStack alignment="leading" spacing={0} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <Text modifiers={[swiftFont('display', 17), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader']), padding({ bottom: 4 })]}>
          {copy.practiceSectionLabel}
        </Text>
        <PracticeRowSwift title={copy.wordPathTitle} subtitle={copy.wordPathSubtitle} onPress={() => openWords(WORDS_ROUTES.wordPath)} />
        <Divider />
        <PracticeRowSwift title={copy.wordsBySurah} subtitle={copy.wordsBySurahIntro} onPress={() => openWords(WORDS_ROUTES.bySurah)} />
        <Divider />
        <PracticeRowSwift title={copy.audioQuestions} onPress={() => openWords(WORDS_ROUTES.audio)} />
        <Divider />
        <PracticeRowSwift
          title={copy.reviewAndStrengthen}
          subtitle={dueCount > 0 ? copy.dueCount(dueCount) : undefined}
          onPress={() => openWords(WORDS_ROUTES.review)}
        />
        <Divider />
        <PracticeRowSwift title={copy.allWordsTitle} subtitle={wordsLine} onPress={() => openWords(WORDS_ROUTES.words)}>
          {summary ? (
            <RNHostView matchContents>
              <View
                accessible
                accessibilityRole="progressbar"
                accessibilityValue={{ min: 0, max: summary.total, now: summary.mastered + summary.learning }}
                accessibilityLabel={copy.wordsCoverageBarLabel(masteredWidth, learningWidth, newWidth)}
                style={{ width: 240, height: 4, marginTop: 6, flexDirection: 'row', overflow: 'hidden', borderRadius: 2 }}
              >
                <View style={{ width: `${masteredWidth * 100}%`, backgroundColor: j.accent }} />
                <View style={{ width: `${learningWidth * 100}%`, backgroundColor: j.soft }} />
                <View style={{ width: `${newWidth * 100}%`, backgroundColor: j.outline }} />
              </View>
            </RNHostView>
          ) : null}
        </PracticeRowSwift>
      </VStack>
    </SwiftCard>
  );
}
