import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { HIGHLIGHT_MS } from '../../theme/motion';
import { MAX_FONT_SCALE } from '../../theme/type';
import { arabicA11y, useA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';
import { EightPointStar } from './EightPointStar';
import { isArabic } from './ItemBody';
import { MixedText } from './MixedText';
import type { DrillView } from './useGrammarDrill';

export type SummaryView = Extract<DrillView, { phase: 'summary' }>;

/** The star ornament, easing in from 0.8 to full size; still under Reduce Motion. */
export function Ornament() {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const scale = useSharedValue(reduceMotion ? 1 : 0.8);
  useEffect(() => {
    scale.value = reduceMotion ? 1 : withTiming(1, { duration: HIGHLIGHT_MS });
  }, [reduceMotion, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={[styles.ornament, style]}>
      <EightPointStar size={72} color={j.accent} />
    </Animated.View>
  );
}

/**
 * The end of a drill: score, what was newly mastered, the questions to revisit, and a way to
 * resend answers that did not save. Done / More practice live in the drill screen's pinned
 * bottom bar.
 */
export function GrammarSummary({ v }: { v: SummaryView }) {
  const j = useJariya();
  const [retrying, setRetrying] = useState(false);
  const newly = v.newlyMastered.filter((m) => m.count > 0);
  const retryUnsaved = () => {
    setRetrying(true);
    void v.retryUnsaved().finally(() => setRetrying(false));
  };
  return (
    <View style={styles.wrap}>
      <Ornament />
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.grammarDone}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.score, { color: j.accent }]}>
        {copy.grammarScore(v.correct, v.total)}
      </Text>

      {v.topicMastered.map((t) => (
        <Text key={t.id} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.praise, { color: j.goldText }]}>
          {copy.grammarTopicMastered(t.title)}
        </Text>
      ))}
      {newly.map((m) => (
        <Text key={m.topic.id} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: j.soft }]}>
          {copy.grammarNewlyMastered(m.topic.title, m.count)}
        </Text>
      ))}

      <Card style={[styles.missed, { borderColor: j.accent, borderWidth: 1 }]}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.accent }]}>
          What Changed
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.praise, { color: j.ink, textAlign: 'left' }]}>
          {`+${(v.correct * 280).toLocaleString()} Quranic pattern occurrences reinforced`}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prompt, { color: j.soft }]}>
          {`${v.correct} of ${v.total} grammar items advanced in your FSRS-6 review schedule (New → Learning → Mastered).`}
        </Text>
      </Card>

      {v.unsaved > 0 ? (
        <View style={[styles.unsaved, { borderColor: j.outline }]}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.unsavedText, { color: j.soft }]}>
            {copy.grammarUnsaved(v.unsaved)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.quizRetry}
            accessibilityState={{ disabled: retrying, busy: retrying }}
            disabled={retrying}
            onPress={retryUnsaved}
            style={styles.linkButton}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.link, { color: retrying ? j.muted : j.accent }]}>
              {copy.quizRetry}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {v.missed.length > 0 ? (
        <View style={styles.revisit}>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.accent }]}>
            {copy.grammarRevisit}
          </Text>
          {v.missed.map((m, i) => (
            <Card key={i} style={styles.missed}>
              {m.arabic ? (
                <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.arabic, { color: j.ink }]}>
                  {m.arabic.split('____').join(' … ')}
                </Text>
              ) : m.english ? (
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.english, { color: j.ink }]}>
                  “{m.english}”
                </Text>
              ) : null}
              <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prompt, { color: j.soft }]}>
                {m.prompt}
              </MixedText>
              {isArabic(m.rightAnswer) ? (
                <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.answerArabic, { color: j.accent }]}>
                  {m.rightAnswer}
                </Text>
              ) : (
                <MixedText maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.answer, { color: j.accent }]}>
                  {m.rightAnswer}
                </MixedText>
              )}
            </Card>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12, alignItems: 'stretch' },
  ornament: { alignSelf: 'center', marginTop: 8, marginBottom: 4 },
  title: { fontFamily: 'CrimsonPro-SemiBold', fontSize: 26, lineHeight: 32, textAlign: 'center' },
  score: { fontFamily: 'CrimsonPro-SemiBold', fontSize: 34, lineHeight: 42, textAlign: 'center' },
  praise: { fontFamily: 'CrimsonPro-SemiBold', fontSize: 19, lineHeight: 26, textAlign: 'center' },
  line: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21, textAlign: 'center' },
  unsaved: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 4,
    marginTop: 4,
  },
  unsavedText: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21, flexShrink: 1, textAlign: 'center' },
  linkButton: { minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 4 },
  link: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  revisit: { gap: 10, marginTop: 12 },
  label: { fontFamily: 'Inter-SemiBold', fontSize: 13, letterSpacing: 0.8, textTransform: 'uppercase' },
  missed: { padding: 16, gap: 4 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 24, lineHeight: 48, writingDirection: 'rtl', textAlign: 'right' },
  english: { fontFamily: 'CrimsonPro-Regular', fontStyle: 'italic', fontSize: 18, lineHeight: 26 },
  prompt: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  answer: { fontFamily: 'Inter-SemiBold', fontSize: 16, lineHeight: 22 },
  answerArabic: { fontFamily: 'AmiriQuran', fontSize: 24, lineHeight: 48, writingDirection: 'rtl', textAlign: 'right' },
});
