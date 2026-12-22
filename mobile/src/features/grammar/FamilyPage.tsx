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
import type { WordFamily } from './family';
import { speak } from './speak';
import { useWarm } from './Speak';
import { clipFor } from './voice';

/**
 * The words of one root side by side (ADR 0029). A meaning is asked and the Learner finds the word
 * that says it. Another pick is answered with what that word does say, so two shapes are compared;
 * nothing is marked or counted. A word found keeps its meaning and what its shape adds.
 */
export function FamilyPage({ family, onNext }: { family: WordFamily; onNext: () => void }) {
  const j = useJariya();
  const [found, setFound] = useState(0);
  const [other, setOther] = useState<number | null>(null);
  useWarm(...family.words.map((w) => w.ar));
  const asked = family.asks[found];
  const whole = found >= family.asks.length;
  const home = family.asks.slice(0, found);

  const reply = other === null ? ' ' : `${copy.familyOther(family.words[other].en)} ${family.words[other].note}`;
  const ask = whole ? copy.familyWhole : copy.familyAsk(family.words[asked].en);
  useAnnounce(other === null ? ask : reply, `${found}:${other}`);

  const pick = (i: number) => {
    const clip = clipFor(family.words[i].ar);
    if (clip !== null) speak(clip);
    if (home.includes(i)) return;
    if (i !== asked) {
      void haptics.select();
      setOther(i);
      return;
    }
    void haptics.success();
    setOther(null);
    setFound(found + 1);
  };

  return (
    <View testID="chapter-family" style={styles.gap}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.familyTitle}
      </Text>
      <Text testID="family-root" maxFontSizeMultiplier={1.4} style={[styles.root, { color: j.goldText }]}>
        {family.root}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.centre, { color: j.soft }]}>
        {copy.familyHint(family.sense)}
      </Text>
      <Text
        testID="family-ask"
        accessibilityLiveRegion="polite"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.ask, styles.centre, { color: whole ? j.goldText : j.ink }]}
      >
        {ask}
      </Text>
      <View style={styles.tiles}>
        {family.words.map((w, i) => {
          const mine = home.includes(i);
          return (
            <Pressable
              key={w.ar}
              testID={`family-word-${i}`}
              accessibilityRole="button"
              accessibilityLabel={mine ? `${w.ar}. ${w.en}. ${w.note}` : w.ar}
              onPress={() => pick(i)}
              style={({ pressed }) => [
                styles.tile,
                { borderColor: mine ? j.gold : j.cardBorder, backgroundColor: mine ? withAlpha(j.gold, 0.1) : j.bg },
                pressed && styles.keyDown,
              ]}
            >
              <Text maxFontSizeMultiplier={1.4} style={[styles.word, { color: j.ink }]}>
                {w.ar}
              </Text>
              {mine ? (
                <>
                  <Text testID={`family-meaning-${i}`} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.meaning, styles.centre, { color: j.ink }]}>
                    {w.en}
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.centre, { color: j.soft }]}>
                    {w.note}
                  </Text>
                </>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <Text
        testID="family-other"
        accessibilityLiveRegion="polite"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.body, styles.centre, { color: j.soft }]}
      >
        {reply}
      </Text>
      {whole ? (
        <Pressable
          testID="family-next"
          accessibilityRole="button"
          onPress={onNext}
          style={({ pressed }) => [styles.filled, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: j.buttonInk }]}>
            {copy.routePracticeNext}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 14 },
  title: { fontFamily: font.display, fontSize: 20, lineHeight: 26 },
  root: { fontFamily: AR, fontSize: 40, lineHeight: arLine(40), textAlign: 'center', writingDirection: 'rtl' },
  ask: { fontFamily: font.uiSemiBold, fontSize: 17, lineHeight: 24 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  meaning: { fontFamily: font.uiSemiBold, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  centre: { textAlign: 'center' },
  tiles: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexGrow: 1,
    flexBasis: 130,
    minHeight: 88,
    borderWidth: 1.5,
    borderBottomWidth: 4,
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  word: { fontFamily: AR, fontSize: 31, lineHeight: arLine(31), textAlign: 'center', writingDirection: 'rtl' },
  filled: { minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  buttonText: { fontFamily: font.uiSemiBold, fontSize: 16, lineHeight: 22 },
  keyDown: { opacity: 0.85, transform: [{ translateY: 2 }] },
  pressed: { opacity: 0.85 },
});
