import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { arabicLineHeight } from '../../theme/arabicLine';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { quranLtr } from '../../ui/quranDirection';
import { learnText } from './learnText';

interface StepSource {
  phase: 'teach' | 'practice' | 'apply';
  index?: number;
  lesson: { teach: readonly unknown[]; practice: readonly unknown[] };
}

/** Where a lesson stands: every word, every question, then the ayah, counted as one run of steps, and which part it is in. */
export function lessonStep(v: StepSource): { now: number; total: number; part: 0 | 1 | 2 } {
  const teach = v.lesson.teach.length;
  const practice = v.lesson.practice.length;
  const total = teach + practice + 1;
  if (v.phase === 'teach') return { now: (v.index ?? 0) + 1, total, part: 0 };
  if (v.phase === 'practice') return { now: teach + (v.index ?? 0) + 1, total, part: 1 };
  return { now: total, total, part: 2 };
}

/** Read at render time, so the names follow the current Interface Language. */
const parts = () => [learnText.lessonPhaseLearn, learnText.lessonPhasePractice, learnText.lessonPhaseRead] as const;

/**
 * The lesson's three parts as the board draws them: Learn, Try, Read, each a short bar with its name under it,
 * filled up to the part in progress. One progress bar to assistive tech (RN, and hosted inside the SwiftUI twin).
 */
export function LessonProgress({ now, total, part }: { now: number; total: number; part: 0 | 1 | 2 }) {
  const j = useJariya();
  return (
    <View
      testID="lesson-parts"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={copy.lessonProgressLabel(now, total)}
      accessibilityValue={{ min: 0, max: total, now }}
      style={styles.parts}
    >
      {parts().map((label, k) => (
        <View key={label} style={styles.part}>
          <View testID={k <= part ? 'lesson-part-on' : 'lesson-part-off'} style={[styles.bar, { backgroundColor: k <= part ? j.accent : j.track }]} />
          <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[styles.partLabel, k === part ? { color: j.ink, fontFamily: 'Inter-SemiBold' } : { color: j.soft }]}
          >
            {label}
          </Text>
        </View>
      ))}
    </View>
  );
}

interface Segment {
  arabic: string;
  gloss: string;
  role: string;
}

/**
 * A taught word's parts as tinted tiles, laid out right to left (pinned, so the Arabic interface does not flip
 * them back). Shared by the React Native screen and, hosted, by its SwiftUI twin.
 */
export function LessonSegments({ segments }: { segments: readonly Segment[] }) {
  const j = useJariya();
  return (
    <View style={styles.segments}>
      {segments.map((seg, i) => (
        <View key={i} testID="lesson-segment" style={[styles.segment, { backgroundColor: j.tintFill }]}>
          <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.segmentArabic, { color: j.tintInk }]}>
            {seg.arabic}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.segmentGloss, { color: j.ink }]}>
            {seg.gloss}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.segmentRole, { color: j.soft }]}>
            {seg.role}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** The gold check at the top of a finished lesson. Decorative: the title under it says the lesson is done. */
export function LessonDoneBadge() {
  const j = useJariya();
  return (
    <View
      testID="lesson-done-badge"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.doneBadge, { backgroundColor: j.goldFaint, borderColor: j.gold }]}
    >
      <Icon name="check" color={j.goldText} size={34} />
    </View>
  );
}

interface AyahWord {
  arabic: string;
  known: boolean;
}

/**
 * The lesson's ayah, word by word, wrapping right to left. A word taught in this lesson has a gold
 * border and says so when read aloud, so the mark never rests on colour alone.
 */
export function LessonAyahWords({
  words,
  selected,
  onSelect,
}: {
  words: readonly AyahWord[];
  selected: number | null;
  onSelect: (index: number) => void;
}) {
  const j = useJariya();
  return (
    <View style={styles.words}>
      {words.map((w, i) => {
        const active = selected === i;
        return (
          <Pressable
            key={i}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={w.known ? `${w.arabic}, ${copy.lessonLearnedHere}` : w.arabic}
            onPress={() => onSelect(i)}
            style={[
              styles.word,
              {
                borderColor: w.known ? j.gold : j.outline,
                borderWidth: w.known ? 2 : 1,
                backgroundColor: active ? j.goldFaint : 'transparent',
              },
            ]}
          >
            <Text {...arabicA11y} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.wordArabic, { color: j.ink }]}>
              {w.arabic}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  parts: { flexDirection: 'row', gap: 6 },
  part: { flex: 1, gap: 6 },
  bar: { height: 6, borderRadius: 3 },
  partLabel: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 15 },
  segments: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  segment: { minWidth: 96, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 10, alignItems: 'center', gap: 2 },
  segmentArabic: { fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: arabicLineHeight(26), writingDirection: 'rtl' },
  segmentGloss: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  segmentRole: { fontFamily: 'Inter-Regular', fontSize: 12 },
  doneBadge: { alignSelf: 'center', width: 72, height: 72, borderRadius: 36, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  words: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  word: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4, minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  wordArabic: { fontFamily: 'AmiriQuran', fontSize: 28, lineHeight: arabicLineHeight(28), writingDirection: 'rtl' },
});
