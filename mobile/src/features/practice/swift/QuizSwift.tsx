import { Button, HStack, Image, ProgressView, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityHidden,
  accessibilityLabel,
  accessibilityValue,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  progressViewStyle,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../../copy';
import { arabicLineHeight } from '../../../theme/arabicLine';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE } from '../../../theme/type';
import { SwiftButton, SwiftError, SwiftIconButton, SwiftLoading, SwiftPage, SwiftRNHostView, swiftFont } from '../../../ui/swift';
import { AccessibleText } from '../../../ui/AccessibleText';
import type { QuizMode } from '../../../api/vocab';
import { useQuizSession } from '../useQuizSession';

type Props = { mode: QuizMode; count: number; chapter?: number; from?: number; to?: number; onClose: () => void };

/** One vocabulary quiz in SwiftUI (Practice spec §4.5): the same session hook as the React Native screen. */
export function QuizSwift({ mode, count, chapter, from, to, onClose }: Props) {
  const j = useJariya();
  const v = useQuizSession({ mode, count, chapter, from, to });
  const close = <SwiftIconButton hitArea systemImage="xmark" label={copy.readerClose} onPress={onClose} />;
  const progress = v.phase === 'question' ? copy.grammarProgress(v.index + 1, v.total) : undefined;
  const fraction = v.phase === 'question' ? (v.index + 1) / Math.max(1, v.total) : 0;

  return (
    <SwiftPage
      testID="quiz-swift"
      leading={close}
      middle={
        progress ? (
          <VStack spacing={6} alignment="center">
            <Text modifiers={[swiftFont('uiMedium', 15), foregroundStyle(j.soft), accessibilityHidden(true)]}>{progress}</Text>
            <ProgressView
              testID="quiz-progress"
              value={fraction}
              modifiers={[progressViewStyle('linear'), tint(j.accent), frame({ width: 96 }), accessibilityLabel(progress)]}
            />
          </VStack>
        ) : undefined
      }
    >
      {body()}
    </SwiftPage>
  );

  function body() {
    switch (v.phase) {
      case 'nolearner':
      case 'empty':
        return <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.soft), frame({ maxWidth: Infinity })]}>{copy.quizNothing}</Text>;
      case 'error':
        return <SwiftError error={v.error} message={copy.errorPractice} onRetry={v.retry} />;
      case 'loading':
        return <SwiftLoading label={copy.grammarLoading} />;
      case 'summary':
        return (
          <VStack spacing={16} modifiers={[frame({ maxWidth: Infinity })]}>
            <Text modifiers={[swiftFont('display', 28), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>{copy.quizScoreLine(v.correct, v.total)}</Text>
            {v.masteredCount > 0 ? (
              <Text modifiers={[swiftFont('uiMedium', 17), foregroundStyle(j.accent)]}>{copy.quizMasteredLine(v.masteredCount)}</Text>
            ) : null}
            <HStack spacing={12}>
              <SwiftButton label={copy.quizDone} variant="tinted" fill={false} onPress={onClose} />
              <SwiftButton label={copy.quizPracticeAgain} variant="filled" fill={false} onPress={v.practiceAgain} />
            </HStack>
          </VStack>
        );
      case 'question': {
        const hasAudio = typeof v.audioUrl === 'string';
        const prompt = v.question.prompt;
        const answerIdx = v.question.answer;
        return (
          <VStack spacing={20} modifiers={[frame({ maxWidth: Infinity })]}>
            {hasAudio ? (
              <Button
                onPress={v.playAudio}
                modifiers={[buttonStyle('borderedProminent'), buttonBorderShape('circle'), tint(j.buttonFill), accessibilityLabel(copy.quizPlay)]}
              >
                <Image systemName="speaker.wave.2.fill" size={28} color={j.buttonInk} modifiers={[frame({ width: 64, height: 64 })]} />
              </Button>
            ) : v.arabicPrompt ? (
              <SwiftRNHostView>
                <AccessibleText
                  accessibilityLanguage="ar"
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  style={{ fontFamily: 'AmiriQuran', fontSize: 36, lineHeight: arabicLineHeight(36), color: j.ink, textAlign: 'center', writingDirection: 'rtl' }}
                >
                  {prompt}
                </AccessibleText>
              </SwiftRNHostView>
            ) : (
              <Text
                modifiers={[
                  swiftFont('reading', 24, prompt),
                  foregroundStyle(j.ink),
                  multilineTextAlignment('center'),
                  frame({ maxWidth: Infinity }),
                ]}
              >
                {prompt}
              </Text>
            )}
            <VStack spacing={10}>
              {v.question.options.map((o, i) => {
                const right = v.answered && i === answerIdx;
                const wrong = v.answered && i === v.picked && i !== answerIdx;
                return (
                  <Button
                    key={`${i}-${o}`}
                    onPress={() => v.pick(i)}
                    modifiers={[
                      buttonStyle(right ? 'borderedProminent' : 'bordered'),
                      buttonBorderShape('roundedRectangle'),
                      controlSize('large'),
                      tint(right ? j.chipOn : wrong ? j.error : j.ink),
                      accessibilityLabel(o),
                      // Not disabled: a disabled button greys out its tint and its mark.
                      // The hook ignores taps once answered.
                      ...(i === v.picked ? [accessibilityAddTraits(['isSelected'])] : []),
                      ...(right ? [accessibilityValue(copy.quizCorrect)] : wrong ? [accessibilityValue(copy.quizIncorrect)] : []),
                    ]}
                  >
                    <HStack spacing={8}>
                      {right || wrong ? (
                        <Image systemName={right ? 'checkmark' : 'xmark'} size={15} color={right ? j.buttonInk : j.error} />
                      ) : null}
                      <Text modifiers={[swiftFont('uiMedium', 17), foregroundStyle(right ? j.buttonInk : wrong ? j.error : j.ink), multilineTextAlignment('center'), frame({ maxWidth: Infinity })]}>{o}</Text>
                    </HStack>
                  </Button>
                );
              })}
            </VStack>
            {v.answered ? (
              <VStack spacing={4}>
                <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink), multilineTextAlignment('center'), frame({ maxWidth: Infinity })]}>
                  {v.picked === answerIdx ? copy.grammarRight : copy.quizNotQuite}
                </Text>
                {v.picked === answerIdx ? null : (
                  <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft), multilineTextAlignment('center'), frame({ maxWidth: Infinity })]}>
                    {copy.quizRightAnswer(v.question.options[answerIdx] ?? '')}
                  </Text>
                )}
              </VStack>
            ) : null}
            {v.saveFailed ? (
              <HStack spacing={12}>
                <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.error)]}>{copy.quizSaveFailed}</Text>
                <SwiftButton label={copy.quizRetry} variant="tinted" fill={false} onPress={v.retrySave} />
              </HStack>
            ) : null}
            {v.answered ? <SwiftButton label={copy.quizNext} onPress={v.next} /> : null}
          </VStack>
        );
      }
    }
  }
}
