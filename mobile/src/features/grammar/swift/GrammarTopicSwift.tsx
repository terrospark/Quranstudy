import { Button, HStack, Image, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { useGrammarTopic } from '../useGrammarScreens';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftLoading, SwiftPage, SwiftRNHostView, swiftFont } from '../../../ui/swift';
import { RuleCard } from '../RuleCard';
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
  const view = useGrammarTopic(topicId);
  const topic = view.status === 'ready' ? view.topic : undefined;

  let body;
  if (view.status === 'ready') {
    const { row } = view;
    body = (
      <>
        <VStack spacing={4} modifiers={[frame({ maxWidth: Infinity })]}>
          <HostedArabic text={view.topic.arabicTerm} size={32} />
          <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(j.accent), ...centred]}>{view.topic.transliteration}</Text>
          <Text modifiers={[swiftFont('readingBold', 26), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader']), ...centred]}>
            {view.topic.title}
          </Text>
          {row && row.total > 0 ? (
            <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft), ...centred]}>
              {copy.grammarMastered(row.mastered, row.total)}
            </Text>
          ) : null}
        </VStack>
        <SwiftRNHostView>
          <RuleCard topic={view.topic} />
        </SwiftRNHostView>
      </>
    );
  } else if (view.status === 'error') {
    body = <SwiftMessage text={copy.grammarLoadError} action={copy.grammarRetry} onAction={view.retry} />;
  } else if (view.status === 'missing') {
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
