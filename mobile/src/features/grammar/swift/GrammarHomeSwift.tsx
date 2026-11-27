import { router } from 'expo-router';
import { View } from 'react-native';
import { HStack, Image, ProgressView, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  background,
  clipShape,
  foregroundStyle,
  frame,
  padding,
  progressViewStyle,
  strokeBorder,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useGrammarHome } from '../useGrammarScreens';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { SwiftCard, SwiftLoading, SwiftRNHostView, swiftFont, tappable } from '../../../ui/swift';
import { EightPointStar } from '../EightPointStar';
import type { TopicRow } from '../topics';
import { HostedArabic, SwiftMessage } from './shared';
import { inMvp } from '../../mvp';

const openTopic = (id: string) => router.push(`/practice/grammar-topic?id=${encodeURIComponent(id)}`);

/** The small gold "Next" capsule on the topic to do next. */
function NextPill() {
  const j = useJariya();
  return (
    <Text
      modifiers={[
        swiftFont('uiSemiBold', 12),
        foregroundStyle(j.goldText),
        padding({ horizontal: 10, vertical: 3 }),
        background(j.goldFaint),
        clipShape('capsule'),
        strokeBorder({ content: j.gold, style: { lineWidth: 1 }, shape: 'capsule' }),
      ]}
    >
      {copy.grammarNext}
    </Text>
  );
}

/** One topic: Arabic term over the English title, a slim progress bar, and its Next pill or star. */
function TopicRowSwift({ row }: { row: TopicRow }) {
  const j = useJariya();
  const { topic, total, mastered, isNext, complete } = row;
  const masteredLine = total > 0 ? copy.grammarMastered(mastered, total) : null;
  const label = [
    topic.title,
    topic.transliteration,
    masteredLine,
    isNext ? copy.grammarNext : null,
    complete ? copy.grammarCompleteBadge : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <VStack
      testID={`grammar-topic-${topic.id}`}
      alignment="leading"
      spacing={6}
      modifiers={[
        padding({ horizontal: 18, vertical: 12 }),
        frame({ maxWidth: Infinity, minHeight: 56, alignment: 'leading' }),
        background(j.card),
        clipShape('roundedRectangle', 14),
        strokeBorder({ content: isNext ? j.gold : j.cardBorder, style: { lineWidth: 1 }, shape: 'roundedRectangle', cornerRadius: 14 }),
        ...tappable(label, () => openTopic(topic.id)),
      ]}
    >
      <HostedArabic text={topic.arabicTerm} size={22} align="right" passThrough />
      <HStack spacing={10} alignment="center">
        <Text modifiers={[swiftFont('uiMedium', 16), foregroundStyle(j.ink), frame({ maxWidth: Infinity, alignment: 'leading' })]}>
          {topic.title}
        </Text>
        {isNext ? <NextPill /> : null}
        {complete ? (
          <SwiftRNHostView matchContents>
            {/* Touches pass through to the row. */}
            <View pointerEvents="none">
              <EightPointStar size={22} color={j.gold} filled />
            </View>
          </SwiftRNHostView>
        ) : null}
      </HStack>
      {masteredLine ? (
        <>
          <ProgressView
            value={Math.min(1, mastered / total)}
            modifiers={[progressViewStyle('linear'), tint(j.accent), padding({ top: 4 })]}
          />
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{masteredLine}</Text>
        </>
      ) : null}
    </VStack>
  );
}

function Section({ title, rows }: { title: string; rows: TopicRow[] }) {
  const j = useJariya();
  if (rows.length === 0) return null;
  return (
    <VStack alignment="leading" spacing={10} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
      <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.accent), accessibilityAddTraits(['isHeader'])]}>
        {title}
      </Text>
      {rows.map((row) => (
        <TopicRowSwift key={row.topic.id} row={row} />
      ))}
    </VStack>
  );
}

/** "Mixed practice": a sparkle in a gold circle, the title and a line, and a chevron. */
function MixedCard() {
  const j = useJariya();
  return (
    <SwiftCard
      testID="grammar-mixed"
      label={`${copy.grammarMixedTitle}, ${copy.grammarMixedBody}`}
      onPress={() => router.push('/practice/grammar-drill?mixed=1')}
    >
      <HStack spacing={14} alignment="center">
        <ZStack alignment="center" modifiers={[frame({ width: 40, height: 40 }), background(j.goldFaint), clipShape('circle')]}>
          <Image systemName="sparkles" size={18} color={j.accent} />
        </ZStack>
        <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
          <Text modifiers={[swiftFont('uiSemiBold', 20), foregroundStyle(j.ink)]}>{copy.grammarMixedTitle}</Text>
          <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.grammarMixedBody}</Text>
        </VStack>
        <Image systemName="chevron.right" size={15} color={j.muted} />
      </HStack>
    </SwiftCard>
  );
}

/**
 * The Grammar side of the Practice tab in SwiftUI: a section PracticeSwift renders inside its own
 * screen (not a route). Mixed practice once a topic has been started, then the Beginner and
 * Intermediate topics.
 */
export function GrammarHomeSwift() {
  const j = useJariya();
  const view = useGrammarHome();

  if (view.status === 'error') {
    return <SwiftMessage text={copy.grammarLoadError} action={copy.grammarRetry} onAction={view.retry} />;
  }
  if (view.status === 'loading') {
    return (
      <VStack modifiers={[frame({ maxWidth: Infinity }), padding({ vertical: 24 })]}>
        <SwiftLoading label={copy.grammarLoading} />
      </VStack>
    );
  }

  const { rows } = view;
  const anyStarted = [...rows.beginner, ...rows.intermediate].some((r) => r.started);
  return (
    <VStack testID="grammar-home-swift" alignment="leading" spacing={20} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
      {anyStarted ? <MixedCard /> : null}
      {inMvp('playground') ? (
        <SwiftCard>
          <HStack
            spacing={14}
            alignment="center"
            modifiers={tappable('Ayah Grammar Playground', () => router.push('/practice/playground'))}
          >
            <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
              <Text modifiers={[swiftFont('uiSemiBold', 20), foregroundStyle(j.ink)]}>Ayah Grammar Playground</Text>
              <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>
                Pick any Surah &amp; Ayah for a free-play Nahw quiz
              </Text>
            </VStack>
            <Image systemName="chevron.right" size={16} color={j.muted} />
          </HStack>
        </SwiftCard>
      ) : null}
      <Section title={copy.grammarBeginner} rows={rows.beginner} />
      <Section title={copy.grammarIntermediate} rows={rows.intermediate} />
    </VStack>
  );
}
