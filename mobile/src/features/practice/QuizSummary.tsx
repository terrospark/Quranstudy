import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { MAX_FONT_SCALE } from '../../theme/type';

interface Props {
  correct: number;
  total: number;
  /** Words this session moved to mastered; 0 shows no line. */
  masteredCount: number;
  onDone: () => void;
  onPracticeAgain: () => void;
}

/** "N of M correct", "+X mastered" when anything moved, then Done and Practice again. */
export function QuizSummary({ correct, total, masteredCount, onDone, onPracticeAgain }: Props) {
  const j = useJariya();
  return (
    <View style={styles.wrap}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.headline, { color: j.ink }]}>
        {copy.quizScoreLine(correct, total)}
      </Text>
      {masteredCount > 0 && (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mastered, { color: j.tealInk }]}>
          {copy.quizMasteredLine(masteredCount)}
        </Text>
      )}
      <View style={styles.buttons}>
        <View style={styles.slot}>
          <ActionButton label={copy.quizDone} variant="outline" onPress={onDone} />
        </View>
        <View style={styles.slot}>
          <ActionButton label={copy.quizPracticeAgain} variant="filled" tone="teal" onPress={onPracticeAgain} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16, alignItems: 'center', paddingVertical: 32, paddingHorizontal: 20 },
  headline: { fontFamily: 'Fraunces-SemiBold', fontSize: 26, textAlign: 'center' },
  mastered: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
  buttons: { flexDirection: 'row', gap: 12, alignSelf: 'stretch', marginTop: 12 },
  slot: { flex: 1 },
});
