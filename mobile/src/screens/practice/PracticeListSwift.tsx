import { HStack, Image, RNHostView, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';
import type { VocabSummary } from '../../api/vocab';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { SwiftCard, swiftFont } from '../../ui/swift';

interface RowProps {
  icon: 'book' | 'mic.fill' | 'sparkles' | 'magnifyingglass' | 'bolt' | 'dumbbell';
  title: string;
  subtitle?: string;
  onPress: () => void;
}

function PracticeRow({ icon, title, subtitle, onPress }: RowProps) {
  const j = useJariya();
  return (
    <SwiftCard onPress={onPress} label={subtitle ? `${title}, ${subtitle}` : title}>
      <HStack spacing={14} alignment="center">
        <Image systemName={icon} size={20} color={j.ink} />
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{title}</Text>
          {subtitle ? <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{subtitle}</Text> : null}
        </VStack>
      </HStack>
    </SwiftCard>
  );
}

interface Props {
  summary: VocabSummary | undefined;
  onWords: () => void;
  onAudio: () => void;
  onQuick: () => void;
  onMemorize: () => void;
  onWordsBySurah: () => void;
  onWordPath: () => void;
}

/** The Words card, the Word path card, then More practice (Quick meaning, Listen, Words by surah) and Memorize. */
export function PracticeListSwift({ summary, onWords, onAudio, onQuick, onWordsBySurah, onWordPath, onMemorize }: Props) {
  const j = useJariya();
  const mastered = summary?.coverage.mastered ?? 0;
  const learning = summary?.coverage.learning ?? 0;
  const sum = mastered + learning;
  const scale = Math.max(1, sum);
  const masteredWidth = mastered / scale;
  const learningWidth = learning / scale;
  const newWidth = Math.max(0, 1 - masteredWidth - learningWidth);
  const wordsLine = summary
    ? copy.wordsCoverageLine(summary.mastered + summary.learning, summary.total, sum)
    : undefined;
  return (
    <VStack alignment="leading" spacing={10}>
      <SwiftCard
        onPress={onWords}
        label={wordsLine ? `${copy.wordsCardTitle}, ${wordsLine}` : copy.wordsCardTitle}
      >
        <HStack spacing={14} alignment="center">
          <Image systemName="book" size={20} color={j.ink} />
          <VStack alignment="leading" spacing={4}>
            <Text modifiers={[swiftFont('display', 18), foregroundStyle(j.ink)]}>{copy.wordsCardTitle}</Text>
            {wordsLine ? <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{wordsLine}</Text> : null}
            {summary ? (
              <RNHostView matchContents>
                <View
                  accessible
                  accessibilityRole="progressbar"
                  accessibilityLabel={copy.wordsCoverageBarLabel(masteredWidth, learningWidth, newWidth)}
                  accessibilityValue={{ min: 0, max: summary.total, now: summary.mastered + summary.learning }}
                  style={{ width: 260, height: 4, flexDirection: 'row', overflow: 'hidden', borderRadius: 2 }}
                >
                  <View style={{ width: `${masteredWidth * 100}%`, backgroundColor: j.accent }} />
                  <View style={{ width: `${learningWidth * 100}%`, backgroundColor: j.soft }} />
                  <View style={{ width: `${newWidth * 100}%`, backgroundColor: j.outline }} />
                </View>
              </RNHostView>
            ) : null}
          </VStack>
        </HStack>
      </SwiftCard>
      <Text modifiers={[swiftFont('uiMedium', 12), foregroundStyle(j.soft)]}>{copy.morePracticeLabel.toUpperCase()}</Text>
      <HStack spacing={10}>
        <PracticeRow icon="book" title={copy.wordPathTitle} subtitle={copy.wordPathSubtitle} onPress={onWordPath} />
        <PracticeRow icon="magnifyingglass" title={copy.wordsBySurah} onPress={onWordsBySurah} />
      </HStack>
      <HStack spacing={10}>
        <PracticeRow icon="bolt" title={copy.quickMeaning} onPress={onQuick} />
        <PracticeRow icon="mic.fill" title={copy.listenQuestions} onPress={onAudio} />
      </HStack>
      <PracticeRow icon="sparkles" title={copy.memorizeSectionLabel} subtitle={copy.memorizeRowSubtitle} onPress={onMemorize} />
    </VStack>
  );
}
