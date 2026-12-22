import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useAnnounce } from '../../ui/a11y';
import { Icon } from '../../ui/icons';
import { useReduceMotion } from '../orbits/useSkyMotion';
import { AR, arLine } from './arabicFace';
import { Sounded } from './ChapterPages';
import { useWarm } from './Speak';
import { speak } from './speak';
import { clipFor, type ListenRound } from './voice';

/**
 * "Which one did you hear?" (ADR 0021). A big speaker plays one of the chapter's words; the
 * learner picks it from three. Wrong picks fade and stay; the right one rings, and the next
 * round starts. Nothing is scored: it is ear training, not a test.
 */
export function ListenPage({ rounds, onNext }: { rounds: readonly ListenRound[]; onNext: () => void }) {
  const j = useJariya();
  const reduce = useReduceMotion();
  const [r, setR] = useState(0);
  const [wrong, setWrong] = useState<readonly number[]>([]);
  const [right, setRight] = useState(false);
  const round = rounds[r];
  useWarm(...rounds.map((x) => x.word.ar));
  const play = () => {
    const clip = clipFor(round?.word.ar);
    if (clip !== null) speak(clip);
  };
  // Each round speaks its word once on arrival; the speaker plays it again.
  useEffect(() => {
    const clip = clipFor(rounds[r]?.word.ar);
    if (clip !== null) speak(clip);
  }, [r, rounds]);
  const feedback = right ? copy.listenRight : wrong.length > 0 ? copy.listenTry : ' ';
  useAnnounce(feedback, `${r}:${wrong.length}`);
  if (!round) return null;
  const last = r === rounds.length - 1;
  const pick = (i: number) => {
    if (right || wrong.includes(i)) return;
    if (i === round.answer) {
      void haptics.success();
      setRight(true);
    } else {
      void haptics.select();
      setWrong([...wrong, i]);
    }
  };
  const next = () => {
    if (last) return onNext();
    setR(r + 1);
    setWrong([]);
    setRight(false);
  };
  return (
    <View testID="chapter-listen" style={styles.gap}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
        {copy.listenOf(r + 1, rounds.length)}
      </Text>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.listenTitle}
      </Text>
      <Pressable
        testID="listen-play"
        accessibilityRole="button"
        accessibilityLabel={copy.listenPlay}
        onPress={() => {
          void haptics.select();
          play();
        }}
        style={({ pressed }) => [
          styles.big,
          { borderColor: j.gold, backgroundColor: pressed ? withAlpha(j.gold, 0.18) : j.bg },
        ]}
      >
        <Icon name="sound" size={40} color={j.goldText} />
      </Pressable>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.center, { color: j.soft }]}>
        {copy.listenPlay}
      </Text>
      <View style={styles.options}>
        {round.options.map((o, i) => {
          const isWrong = wrong.includes(i);
          const isRight = right && i === round.answer;
          return (
            <Pressable
              key={`${r}-${o.ar}`}
              testID={`listen-option-${i}`}
              accessibilityRole="button"
              accessibilityState={{ disabled: isWrong, selected: isRight }}
              onPress={() => pick(i)}
              style={[
                styles.option,
                { borderColor: isRight ? j.gold : j.cardBorder, backgroundColor: isRight ? j.bg : j.card },
                isWrong && styles.faded,
              ]}
            >
              <Text maxFontSizeMultiplier={1.4} style={[styles.optionAr, { color: isRight ? j.goldText : j.ink }]}>
                {o.ar}
              </Text>
              {isRight ? (
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.optionEn, { color: j.soft }]}>
                  <Sounded text={o.en} />
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <Text testID="listen-feedback" accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.center, { color: right ? j.goldText : j.soft }]}>
        {feedback}
      </Text>
      {right ? (
        <Animated.View entering={reduce ? undefined : ZoomIn.duration(240)}>
          <Pressable
            testID="listen-next"
            accessibilityRole="button"
            onPress={next}
            style={({ pressed }) => [styles.filled, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.buttonInk }]}>
              {copy.routePracticeNext}
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  small: { fontSize: 14, lineHeight: 20 },
  center: { textAlign: 'center' },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  big: { alignSelf: 'center', width: 96, height: 96, borderRadius: 48, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  options: { gap: 10 },
  option: { borderWidth: 1.5, borderRadius: 18, paddingVertical: 6, paddingHorizontal: 16, alignItems: 'center', minHeight: 56, justifyContent: 'center' },
  optionAr: { fontFamily: AR, fontSize: 31, lineHeight: arLine(31), writingDirection: 'rtl' },
  optionEn: { fontSize: 14, lineHeight: 20 },
  faded: { opacity: 0.35 },
  filled: { borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
  pressed: { opacity: 0.8 },
  buttonText: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
});
