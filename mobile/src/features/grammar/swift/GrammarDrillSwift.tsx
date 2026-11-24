import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { BottomSheet, Button, Group, HStack, Image, ProgressView, ScrollView, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityHidden,
  accessibilityLabel,
  accessibilityValue,
  animation,
  Animation,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  opacity,
  padding,
  presentationBackground,
  presentationDetents,
  presentationDragIndicator,
  progressViewStyle,
  scrollContentBackground,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import type { GrammarTopic } from '../../../api/grammar';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { FADE_MS } from '../../../theme/motion';
import { useA11y } from '../../../ui/a11y';
import { SwiftButton, SwiftIconButton, SwiftLoading, SwiftPage, SwiftRNHostView, swiftFont } from '../../../ui/swift';
import { Builder, Caption, isArabic, markFor, RootCard, SentenceCard, spacedRoot, WordChips, type QuestionView } from '../ItemBody';
import { isolateArabic } from '../MixedText';
import { RuleCard } from '../RuleCard';
import { useGrammarDrill } from '../useGrammarDrill';
import { GrammarSummarySwift } from './GrammarSummarySwift';
import { arabicFont, cardSurface, HostedArabic, SwiftMessage } from './shared';

interface Props {
  /** A topic drill; absent = mixed practice. */
  topicId?: string;
  /** Leaves the drill (the close button, Done, and the way out of an empty or failed drill). */
  onClose: () => void;
}

/** Full-width native answer buttons, like QuizSwift's: they wrap and grow with their text. */
function Options({ v, options, root = false }: { v: QuestionView; options: string[]; root?: boolean }) {
  const j = useJariya();
  return (
    <VStack spacing={10} modifiers={[frame({ maxWidth: Infinity })]}>
      {options.map((stored, i) => {
        const option = root ? spacedRoot(stored) : stored;
        const mark = markFor(v, i);
        const locked = v.answered || mark === 'tried';
        const ink = mark === 'right' ? j.buttonInk : mark === 'wrong' ? j.error : mark === 'tried' ? j.muted : j.ink;
        return (
          <Button
            key={`${i}-${stored}`}
            // Not disabled once answered: a disabled button greys out its tint, and the colours are
            // the feedback. A tap after an answer does nothing (the next try starts from Try again).
            onPress={() => {
              if (!locked) v.pick(i);
            }}
            modifiers={[
              buttonStyle(mark === 'right' ? 'borderedProminent' : 'bordered'),
              buttonBorderShape('roundedRectangle'),
              controlSize('large'),
              tint(mark === 'right' ? j.chipOn : mark === 'wrong' ? j.error : j.ink),
              ...(mark === 'tried' ? [opacity(0.45), disabled(true)] : []),
              ...(v.answered ? [disabled(true)] : []),
              accessibilityLabel(copy.grammarOptionChip(i + 1, options.length, option)),
              ...(mark ? [accessibilityAddTraits(['isSelected'])] : []),
              ...(mark ? [accessibilityValue(mark === 'right' ? copy.grammarAnswerRight : copy.grammarAnswerWrong)] : []),
            ]}
          >
            <HStack
              spacing={8}
              alignment="center"
              modifiers={[frame({ maxWidth: Infinity }), padding({ vertical: isArabic(option) ? 2 : 0 })]}
            >
              <Text
                modifiers={[
                  isArabic(option) ? arabicFont(24) : swiftFont('uiMedium', 17),
                  foregroundStyle(ink),
                  multilineTextAlignment('center'),
                  frame({ maxWidth: Infinity }),
                ]}
              >
                {option}
              </Text>
              {mark === 'right' || mark === 'wrong' ? <Image systemName={mark === 'right' ? 'checkmark' : 'xmark'} size={15} color={ink} /> : null}
            </HStack>
          </Button>
        );
      })}
    </VStack>
  );
}

/**
 * One item type's body. The sentence cards, word chips and the sentence builder are the same React
 * Native views Android draws (hosted, sized to their content); the options are native buttons.
 */
function Body({ v }: { v: QuestionView }) {
  const { item } = v.question;
  switch (item.type) {
    case 'multiple_choice':
      return (
        <>
          {item.arabic ? (
            <SwiftRNHostView>
              <SentenceCard arabic={item.arabic} caption={v.caption} />
            </SwiftRNHostView>
          ) : v.caption ? (
            <SwiftRNHostView>
              <View>
                <Caption caption={v.caption} />
              </View>
            </SwiftRNHostView>
          ) : null}
          <Options v={v} options={item.options} />
        </>
      );
    case 'choose_ending':
      return (
        <>
          <SwiftRNHostView>
            <SentenceCard arabic={item.arabic} caption={v.caption} />
          </SwiftRNHostView>
          <Options v={v} options={item.options} />
        </>
      );
    case 'find_root':
      return (
        <>
          <SwiftRNHostView>
            <RootCard word={item.word} caption={v.caption} />
          </SwiftRNHostView>
          <Options v={v} options={item.options} root />
        </>
      );
    case 'tap_word':
      return (
        <SwiftRNHostView>
          <WordChips v={v} words={item.words} />
        </SwiftRNHostView>
      );
    case 'build_sentence':
      return (
        <SwiftRNHostView>
          <Builder v={v} english={item.english} />
        </SwiftRNHostView>
      );
  }
}

/** A quiet line when this answer is saved on the phone, or a retry when it did not save. Never blocks. */
function SaveNote({ v }: { v: QuestionView }) {
  const j = useJariya();
  if (v.saveFailed) {
    return (
      <VStack alignment="leading" spacing={8} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.quizSaveFailed}</Text>
        <SwiftButton label={copy.quizRetry} variant="outlined" fill={false} onPress={v.retrySave} />
      </VStack>
    );
  }
  if (v.savedOffline) return <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.muted)]}>{copy.grammarSavedOffline}</Text>;
  return null;
}

