import { Button, HStack, Image, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { useGrammarCatalog, useGrammarProgress } from '../../../api/grammar';
import { useActiveLearnerId } from '../../../api/queries';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftLoading, SwiftPage, SwiftRNHostView, swiftFont } from '../../../ui/swift';
import { RuleCard } from '../RuleCard';
import { topicRows } from '../topics';
import { HostedArabic, SwiftMessage } from './shared';

interface Props {
  topicId: string;
  onBack: () => void;
  onPractise: (topicId: string) => void;
}

const centred = [multilineTextAlignment('center' as const), frame({ maxWidth: Infinity })];

/** "‹ Back" in the accent colour, a 44 pt target. */
function BackButton({ onPress }: { onPress: () => void }) {
  const j = useJariya();
  return (
    <Button onPress={onPress} modifiers={[accessibilityLabel(copy.readerBack)]}>
      <HStack spacing={4} alignment="center" modifiers={[frame({ minHeight: 44 }), padding({ horizontal: 8 })]}>
        <Image systemName="chevron.left" size={17} color={j.accent} />
        <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.accent)]}>{copy.readerBack}</Text>
      </HStack>
    </Button>
  );
}

/** A topic's page in SwiftUI: its name in Arabic and English, the Rule Card, and "Practise this topic". */
export function GrammarTopicSwift({ topicId, onBack, onPractise }: Props) {
  const j = useJariya();
  const learnerId = useActiveLearnerId();
  const catalog = useGrammarCatalog();
  const progress = useGrammarProgress(learnerId);
  const topic = catalog.data?.topics.find((t) => t.id === topicId);
  const row =
    catalog.data && progress.data
      ? (() => {
          const rows = topicRows(catalog.data, progress.data);
          return [...rows.beginner, ...rows.intermediate].find((r) => r.topic.id === topicId);
        })()
      : undefined;

  let body;
  if (topic) {
    body = (
      <>
        <VStack spacing={4} modifiers={[frame({ maxWidth: Infinity })]}>
          <HostedArabic text={topic.arabicTerm} size={32} />
          <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(j.accent), ...centred]}>{topic.transliteration}</Text>
          <Text modifiers={[swiftFont('readingBold', 26), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader']), ...centred]}>
            {topic.title}
          </Text>
          {row && row.total > 0 ? (
            <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft), ...centred]}>
              {copy.grammarMastered(row.mastered, row.total)}
            </Text>
          ) : null}
        </VStack>
        <SwiftRNHostView>
          <RuleCard topic={topic} />
        </SwiftRNHostView>
      </>
    );
  } else if (catalog.error) {
    body = <SwiftMessage text={copy.grammarLoadError} action={copy.grammarRetry} onAction={() => void catalog.refetch()} />;
  } else if (catalog.data) {
    body = <SwiftMessage text={copy.grammarTopicMissing} action={copy.grammarEmptyAction} onAction={onBack} />;
  } else {
    body = (
      <VStack modifiers={[frame({ maxWidth: Infinity }), padding({ top: 48 })]}>
        <SwiftLoading label={copy.grammarLoading} />
      </VStack>
    );
  }

  return (
    <SwiftPage
      leading={<BackButton onPress={onBack} />}
      footer={topic ? <SwiftButton label={copy.grammarPractise} tone="teal" onPress={() => onPractise(topic.id)} /> : undefined}
      testID="grammar-topic-swift"
    >
      {body}
    </SwiftPage>
  );
}
