import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../copy';
import { arabicLineHeight } from '../../theme/arabicLine';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';
import { Column } from '../../ui/primitives/Column';
import { RoundBack, leaveGrammar } from '../grammar/grammarNav';
import { useReduceMotion } from '../orbits/useSkyMotion';
import { MOULDS, ROOTS, pour } from './moulds';

/** Teaching Arabic, typed (ADR 0017): roots and patterns, never Quran text. */
const AR = 'NotoKufiArabic-Regular';

/** Pour a root into a mould (ADR 0017): pick a root and a mould, the root letters drop into the gold sockets. */
export function MouldScreen() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const [r, setR] = useState(0);
  const [m, setM] = useState(0);
  const root = ROOTS[r]!;
  const mould = MOULDS[m]!;
  const poured = pour(root, mould);

  return (
    <View style={[styles.screen, { backgroundColor: j.bg }]} testID="mould">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 }}>
        <Column wide style={styles.content}>
          <RoundBack onPress={leaveGrammar} />
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {copy.mouldTitle}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
            {copy.mouldIntro}
          </Text>

          <Card style={styles.card}>
            <View
              key={`${r}-${m}`}
              style={styles.sockets}
              accessible
              accessibilityLabel={`${poured.word}, ${poured.meaning}`}
              testID="mould-word"
            >
              {poured.slots.map((s, i) => (
                <Animated.View
                  key={i}
                  entering={reduce || !s.root ? undefined : FadeInUp.delay(i * 90).duration(380)}
                  style={[
                    styles.socket,
                    s.root
                      ? { backgroundColor: j.goldFaint, borderColor: j.gold }
                      : { backgroundColor: j.track, borderColor: j.cardBorder },
                  ]}
                >
                  <Text maxFontSizeMultiplier={1.4} style={[styles.socketText, { color: j.ink }]}>
                    {s.text}
                  </Text>
                </Animated.View>
              ))}
            </View>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.word, { color: j.ink }]}>
              {poured.word}
            </Text>
            <Text testID="mould-meaning" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.meaning, { color: j.ink }]}>
              {poured.meaning}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
              {mould.rule} {copy.mouldSockets}
            </Text>
          </Card>

          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.section, { color: j.ink }]}>
            {copy.mouldRoot}
          </Text>
          <View style={styles.chips}>
            {ROOTS.map((x, i) => (
              <Chip
                key={x.en}
                testID={`mould-root-${i}`}
                on={i === r}
                ar={x.letters.join(' ')}
                en={x.en}
                onPress={() => setR(i)}
              />
            ))}
          </View>

          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.section, { color: j.ink }]}>
            {copy.mouldMould}
          </Text>
          <View style={styles.chips}>
            {MOULDS.map((x, i) => (
              <Chip key={x.id} testID={`mould-mould-${x.id}`} on={i === m} ar={x.pattern} en={x.en} onPress={() => setM(i)} />
            ))}
          </View>

          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
            {copy.mouldNotQuran}
          </Text>
        </Column>
      </ScrollView>
    </View>
  );
}

function Chip({ on, ar, en, onPress, testID }: { on: boolean; ar: string; en: string; onPress: () => void; testID: string }) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${ar}, ${en}`}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { borderColor: on ? j.gold : j.cardBorder, backgroundColor: on ? j.gold : j.card },
        pressed && styles.pressed,
      ]}
    >
      <Text maxFontSizeMultiplier={1.4} style={[styles.chipAr, { color: on ? j.bg : j.ink }]}>
        {ar}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chipEn, { color: on ? j.bg : j.soft }]}>
        {en}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 14 },
  title: { fontFamily: font.display, fontSize: 26, lineHeight: 32 },
  section: { fontFamily: font.display, fontSize: 18, lineHeight: 24, marginTop: 4 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  card: { padding: 18, gap: 10, borderRadius: 24, alignItems: 'center' },
  sockets: { flexDirection: 'row-reverse', gap: 6, justifyContent: 'center' },
  socket: { minWidth: 46, height: 58, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  socketText: { fontFamily: AR, fontSize: 24, lineHeight: arabicLineHeight(24) },
  word: { fontFamily: AR, fontSize: 36, lineHeight: arabicLineHeight(36), writingDirection: 'rtl' },
  meaning: { fontFamily: font.display, fontSize: 18, lineHeight: 24, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 56, minWidth: 96, borderRadius: 20, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  chipAr: { fontFamily: AR, fontSize: 20, lineHeight: arabicLineHeight(20) },
  chipEn: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  pressed: { opacity: 0.85 },
});