/**
 * The explanation card. Its space is reserved from the first render of a question (drawn, invisible
 * and hidden from VoiceOver, until the answer is checked), so nothing below it jumps. Right: "That's
 * right!" and the explanation. Wrong: "Not quite", nothing given away.
 */
function Explanation({ v }: { v: QuestionView }) {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const showBody = v.wasRight || v.revealed;
  const status = v.wasRight ? copy.grammarRight : v.revealed ? copy.grammarRevealed : copy.grammarWrong;
  const explanation = isolateArabic(v.question.item.explanation);
  // VoiceOver hears the result once, as it appears.
  useEffect(() => {
    if (!v.answered) return;
    AccessibilityInfo.announceForAccessibility(showBody ? `${status} ${explanation}` : `${status}. ${copy.grammarWrongNudge}`);
  }, [v.answered, showBody, status, explanation]);

  const fade = (on: boolean) => [
    opacity(on ? 1 : 0),
    ...(reduceMotion ? [] : [animation(Animation.easeInOut({ duration: FADE_MS / 1000 }), on)]),
  ];
  const colour = v.wasRight ? j.chipOn : v.revealed ? j.accent : j.error;
  const wrong = v.answered && !v.wasRight && !v.revealed;
  return (
    <VStack
      testID="grammar-explanation"
      alignment="leading"
      spacing={8}
      modifiers={[
        padding({ all: 18 }),
        frame({ maxWidth: Infinity, alignment: 'leading' }),
        ...cardSurface(j, wrong ? j.error : undefined),
        accessibilityHidden(!v.answered),
        ...fade(v.answered),
      ]}
    >
      <HStack spacing={8} alignment="center">
        <Image systemName={v.wasRight ? 'checkmark.circle.fill' : v.revealed ? 'lightbulb.fill' : 'xmark.circle'} size={18} color={colour} />
        {/* Before an answer this holds the longer line, so the reserved space fits either. */}
        <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(colour)]}>{v.answered ? status : copy.grammarWrong}</Text>
      </HStack>
      <Text modifiers={[swiftFont('reading', 18), foregroundStyle(showBody ? j.ink : j.soft), accessibilityHidden(!v.answered), ...fade(v.answered)]}>
        {showBody ? explanation : copy.grammarWrongNudge}
      </Text>
    </VStack>
  );
}

/** "Try again" after a wrong answer, "Check" for an unchecked build; Next is always there. */
function QuestionActions({ v }: { v: QuestionView }) {
  const { answer } = v.question;
  const wrong = v.answered && !v.wasRight && !v.revealed;
  const canAdvance = v.wasRight || v.revealed;
  const build = answer.kind === 'build';
  return (
    <HStack spacing={12}>
      {wrong ? <SwiftButton label={copy.grammarTryAgain} variant="outlined" onPress={v.retry} /> : null}
      {build && !v.answered ? <SwiftButton label={copy.grammarCheck} disabled={answer.pool.length > 0} onPress={v.check} /> : null}
      <SwiftButton
        label={copy.grammarNextQuestion}
        variant={canAdvance ? 'filled' : 'outlined'}
        tone="teal"
        disabled={!canAdvance}
        onPress={v.next}
      />
    </HStack>
  );
}

