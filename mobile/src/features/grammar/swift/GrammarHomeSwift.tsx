import { router } from 'expo-router';
import { View } from 'react-native';
import { Divider, HStack, Image, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  background,
  clipShape,
  foregroundStyle,
  frame,
  padding,
  strokeBorder,
} from '@expo/ui/swift-ui/modifiers';
import { useGrammarHome } from '../useGrammarScreens';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { SwiftCard, SwiftIconButton, SwiftLoading, SwiftPage, SwiftRNHostView, swiftFont, tappable } from '../../../ui/swift';
import { leaveGrammar } from '../GrammarHome';
import { EightPointStar } from '../EightPointStar';
import { masteryOf, termColour, termFor } from '../harakat';
import type { TopicRow } from '../topics';
import { HostedArabic, SwiftMessage } from './shared';
import { inMvp } from '../../mvp';
import { useStudyPrefs } from '../../settings/studyPrefs';

const openTopic = (id: string) => router.push(`/practice/grammar-topic?id=${encodeURIComponent(id)}`);

/**
 * One topic: number, title and mastery line on the reading side, the Arabic term on the other.
 * The term gains its harakat as the topic is learned (bare, vowelled in the accent, then gold);
 * the next topic has a gold rim.
 */
function TopicRowSwift({ row, number }: { row: TopicRow; number: number }) {
  const j = useJariya();
  const arabicTerms = useStudyPrefs((s) => s.arabicTerms);
  const { topic, total, mastered, isNext, complete } = row;
  const mastery = masteryOf(row);
  const masteredLine = total > 0 ? copy.grammarMastered(mastered, total) : null;
  const line = isNext ? (masteredLine ? `${copy.grammarNext} · ${masteredLine}` : copy.grammarNext) : (masteredLine ?? topic.transliteration);
  const label = [
    String(number),
    topic.title,
    topic.transliteration,
    masteredLine,
    isNext ? copy.grammarNext : null,
    complete ? copy.grammarCompleteBadge : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <HStack
      testID={`grammar-topic-${topic.id}`}
      spacing={12}
      alignment="center"
      modifiers={[
        padding({ horizontal: 16, vertical: 12 }),
        frame({ maxWidth: Infinity, minHeight: 64, alignment: 'leading' }),
        background(j.card),
        clipShape('roundedRectangle', 16),
        strokeBorder({ content: isNext ? j.gold : j.cardBorder, style: { lineWidth: isNext ? 1.5 : 1 }, shape: 'roundedRectangle', cornerRadius: 16 }),
        ...tappable(label, () => openTopic(topic.id)),
      ]}
    >
      <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.goldText), frame({ minWidth: 20, alignment: 'leading' })]}>{String(number)}</Text>
      <VStack alignment="leading" spacing={3} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <HStack spacing={6} alignment="center">
          <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{topic.title}</Text>
          {complete ? (
            <SwiftRNHostView matchContents>
              {/* Touches pass through to the row. */}
              <View pointerEvents="none">
                <EightPointStar size={16} color={j.gold} filled />
              </View>
            </SwiftRNHostView>
          ) : null}
        </HStack>
        <Text modifiers={[swiftFont(isNext ? 'uiSemiBold' : 'ui', 13), foregroundStyle(isNext ? j.goldText : j.soft)]}>{line}</Text>
      </VStack>
      {arabicTerms ? <HostedArabic text={termFor(topic.arabicTerm, mastery)} size={26} color={termColour(j, mastery)} align="right" passThrough /> : null}
    </HStack>
  );
}

function Section({ title, rows, offset }: { title: string; rows: TopicRow[]; offset: number }) {
  const j = useJariya();
  if (rows.length === 0) return null;
  return (
    <VStack alignment="leading" spacing={10} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
      <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.accent), accessibilityAddTraits(['isHeader'])]}>
        {title}
      </Text>
      {rows.map((row, i) => (
        <TopicRowSwift key={row.topic.id} row={row} number={offset + i + 1} />
      ))}
    </VStack>
  );
}

/** A quiet row: an icon, a title and a line, and a chevron. Mixed practice and the Playground. */
function QuietRowSwift({ testID, icon, title, body, onPress }: { testID: string; icon: string; title: string; body: string; onPress: () => void }) {
  const j = useJariya();
  return (
    <HStack
      testID={testID}
      spacing={14}
      alignment="center"
      modifiers={[padding({ vertical: 10 }), frame({ maxWidth: Infinity, minHeight: 56, alignment: 'leading' }), ...tappable(`${title}, ${body}`, onPress)]}
    >
      <Image systemName={icon as never} size={18} color={j.accent} />
      <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{title}</Text>
        <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{body}</Text>
      </VStack>
      <Image systemName="chevron.forward" size={14} color={j.muted} />
    </HStack>
  );
}

/**
 * Grammar home in SwiftUI (`/practice/grammar`): the title with the number of topics, mixed
 * practice once a topic has been started, then the topics numbered in teaching order.
 */
export function GrammarHomeSwift() {
  const j = useJariya();
  const view = useGrammarHome();
  const count = view.status === 'ready' ? view.rows.beginner.length + view.rows.intermediate.length : 0;
  return (
    <SwiftPage
      testID="grammar-home-swift"
      leading={<SwiftIconButton hitArea systemImage="chevron.backward" label={copy.readerBack} onPress={leaveGrammar} />}
    >
      <VStack alignment="leading" spacing={4} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <Text modifiers={[swiftFont('display', 30), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>
          {copy.grammarHomeTitle}
        </Text>
        {count > 0 ? (
          <Text modifiers={[swiftFont('uiMedium', 15), foregroundStyle(j.soft)]}>{copy.grammarHomeSub(count)}</Text>
        ) : null}
      </VStack>
      <GrammarTopicsSwift view={view} />
    </SwiftPage>
  );
}

function GrammarTopicsSwift({ view }: { view: ReturnType<typeof useGrammarHome> }) {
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
    <VStack alignment="leading" spacing={20} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
      {anyStarted || inMvp('playground') ? (
        <SwiftCard>
          <VStack alignment="leading" spacing={0}>
            {anyStarted ? (
              <QuietRowSwift
                testID="grammar-mixed"
                icon="sparkles"
                title={copy.grammarMixedTitle}
                body={copy.grammarMixedBody}
                onPress={() => router.push('/practice/grammar-drill?mixed=1')}
              />
            ) : null}
            {anyStarted && inMvp('playground') ? <Divider /> : null}
            {inMvp('playground') ? (
              <QuietRowSwift
                testID="grammar-playground"
                icon="text.magnifyingglass"
                title={copy.grammarPlaygroundTitle}
                body={copy.grammarPlaygroundBody}
                onPress={() => router.push('/practice/playground')}
              />
            ) : null}
          </VStack>
        </SwiftCard>
      ) : null}
      <Section title={copy.grammarBeginner} rows={rows.beginner} offset={0} />
      <Section title={copy.grammarIntermediate} rows={rows.intermediate} offset={rows.beginner.length} />
    </VStack>
  );
}
