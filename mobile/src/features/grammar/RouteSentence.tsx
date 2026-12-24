import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';
import { quranLtr } from '../../ui/quranDirection';
import { useReduceMotion } from '../orbits/useSkyMotion';
import { openChapter, waypointById, waypointLabel, type Waypoint } from './route';
import { hasSentence, sentenceAt, sentenceRungs, stopAdds } from './sentence';
import { AR, arLine } from './arabicFace';


/** The stop shown first: the next chapter to do, or the last one when every chapter is done. */
export function useSentenceStop(next: Waypoint | null) {
  const [picked, setPicked] = useState<string | null>(null);
  const rungs = sentenceRungs();
  // Below the level that builds the sentence it starts at its first rung; above it, at its last.
  const mine = next && hasSentence(next.id) ? next : next && next.level < rungs[0].level ? rungs[0] : rungs[rungs.length - 1];
  const stop = (picked ? waypointById(picked) : null) ?? mine;
  const pick = (id: string) => {
    if (id === stop.id) return;
    void haptics.select();
    setPicked(id);
  };
  return { stop, pick };
}

/** A stop's spoken name: "Lesson 4A, adds to your sentence". */
export const stopLabel = (w: Waypoint) =>
  `${copy.grammarRouteLesson(waypointLabel(w))}${stopAdds(w.id) ? `, ${copy.grammarSentenceAdds}` : ''}`;

/**
 * The sentence at one stop, drawn by React Native (it also sits in the SwiftUI screen's host).
 * Words that chapter brought sit on gold. Teaching Arabic, not Quran: the Arabic UI font.
 */
export function SentenceLine({ waypointId, size: fixed }: { waypointId: string; size?: number }) {
  const j = useJariya();
  const reduce = useReduceMotion();
  const s = sentenceAt(waypointId);
  const size = fixed ?? (s.parts.reduce((n, p) => n + p.ar.length, 0) > 30 ? 32 : 40);
  return (
    <View testID="route-sentence" style={styles.sentence} accessible accessibilityLabel={s.english}>
      {s.parts.map((p, i) => (
        <Animated.View
          key={`${s.from}-${i}`}
          entering={reduce || !p.fresh ? undefined : FadeInDown.delay(i * 90).springify()}
          style={[styles.chip, p.fresh && { backgroundColor: j.bg, borderColor: j.gold }]}
        >
          <Text
            testID={p.fresh ? 'sentence-fresh' : 'sentence-part'}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={{ fontFamily: AR, fontSize: size, lineHeight: arLine(size), color: j.ink }}
          >
            {p.ar}
          </Text>
        </Animated.View>
      ))}
    </View>
  );
}

/** The growing sentence in React Native: the sentence, its meaning, a row of stops and a way in. */
export function RouteSentenceCard({ next }: { next: Waypoint | null }) {
  const j = useJariya();
  const { stop, pick } = useSentenceStop(next);
  const s = sentenceAt(stop.id);
  const from = waypointById(s.from);
  return (
    <Card style={styles.card} testID="route-sentence-card">
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.grammarSentenceTitle}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
        {copy.grammarSentenceHint}
      </Text>
      <SentenceLine waypointId={stop.id} />
      <Text
        testID="route-sentence-english"
        accessibilityLiveRegion="polite"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.english, { color: j.ink }]}
      >
        {s.english}
      </Text>
      {from ? (
        <Text testID="route-sentence-added" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, styles.center, { color: j.goldText }]}>
          {copy.grammarSentenceAdded} · {copy.grammarRouteLesson(waypointLabel(from))}: {s.added}
        </Text>
      ) : null}
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.soft }]}>
        {copy.grammarSentenceStops}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stops}>
        {sentenceRungs().map((w) => {
          const on = w.id === stop.id;
          const adds = stopAdds(w.id);
          return (
            <Pressable
              key={w.id}
              testID={`stop-${w.id}`}
              accessibilityRole="button"
              accessibilityLabel={stopLabel(w)}
              accessibilityState={{ selected: on }}
              onPress={() => pick(w.id)}
              hitSlop={4}
              style={[
                styles.stop,
                { borderColor: adds ? j.gold : j.cardBorder, borderWidth: on ? 3 : adds ? 2 : 1 },
                on && { backgroundColor: withAlpha(j.gold, 0.3) },
              ]}
            >
              <Text maxFontSizeMultiplier={1.2} style={[styles.stopText, { color: j.ink }]}>
                {waypointLabel(w)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Pressable
        testID="route-sentence-open"
        accessibilityRole="button"
        accessibilityLabel={`${copy.grammarRouteLesson(waypointLabel(stop))}: ${stop.point}`}
        onPress={() => openChapter(stop)}
        style={({ pressed }) => [styles.open, { backgroundColor: j.tintFill }, pressed && styles.pressed]}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.openLesson, { color: j.tintInk }]}>
          {copy.grammarRouteLesson(waypointLabel(stop))}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.openPoint, { color: j.ink }]}>
          {stop.point}
        </Text>
      </Pressable>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tag, { color: j.soft }]}>
        {copy.chapterNotQuran}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 16, paddingVertical: 16, borderRadius: 24, gap: 10 },
  title: { fontFamily: font.display, fontSize: 18, lineHeight: 24 },
  small: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  center: { textAlign: 'center' },
  sentence: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  chip: { borderRadius: 12, borderWidth: 1.5, borderColor: 'transparent', paddingHorizontal: 6 },
  english: { fontFamily: font.display, fontSize: 18, lineHeight: 24, textAlign: 'center' },
  label: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18, marginTop: 4 },
  stops: { gap: 8, paddingVertical: 4 },
  stop: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  stopText: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 17 },
  open: { minHeight: 56, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10, justifyContent: 'center' },
  openLesson: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18 },
  openPoint: { fontFamily: font.display, fontSize: 16, lineHeight: 22 },
  tag: { fontFamily: font.ui, fontSize: 12, lineHeight: 17, textAlign: 'center' },
  pressed: { opacity: 0.85 },
});
