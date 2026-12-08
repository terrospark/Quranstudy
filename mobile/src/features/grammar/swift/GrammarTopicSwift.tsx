import { Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { useGrammarTopic } from '../useGrammarScreens';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftIconButton, SwiftLoading, SwiftPage, SwiftRNHostView, swiftFont } from '../../../ui/swift';
import { RuleCard } from '../RuleCard';
import { HostedArabic, SwiftMessage } from './shared';

interface Props {
  topicId: string;
  onBack: () => void;
  onPractise: (topicId: string) => void;
}

const centred = [multilineTextAlignment('center' as const), frame({ maxWidth: Infinity })];
const leadingText = [multilineTextAlignment('leading' as const), frame({ maxWidth: Infinity, alignment: 'leading' as const })];

/**
 * A topic's page in SwiftUI, as on the Grammar board: the round back button, the English title and
 * transliteration, the Arabic term large and centred, the Rule Card, then "Practise this topic".
 */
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
          <Text modifiers={[swiftFont('display', 22), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader']), ...leadingText]}>
            {view.topic.title}
          </Text>
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft), ...leadingText]}>{view.topic.transliteration}</Text>
          <HostedArabic text={view.topic.arabicTerm} size={30} color={j.accent} />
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
      leading={<SwiftIconButton hitArea systemImage="chevron.backward" label={copy.readerBack} onPress={onBack} />}
      footer={topic ? <SwiftButton label={copy.grammarPractise} onPress={() => onPractise(topic.id)} /> : undefined}
      testID="grammar-topic-swift"
    >
      {body}
    </SwiftPage>
  );
}
