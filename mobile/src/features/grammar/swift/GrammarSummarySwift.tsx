import { useState } from 'react';
import { View } from 'react-native';
import { Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, SwiftRNHostView, swiftFont } from '../../../ui/swift';
import { Ornament, type SummaryView } from '../GrammarSummary';
import { isArabic } from '../ItemBody';
import { cardSurface, HostedArabic } from './shared';

const centred = [multilineTextAlignment('center' as const), frame({ maxWidth: Infinity })];

/**
 * The end of a drill in SwiftUI: the star, the score, what was newly mastered, a way to resend
 * answers that did not save, and the questions to revisit. Done / More practice sit in the
 * drill page's pinned footer.
 */
export function GrammarSummarySwift({ v }: { v: SummaryView }) {
  const j = useJariya();
  const [retrying, setRetrying] = useState(false);
  const newly = v.newlyMastered.filter((m) => m.count > 0);
  const retryUnsaved = () => {
    setRetrying(true);
    void v.retryUnsaved().finally(() => setRetrying(false));
  };
  return (
    <VStack testID="grammar-summary-swift" spacing={12} modifiers={[frame({ maxWidth: Infinity })]}>
      {/* The same RN star as Android: it eases in from 0.8 and stays still under Reduce Motion. */}
      <SwiftRNHostView>
        <View style={{ alignItems: 'center', paddingTop: 8, paddingBottom: 4 }}>
          <Ornament />
        </View>
      </SwiftRNHostView>
      <Text modifiers={[swiftFont('readingBold', 26), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader']), ...centred]}>
        {copy.grammarDone}
      </Text>
      <Text modifiers={[swiftFont('readingBold', 34), foregroundStyle(j.accent), ...centred]}>{copy.grammarScore(v.correct, v.total)}</Text>
      {v.topicMastered.map((t) => (
        <Text key={t.id} modifiers={[swiftFont('readingBold', 19), foregroundStyle(j.goldText), ...centred]}>
          {copy.grammarTopicMastered(t.title)}
        </Text>
      ))}
      {newly.map((m) => (
        <Text key={m.topic.id} modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft), ...centred]}>
          {copy.grammarNewlyMastered(m.topic.title, m.count)}
        </Text>
      ))}

      <VStack
        alignment="leading"
        spacing={6}
        modifiers={[padding({ all: 16 }), frame({ maxWidth: Infinity, alignment: 'leading' }), ...cardSurface(j, j.accent)]}
      >
        <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.accent)]}>WHAT CHANGED</Text>
        <Text modifiers={[swiftFont('readingBold', 18), foregroundStyle(j.ink)]}>
          {`+${(v.correct * 280).toLocaleString()} Quranic pattern occurrences reinforced`}
        </Text>
        <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>
          {`${v.correct} of ${v.total} grammar items advanced in your FSRS-6 review schedule.`}
        </Text>
      </VStack>

      {v.unsaved > 0 ? (
        <VStack
          testID="grammar-unsaved"
          spacing={10}
          modifiers={[padding({ horizontal: 14, vertical: 12 }), frame({ maxWidth: Infinity }), ...cardSurface(j, j.outline)]}
        >
          <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft), ...centred]}>{copy.grammarUnsaved(v.unsaved)}</Text>
          <SwiftButton label={copy.quizRetry} variant="outlined" fill={false} disabled={retrying} onPress={retryUnsaved} />
        </VStack>
      ) : null}

      {v.missed.length > 0 ? (
        <VStack alignment="leading" spacing={10} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' }), padding({ top: 8 })]}>
          <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.accent), accessibilityAddTraits(['isHeader'])]}>
            {copy.grammarRevisit}
          </Text>
          {v.missed.map((m, i) => (
            <VStack
              key={i}
              alignment="leading"
              spacing={8}
              modifiers={[padding({ all: 18 }), frame({ maxWidth: Infinity, alignment: 'leading' }), ...cardSurface(j)]}
            >
              {m.arabic ? (
                <HostedArabic text={m.arabic.split('____').join(' … ')} size={22} align="right" />
              ) : m.english ? (
                <Text modifiers={[swiftFont('reading', 18, m.english), foregroundStyle(j.ink)]}>{`“${m.english}”`}</Text>
              ) : null}
              <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{m.prompt}</Text>
              {isArabic(m.rightAnswer) ? (
                <HostedArabic text={m.rightAnswer} size={22} color={j.accent} align="right" />
              ) : (
                <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.accent)]}>{m.rightAnswer}</Text>
              )}
            </VStack>
          ))}
        </VStack>
      ) : null}
    </VStack>
  );
}
