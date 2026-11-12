import { HStack, Image, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { SwiftCard, swiftFont } from '../../ui/swift';

interface RowProps {
  icon: 'book' | 'mic.fill' | 'sparkles' | 'magnifyingglass';
  title: string;
  subtitle?: string;
  onPress: () => void;
}

function PracticeRow({ icon, title, subtitle, onPress }: RowProps) {
  const j = useJariya();
  return (
    <SwiftCard onPress={onPress} label={subtitle ? `${title}, ${subtitle}` : title}>
      <HStack spacing={14} alignment="center">
        <Image systemName={icon} size={20} color={j.tealGraphic} />
        <VStack alignment="leading" spacing={2}>
          <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{title}</Text>
          {subtitle ? <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{subtitle}</Text> : null}
        </VStack>
      </HStack>
    </SwiftCard>
  );
}

interface Props {
  wordsTotal: number | undefined;
  dueCount: number;
  onWords: () => void;
  onAudio: () => void;
  onReview: () => void;
  onWordsBySurah: () => void;
}

/** The Words card, then Audio questions / Review and strengthen / Words by surah (spec §6.5). */
export function PracticeListSwift({ wordsTotal, dueCount, onWords, onAudio, onReview, onWordsBySurah }: Props) {
  const j = useJariya();
  return (
    <VStack alignment="leading" spacing={10}>
      <PracticeRow icon="book" title={copy.wordsCardTitle} subtitle={wordsTotal !== undefined ? copy.wordsCount(wordsTotal) : undefined} onPress={onWords} />
      <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(j.soft)]}>{copy.practiceSectionLabel}</Text>
      <PracticeRow icon="mic.fill" title={copy.audioQuestions} onPress={onAudio} />
      <PracticeRow icon="sparkles" title={copy.reviewAndStrengthen} subtitle={dueCount > 0 ? copy.dueCount(dueCount) : undefined} onPress={onReview} />
      <PracticeRow icon="magnifyingglass" title={copy.wordsBySurah} onPress={onWordsBySurah} />
    </VStack>
  );
}
