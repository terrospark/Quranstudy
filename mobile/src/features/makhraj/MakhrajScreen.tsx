import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { copy } from '../../copy';
import { arabicLineHeight } from '../../theme/arabicLine';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';
import { Column } from '../../ui/primitives/Column';
import { RoundBack, leaveGrammar } from '../grammar/grammarNav';
import { useReduceMotion } from '../orbits/useSkyMotion';
import { LETTERS, lettersAt, placeOf } from './makharij';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Teaching Arabic, typed: single letters, never Quran text. */
const AR = 'NotoKufiArabic-Regular';
const W = 350;
const H = 330;

/** A side view of the head, lips on the left, throat on the right. */
const HEAD =
  'M 120 18 C 200 4 300 24 318 96 C 330 140 312 176 296 196 L 300 320 ' +
  'M 30 120 C 34 104 46 96 60 98 C 64 74 80 58 104 52';
const PALATE = 'M 60 104 C 110 84 170 82 220 96 C 244 104 258 120 262 150';
const TONGUE = 'M 66 146 C 100 128 150 118 200 122 C 236 126 254 150 258 196';
const JAW = 'M 30 128 C 36 150 52 160 70 160 C 140 170 200 190 240 240 L 250 320';
const THROAT = 'M 262 150 L 266 320';

/** Where each letter lives (ADR 0017): tap a letter, a gold dot moves to where it is made. */
export function MakhrajScreen() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const [letter, setLetter] = useState('ق');
  const place = placeOf(letter) ?? placeOf('ا')!;
  const x = useSharedValue(place.x);
  const y = useSharedValue(place.y);

  useEffect(() => {
    const t = { duration: reduce ? 0 : 650, easing: Easing.inOut(Easing.cubic) };
    x.value = withTiming(place.x, t);
    y.value = withTiming(place.y, t);
  }, [place.x, place.y, reduce, x, y]);

  const dot = useAnimatedProps(() => ({ cx: x.value, cy: y.value }));
  const halo = useAnimatedProps(() => ({ cx: x.value, cy: y.value }));
  const siblings = lettersAt(place.id).filter((l) => l !== letter);

  return (
    <View style={[styles.screen, { backgroundColor: j.bg }]} testID="makhraj">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 }}>
        <Column wide style={styles.content}>
          <RoundBack onPress={leaveGrammar} />
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {copy.makhrajTitle}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
            {copy.makhrajIntro}
          </Text>

          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={copy.makhrajMapLabel(letter, place.name)}
            style={[styles.map, { backgroundColor: j.card, borderColor: j.cardBorder }]}
          >
            <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
              <Path d={HEAD} stroke={j.soft} strokeWidth={2} fill="none" strokeLinecap="round" />
              <Path d={PALATE} stroke={j.ink} strokeWidth={2} fill="none" strokeLinecap="round" />
              <Path d={TONGUE} stroke={j.accent} strokeWidth={3} fill="none" strokeLinecap="round" opacity={0.7} />
              <Path d={JAW} stroke={j.soft} strokeWidth={2} fill="none" strokeLinecap="round" />
              <Path d={THROAT} stroke={j.ink} strokeWidth={2} fill="none" strokeLinecap="round" />
              <AnimatedCircle animatedProps={halo} r={18} fill={j.gold} opacity={0.25} />
              <AnimatedCircle animatedProps={dot} r={8} fill={j.gold} stroke={j.ink} strokeWidth={1.5} />
            </Svg>
          </View>

          <Card style={styles.card}>
            <View style={styles.placeRow}>
              <Text style={[styles.big, { color: j.ink }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                {letter}
              </Text>
              <View style={styles.grow}>
                <Text testID="makhraj-place" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.place, { color: j.ink }]}>
                  {place.name}
                </Text>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
                  {place.how}
                </Text>
              </View>
            </View>
            {siblings.length > 0 ? (
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
                {copy.makhrajAlsoHere}: <Text style={[styles.inlineAr, { color: j.ink }]}>{siblings.join('  ')}</Text>
              </Text>
            ) : null}
          </Card>

          <View style={styles.grid}>
            {LETTERS.map((l) => {
              const on = l.letter === letter;
              return (
                <Pressable
                  key={l.letter}
                  testID={`makhraj-letter-${l.letter}`}
                  accessibilityRole="button"
                  accessibilityLabel={l.name}
                  accessibilityState={{ selected: on }}
                  onPress={() => setLetter(l.letter)}
                  style={({ pressed }) => [
                    styles.key,
                    { borderColor: on ? j.gold : j.cardBorder, backgroundColor: on ? j.gold : j.card },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text maxFontSizeMultiplier={1.4} style={[styles.keyText, { color: on ? j.bg : j.ink }]}>
                    {l.letter}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Column>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 16 },
  title: { fontFamily: font.display, fontSize: 26, lineHeight: 32 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  map: { width: '100%', aspectRatio: W / H, borderRadius: 24, borderWidth: 1, overflow: 'hidden' },
  card: { padding: 16, gap: 10, borderRadius: 24 },
  placeRow: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  big: { fontFamily: AR, fontSize: 40, lineHeight: arabicLineHeight(40), minWidth: 48, textAlign: 'center' },
  place: { fontFamily: font.display, fontSize: 18, lineHeight: 24 },
  small: { fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  inlineAr: { fontFamily: AR, fontSize: 18 },
  grow: { flex: 1, minWidth: 0 },
  grid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  key: { width: 52, height: 52, borderRadius: 26, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontFamily: AR, fontSize: 22, lineHeight: arabicLineHeight(22) },
  pressed: { opacity: 0.85 },
});
