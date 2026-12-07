import { router } from 'expo-router';
import { View } from 'react-native';
import { Divider, HStack, Image, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  background,
  clipShape,
  foregroundStyle,
  frame,
  padding,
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
 * One topic row inside its level card, as on the board: a numbered badge, the English title, the
 * Arabic term under it and the mastery line; a gold "Next" pill on the next topic, then a chevron.
 * The term gains its harakat as the topic is learned (bare, vowelled in the accent, then gold).
 */
function TopicRowSwift({ row, number }: { row: TopicRow; number: number }) {
  const j = useJariya();
  const arabicTerms = useStudyPrefs((s) => s.arabicTerms);
  const { topic, total, mastered, isNext, complete } = row;
  const mastery = masteryOf(row);
  const masteredLine = total > 0 ? copy.grammarMastered(mastered, total) : topic.transliteration;
  const label = [String(number), topic.title, masteredLine, isNext ? copy.grammarNext : null, complete ? copy.grammarCompleteBadge : null]
    .filter(Boolean)
    .join(', ');
  return (
    <HStack
      testID={`grammar-topic-${topic.id}`}
      spacing={12}
      alignment="center"
      modifiers={[padding({ vertical: 12 }), frame({ maxWidth: Infinity, minHeight: 64, alignment: 'leading' }), ...tappable(label, () => openTopic(topic.id))]}
    >
      <ZStack modifiers={[frame({ width: 44, height: 44 }), background(j.tintFill), clipShape('roundedRectangle', 14)]}>
        {complete ? (
          <SwiftRNHostView matchContents>
            <View pointerEvents="none">
              <EightPointStar size={18} color={j.gold} filled />
            </View>
          </SwiftRNHostView>
        ) : (
          <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.tintInk)]}>{String(number)}</Text>
        )}
      </ZStack>
      <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{topic.title}</Text>
        {arabicTerms ? <HostedArabic text={termFor(topic.arabicTerm, mastery)} size={18} color={termColour(j, mastery)} align="left" passThrough /> : null}
        <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{masteredLine}</Text>
      </VStack>
      {isNext ? (
        <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.goldText), padding({ horizontal: 10, vertical: 4 }), background(j.goldFaint), clipShape('roundedRectangle', 12)]}>
          {copy.grammarNext}
        </Text>
      ) : null}
      <Image systemName="chevron.forward" size={14} color={j.soft} />
    </HStack>
  );
}

/** One card per level: the level name, then its topics as rows with dividers. */
function LevelCardSwift({ testID, title, rows, offset }: { testID: string; title: string; rows: TopicRow[]; offset: number }) {
  const j = useJariya();
  if (rows.length === 0) return null;
  return (
    <SwiftCard testID={testID}>
      <VStack alignment="leading" spacing={0} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <Text modifiers={[swiftFont('display', 17), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader']), padding({ bottom: 8 })]}>
          {title}
        </Text>
        {rows.map((row, i) => (
          <VStack key={row.topic.id} alignment="leading" spacing={0}>
            {i > 0 ? <Divider /> : null}
            <TopicRowSwift row={row} number={offset + i + 1} />
          </VStack>
        ))}
      </VStack>
    </SwiftCard>
  );
}

/** A way into a practice mode inside a card: title, one line, chevron. Mixed practice and the Playground. */
function CardLinkSwift({ testID, title, body, onPress }: { testID: string; title: string; body: string; onPress: () => void }) {
  const j = useJariya();
  return (
    <HStack
      testID={testID}
      spacing={12}
      alignment="center"
      modifiers={[padding({ vertical: 8 }), frame({ maxWidth: Infinity, minHeight: 56, alignment: 'leading' }), ...tappable(`${title}, ${body}`, onPress)]}
    >
      <VStack alignment="leading" spacing={4} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <Text modifiers={[swiftFont('display', 17), foregroundStyle(j.ink)]}>{title}</Text>
        <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{body}</Text>
      </VStack>
      <Image systemName="chevron.forward" size={14} color={j.soft} />
    </HStack>
  );
}

/**
 * Grammar home in SwiftUI (`/practice/grammar`): the title with the number of topics, the Mixed
 * practice card, then one card per level with its topics numbered in teaching order.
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
  const playground = inMvp('playground');
  return (
    <VStack alignment="leading" spacing={16} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
      <SwiftCard testID="grammar-mixed-card">
        <VStack alignment="leading" spacing={0}>
          <CardLinkSwift
            testID="grammar-mixed"
            title={copy.grammarMixedTitle}
            body={copy.grammarMixedBody}
            onPress={() => router.push('/practice/grammar-drill?mixed=1')}
          />
          {playground ? <Divider /> : null}
          {playground ? (
            <CardLinkSwift
              testID="grammar-playground"
              title={copy.grammarPlaygroundTitle}
              body={copy.grammarPlaygroundBody}
              onPress={() => router.push('/practice/playground')}
            />
          ) : null}
        </VStack>
      </SwiftCard>
      <LevelCardSwift testID="grammar-level-beginner" title={copy.grammarBeginner} rows={rows.beginner} offset={0} />
      <LevelCardSwift testID="grammar-level-intermediate" title={copy.grammarIntermediate} rows={rows.intermediate} offset={rows.beginner.length} />
    </VStack>
  );
}
