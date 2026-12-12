import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { arabicLineHeight } from '../../theme/arabicLine';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';
import { useReduceMotion } from '../orbits/useSkyMotion';
import { ENDING_BEFORE, endingFor, type BeforeId } from './ending';

const TRACK = 132;
const LINE = 64;
const BEAD = 30;
/** Bead top for each place: resting on the line, or hanging below it. */
const TOP = { above: LINE - BEAD - 2, below: LINE + 4 } as const;
/** The second bead (the -n) sits beyond the first, away from the line. */
const TWIN = { above: -BEAD + 6, below: BEAD - 6 } as const;

/**
 * "Watch the ending fall" (ADR 0017): a word's last vowel as a coloured bead. Gold above the line
 * is -u, teal below it is -i, two beads are the -n. Choose what comes before the word and whether
 * it has al-, and the bead moves. Teaching Arabic, not Quran: set in the Arabic UI font.
 */
export function EndingFall() {
  const j = useJariya();
  const reduce = useReduceMotion();
  const [before, setBefore] = useState<BeforeId>('none');
  const [known, setKnown] = useState(true);
  const e = endingFor({ before, known });
  const colour = e.place === 'above' ? j.gold : j.teal;

  const y = useSharedValue<number>(TOP[e.place]);
  const twinY = useSharedValue<number>(TOP[e.place] + TWIN[e.place]);
  const twinO = useSharedValue(e.marks === 2 ? 1 : 0);
  useEffect(() => {
    const to = TOP[e.place];
    const twinTo = to + TWIN[e.place];
    const o = e.marks === 2 ? 1 : 0;
    if (reduce) {
      y.value = to;
      twinY.value = twinTo;
      twinO.value = o;
      return;
    }
    y.value = withSpring(to, { damping: 9, stiffness: 140 });
    twinY.value = withSpring(twinTo, { damping: 11, stiffness: 120 });
    twinO.value = withTiming(o, { duration: 250 });
  }, [e.place, e.marks, reduce, y, twinY, twinO]);
  const beadStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const twinStyle = useAnimatedStyle(() => ({ opacity: twinO.value, transform: [{ translateY: twinY.value }] }));

  const pickBefore = (id: BeforeId) => {
    if (id !== before) void haptics.select();
    setBefore(id);
  };
  const beadLabel = `${e.marks === 2 ? 'Two marks' : 'One mark'} ${e.place} the line: ends in -${e.sound}`;

  return (
    <Card style={styles.card} testID="ending-fall">
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.section, { color: j.ink }]}>
        {copy.endingFallTitle}
      </Text>
      <View style={styles.stage}>
        <Text
          testID="ending-before-word"
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[styles.before, { color: j.soft, opacity: e.before ? 1 : 0 }]}
        >
          {e.before}
        </Text>
        <Text testID="ending-word" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.word, { color: j.ink }]}>
          {e.word}
        </Text>
        <View testID="ending-beads" accessible accessibilityLabel={beadLabel} style={styles.track}>
          <View style={[styles.line, { backgroundColor: j.ink }]} />
          <Animated.View style={[styles.bead, { backgroundColor: colour, borderColor: j.card }, twinStyle]} />
          <Animated.View style={[styles.bead, { backgroundColor: colour, borderColor: j.card }, beadStyle]} />
        </View>
      </View>
      <Text testID="ending-english" accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.english, { color: j.ink }]}>
        {e.english}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, styles.center, { color: j.soft }]}>
        {e.why}
      </Text>

      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.soft }]}>
        {copy.endingFallBefore}
      </Text>
      <View style={styles.row}>
        {ENDING_BEFORE.map((b) => {
          const on = b.id === before;
          return (
            <Pressable
              key={b.id}
              testID={`ending-before-${b.id}`}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={b.en}
              onPress={() => pickBefore(b.id)}
              style={({ pressed }) => [
                styles.choice,
                { borderColor: j.teal, borderWidth: on ? 3 : 1.5, backgroundColor: on ? withAlpha(j.teal, 0.22) : 'transparent' },
                pressed && styles.pressed,
              ]}
            >
              {b.ar ? (
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.choiceAr, { color: j.ink }]}>
                  {b.ar}
                </Text>
              ) : null}
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.choiceEn, { color: j.ink }]}>
                {b.en}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.soft }]}>
        {copy.endingFallKnown}
      </Text>
      <View style={styles.row}>
        {[false, true].map((k) => {
          const on = k === known;
          const label = endingFor({ before: 'none', known: k }).english;
          return (
            <Pressable
              key={String(k)}
              testID={`ending-known-${k}`}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setKnown(k)}
              style={({ pressed }) => [
                styles.choice,
                styles.pill,
                { borderColor: j.gold, borderWidth: on ? 3 : 1.5, backgroundColor: on ? withAlpha(j.gold, 0.22) : 'transparent' },
                pressed && styles.pressed,
              ]}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.choiceEn, { color: j.ink }]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tag, { color: j.soft }]}>
        {copy.endingFallKey}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tag, { color: j.soft }]}>
        {copy.chapterNotQuran}
      </Text>
    </Card>
  );
}

const AR = 'NotoKufiArabic-Regular';
const styles = StyleSheet.create({
  card: { paddingHorizontal: 16, paddingVertical: 16, borderRadius: 24, gap: 10 },
  section: { fontFamily: font.display, fontSize: 18, lineHeight: 24 },
  stage: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 12, minHeight: TRACK + 8 },
  before: { fontFamily: AR, fontSize: 24, lineHeight: arabicLineHeight(24) },
  word: { fontFamily: AR, fontSize: 36, lineHeight: arabicLineHeight(36) },
  track: { width: BEAD + 6, height: TRACK },
  line: { position: 'absolute', left: 0, right: 0, top: LINE, height: 3, borderRadius: 2 },
  bead: { position: 'absolute', left: 3, top: 0, width: BEAD, height: BEAD, borderRadius: BEAD / 2, borderWidth: 2 },
  english: { fontFamily: font.display, fontSize: 20, lineHeight: 26, textAlign: 'center' },
  body: { fontFamily: font.ui, fontSize: 15, lineHeight: 22 },
  center: { textAlign: 'center' },
  label: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18, marginTop: 4 },
  row: { flexDirection: 'row', gap: 8 },
  choice: { flex: 1, minHeight: 52, borderRadius: 16, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  pill: { borderRadius: 26 },
  choiceAr: { fontFamily: AR, fontSize: 18, lineHeight: arabicLineHeight(18) },
  choiceEn: { fontFamily: font.uiSemiBold, fontSize: 14, lineHeight: 19 },
  tag: { fontFamily: font.ui, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  pressed: { opacity: 0.85 },
});