/** The Rule Card as a hint: a native sheet with the topic's names, a close button and the card. */
function RuleSheet({ topic, visible, onClose }: { topic: GrammarTopic; visible: boolean; onClose: () => void }) {
  const j = useJariya();
  // The content stays mounted until the sheet has slid away, so it never empties mid-dismissal.
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  return (
    <BottomSheet
      isPresented={visible}
      onIsPresentedChange={(presented) => {
        if (!presented) onClose();
      }}
      onDismiss={() => setMounted(false)}
    >
      {visible || mounted ? (
        <Group modifiers={[presentationDetents(['medium', 'large']), presentationDragIndicator('visible'), presentationBackground(j.bg)]}>
          <ScrollView testID="grammar-rule-sheet" modifiers={[scrollContentBackground('hidden')]}>
            <VStack
              alignment="leading"
              spacing={12}
              modifiers={[padding({ horizontal: 20, top: 24, bottom: 32 }), frame({ maxWidth: Infinity })]}
            >
              <HStack spacing={12} alignment="top">
                <VStack alignment="leading" spacing={0} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
                  <HostedArabic text={topic.arabicTerm} size={26} align="right" />
                  <Text modifiers={[swiftFont('readingBold', 22), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>
                    {topic.title}
                  </Text>
                </VStack>
                <SwiftIconButton hitArea systemImage="xmark" label={copy.readerClose} onPress={onClose} />
              </HStack>
              <SwiftRNHostView>
                <RuleCard topic={topic} />
              </SwiftRNHostView>
            </VStack>
          </ScrollView>
        </Group>
      ) : null}
    </BottomSheet>
  );
}

/** The Hint pill in the top bar: a sparkle and "Hint", in the accent colour. */
function HintButton({ onPress }: { onPress: () => void }) {
  const j = useJariya();
  return (
    <Button
      onPress={onPress}
      modifiers={[buttonStyle('bordered'), buttonBorderShape('capsule'), tint(j.accent), accessibilityLabel(copy.grammarHint)]}
    >
      <HStack spacing={6} alignment="center" modifiers={[frame({ minHeight: 44 })]}>
        <Image systemName="sparkles" size={15} color={j.accent} />
        <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.accent)]}>{copy.grammarHint}</Text>
      </HStack>
    </Button>
  );
}

/** "3 of 10" over a slim accent bar, centred in the top row. */
function Progress({ index, total }: { index: number; total: number }) {
  const j = useJariya();
  const label = copy.grammarProgress(index + 1, total);
  return (
    <VStack spacing={6} alignment="center">
      <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.soft), accessibilityHidden(true)]}>{label}</Text>
      <ProgressView
        value={(index + 1) / Math.max(1, total)}
        modifiers={[progressViewStyle('linear'), tint(j.accent), frame({ width: 96 }), accessibilityLabel(label)]}
      />
    </VStack>
  );
}

/** One grammar drill in SwiftUI, from the first question to the summary. Same view model as GrammarDrill. */
export function GrammarDrillSwift({ topicId, onClose }: Props) {
  const j = useJariya();
  const v = useGrammarDrill({ topicId, onDone: onClose });
  const close = <SwiftIconButton hitArea systemImage="xmark" label={copy.readerClose} onPress={onClose} />;
  const page = (children: ReactNode) => (
    <SwiftPage leading={close} testID="grammar-drill-swift">
      {children}
    </SwiftPage>
  );

  switch (v.phase) {
    case 'nolearner':
      return page(<SwiftMessage text={copy.grammarNoLearner} action={copy.grammarEmptyAction} onAction={onClose} />);
    case 'empty':
      return page(<SwiftMessage text={copy.grammarEmpty} action={copy.grammarEmptyAction} onAction={onClose} />);
    case 'error':
      return page(
        <SwiftMessage
          text={copy.grammarLoadError}
          action={copy.grammarRetry}
          onAction={v.retry}
          secondary={<SwiftButton label={copy.grammarEmptyAction} variant="outlined" onPress={onClose} />}
        />,
      );
    case 'loading':
      return page(
        <VStack modifiers={[frame({ maxWidth: Infinity }), padding({ top: 48 })]}>
          <SwiftLoading label={copy.grammarLoading} />
        </VStack>,
      );
    case 'summary':
      return (
        <SwiftPage
          leading={close}
          testID="grammar-drill-swift"
          footer={
            // Stacked, not side by side: each label keeps the full width at the largest text sizes.
            <VStack spacing={10}>
              <SwiftButton label={copy.done} onPress={v.done} />
              <SwiftButton label={copy.grammarAgain} variant="outlined" onPress={v.practiceAgain} />
            </VStack>
          }
        >
          <GrammarSummarySwift v={v} />
        </SwiftPage>
      );
    case 'question':
      return (
        <SwiftPage
          leading={close}
          middle={<Progress index={v.index} total={v.total} />}
          trailing={
            <>
              <HintButton onPress={v.hint} />
              {/* Here, not in the body: the sheet draws nothing in place, and the body's spacing would add a gap. */}
              <RuleSheet topic={v.topic} visible={v.hintOpen} onClose={v.closeHint} />
            </>
          }
          footer={<QuestionActions v={v} />}
          scrollKey={v.index}
          testID="grammar-drill-swift"
        >
          {topicId ? null : <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.accent)]}>{v.topic.title}</Text>}
          <Text modifiers={[swiftFont('readingBold', 22), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>
            {v.question.item.prompt}
          </Text>
          <Body v={v} />
          <Explanation key={`explain-${v.index}`} v={v} />
          {/* After the explanation, so a late note never pushes it down. */}
          <SaveNote v={v} />
        </SwiftPage>
      );
  }
}
