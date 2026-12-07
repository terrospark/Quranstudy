import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { QuizQuestion } from '../../api/vocab';
import { copy } from '../../copy';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { arabicLineHeight } from '../../theme/arabicLine';
import { Icon } from '../../ui/icons';
import { MAX_FONT_SCALE } from '../../theme/type';

interface Props {
  question: QuizQuestion;
  /** The option picked for this question, or null until answered. */
  picked: number | null;
  onPick: (option: number) => void;
  /** The prompt is the Arabic lemma (meaning and audio modes); otherwise the gloss (word mode). */
  arabicPrompt: boolean;
  /** When set, a play button stands in for the prompt text (audio mode, a word with a recording). */
  audioUrl?: string | null;
  onPlayAudio?: () => void;
}

/** One quiz question: the prompt (or a play button), and four options; locked once answered. */
export function QuizCard({ question, picked, onPick, arabicPrompt, audioUrl, onPlayAudio }: Props) {
  const j = useJariya();
  return (
    <View style={styles.card}>
      {audioUrl ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.play}
          onPress={onPlayAudio}
          style={[styles.playButton, { backgroundColor: j.buttonFill }]}
        >
          <Icon name="play" color={j.buttonInk} size={28} />
        </Pressable>
      ) : (
        <Text
          accessibilityLanguage={arabicPrompt ? 'ar' : undefined}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[
            arabicPrompt ? styles.arabicPrompt : styles.wordPrompt,
            { color: j.ink, writingDirection: arabicPrompt ? 'rtl' : 'ltr' },
          ]}
        >
          {question.prompt}
        </Text>
      )}
      <View style={styles.options}>
        {question.options.map((option, i) => {
          const selected = picked === i;
          const isAnswer = i === question.answer;
          let bg = j.card;
          let border = j.outline;
          let ink = j.ink;
          if (picked !== null) {
            if (isAnswer) {
              bg = j.chipOn;
              border = j.chipOn;
              ink = j.buttonInk;
            } else if (selected) {
              bg = withAlpha(j.error, 0.08);
              border = j.error;
              ink = j.error;
            }
          }
          const mark = picked === null ? null : isAnswer ? 'right' : selected ? 'wrong' : null;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityLabel={option}
              accessibilityState={{ selected, disabled: picked !== null }}
              accessibilityValue={mark ? { text: mark === 'right' ? copy.quizCorrect : copy.quizIncorrect } : undefined}
              disabled={picked !== null}
              onPress={() => onPick(i)}
              style={[styles.option, { backgroundColor: bg, borderColor: border }]}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.optionText, { color: ink }]}>
                {option}
              </Text>
              {/* The mark, not the colour alone, says which option was right and which was picked. */}
              {mark ? (
                <View testID={`quiz-mark-${mark}`} style={styles.mark}>
                  <Icon name={mark === 'right' ? 'check' : 'close'} color={ink} size={18} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {picked === null ? null : picked === question.answer ? (
        <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.verdict, { color: j.ink }]}>
          {copy.grammarRight}
        </Text>
      ) : (
        <View accessibilityLiveRegion="polite" style={styles.feedback}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.verdict, { color: j.ink }]}>
            {copy.quizNotQuite}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rightAnswer, { color: j.soft }]}>
            {copy.quizRightAnswer(question.options[question.answer] ?? '')}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 20, alignItems: 'center', paddingVertical: 8 },
  arabicPrompt: { fontFamily: 'AmiriQuran', fontSize: 48, lineHeight: arabicLineHeight(48), textAlign: 'center' },
  wordPrompt: { fontFamily: 'CrimsonPro-Regular', fontSize: 24, textAlign: 'center' },
  playButton: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  options: { alignSelf: 'stretch', gap: 12 },
  option: { minHeight: 54, borderRadius: 18, borderWidth: 1.5, justifyContent: 'center', paddingStart: 18, paddingEnd: 44, paddingVertical: 12 },
  optionText: { fontFamily: 'Inter-Medium', fontSize: 16 },
  mark: { position: 'absolute', end: 14, top: 0, bottom: 0, justifyContent: 'center' },
  feedback: { alignSelf: 'stretch', gap: 4 },
  verdict: { fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 24, textAlign: 'center' },
  rightAnswer: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22, textAlign: 'center' },
});
