import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useAnnounce } from '../../ui/a11y';
import { quranLtr } from '../../ui/quranDirection';
import { AR, arLine } from './arabicFace';
import type { Correction } from './correct';
import { MixedText } from './MixedText';
import { SpeakButton, useWarm } from './Speak';

/**
 * Correct the student (ADR 0029): a line with one wrong word, and what its writer meant. The
 * Learner finds the word, then puts the right one in its place. Nothing is marked or counted. The
 * wrong line is never spoken; the voice reads the line only once it is right. "Show me" is always
 * there, so nobody is held on the page.
 */
export function CorrectPage({ correction, onNext }: { correction: Correction; onNext: () => void }) {
  const j = useJariya();
  const [found, setFound] = useState(false);
  const [fixed, setFixed] = useState(false);
  /** The last tap that was not the one, in the line or among the options. */
  const [slip, setSlip] = useState<number | null>(null);
  useWarm(correction.right);

  const tapWord = (i: number) => {
    if (found) return;
    if (i !== correction.wrong) {
      void haptics.select();
      setSlip(i);
      return;
    }
    void haptics.success();
    setSlip(null);
    setFound(true);
  };
  const tapOption = (i: number) => {
    if (i !== correction.answer) {
      void haptics.select();
      setSlip(i);
      return;
    }
    void haptics.success();
    setSlip(null);
    setFixed(true);
  };

  const say = fixed
    ? copy.correctWhole
    : found
      ? slip === null
        ? copy.correctFix
        : copy.teacherTryAnother
      : slip === null
        ? ' '
        : copy.correctWordFine;

  useAnnounce(say, `${found}:${slip}`);
  const show = () => {
    void haptics.select();
    setSlip(null);
    setFound(true);
    setFixed(true);
  };

  return (
    <View testID="chapter-correct" style={styles.gap}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.correctTitle}
      </Text>
      <Text testID="correct-hint" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
        {copy.correctHint(correction.meant)}
      </Text>
      <View style={[styles.slate, { borderColor: fixed ? j.gold : j.cardBorder, backgroundColor: j.bg }]}>
        {fixed ? (
          <>
            <Text testID="correct-line" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: j.ink }]}>
              {correction.right}
            </Text>
            <SpeakButton text={correction.right} testID="correct-speak" />
          </>
        ) : (
          <View style={styles.words}>
            {correction.words.map((w, i) => {
              const out = found && i === correction.wrong;
              return (
                <Pressable
                  key={i}
                  testID={`correct-word-${i}`}
                  accessibilityRole="button"
                  accessibilityLabel={!found && slip === i ? `${w}, ${copy.correctWordFine}` : w}
                  accessibilityState={{ disabled: found, selected: out }}
                  disabled={found}
                  onPress={() => tapWord(i)}
                  style={({ pressed }) => [
                    styles.word,
                    { borderColor: out ? j.gold : 'transparent', backgroundColor: out ? withAlpha(j.gold, 0.1) : 'transparent' },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text maxFontSizeMultiplier={1.4} style={[styles.wordText, { color: out ? j.soft : j.ink }, out && styles.struck]}>
                    {w}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
      <Text
        testID="correct-say"
        accessibilityLiveRegion="polite"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.say, { color: fixed ? j.goldText : j.ink }]}
      >
        {say}
      </Text>
      {found && !fixed ? (
        <View style={styles.words}>
          {correction.options.map((o, i) => (
            <Pressable
              key={o}
              testID={`correct-option-${i}`}
              accessibilityRole="button"
              accessibilityLabel={slip === i ? `${o}, ${copy.teacherTryAnother}` : o}
              onPress={() => tapOption(i)}
              style={({ pressed }) => [
                styles.option,
                { borderColor: slip === i ? j.soft : j.gold, backgroundColor: j.card },
                slip === i && styles.slip,
                pressed && styles.keyDown,
              ]}
            >
              <Text maxFontSizeMultiplier={1.4} style={[styles.wordText, { color: j.ink }]}>
                {o}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {fixed ? (
        <>
          <MixedText testID="correct-why" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.ink }]}>
            {correction.why}
          </MixedText>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
            {copy.putSayAloud}
          </Text>
          <Pressable
            testID="correct-next"
            accessibilityRole="button"
            onPress={onNext}
            style={({ pressed }) => [styles.filled, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.buttonInk }]}>
              {copy.routePracticeNext}
            </Text>
          </Pressable>
        </>
      ) : (
        <Pressable testID="correct-show" accessibilityRole="button" onPress={show} style={({ pressed }) => [styles.show, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.goldText }]}>
            {copy.visitShowMe}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  title: { fontFamily: font.display, fontSize: 20, lineHeight: 26 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  say: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 23, textAlign: 'center' },
  slate: { borderWidth: 1.5, borderRadius: 22, paddingHorizontal: 10, paddingVertical: 12, gap: 8, alignItems: 'center' },
  line: { fontFamily: AR, fontSize: 32, lineHeight: arLine(32), writingDirection: 'rtl', textAlign: 'center' },
  // The line reads from the right, whatever language the interface is in.
  words: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  word: { minWidth: 44, minHeight: 48, borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  wordText: { fontFamily: AR, fontSize: 28, lineHeight: arLine(28), writingDirection: 'rtl', textAlign: 'center' },
  struck: { textDecorationLine: 'line-through' },
  option: { minWidth: 72, minHeight: 56, borderWidth: 1.5, borderBottomWidth: 4, borderRadius: 16, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  show: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  slip: { borderStyle: 'dashed', opacity: 0.6 },
  filled: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonText: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  keyDown: { opacity: 0.85, transform: [{ translateY: 2 }] },
  pressed: { opacity: 0.85 },
});
