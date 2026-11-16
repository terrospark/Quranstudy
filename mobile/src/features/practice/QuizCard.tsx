import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { QuizQuestion } from '../../api/vocab';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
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
          let bg = 'transparent';
          let border = j.outline;
          let ink = j.ink;
          if (picked !== null) {
            if (isAnswer) {
              bg = j.chipOn;
              border = j.chipOn;
              ink = j.buttonInk;
            } else if (selected) {
              border = j.error;
              ink = j.error;
            }
          }
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityLabel={option}
              accessibilityState={{ selected, disabled: picked !== null }}
              disabled={picked !== null}
              onPress={() => onPick(i)}
              style={[styles.option, { backgroundColor: bg, borderColor: border }]}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.optionText, { color: ink }]}>
                {option}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 20, alignItems: 'center', paddingVertical: 8 },
  arabicPrompt: { fontFamily: 'AmiriQuran', fontSize: 34, textAlign: 'center' },
  wordPrompt: { fontFamily: 'CrimsonPro-Regular', fontSize: 24, textAlign: 'center' },
  playButton: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  options: { alignSelf: 'stretch', gap: 12 },
  option: { minHeight: 52, borderRadius: 16, borderWidth: 1.5, justifyContent: 'center', paddingHorizontal: 16 },
  optionText: { fontFamily: 'Inter-SemiBold', fontSize: 17, textAlign: 'center' },
});
