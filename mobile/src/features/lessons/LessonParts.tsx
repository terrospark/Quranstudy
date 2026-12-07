import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { arabicLineHeight } from '../../theme/arabicLine';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { quranLtr } from '../../ui/quranDirection';

interface StepSource {
  phase: 'teach' | 'practice' | 'apply';
  index?: number;
  lesson: { teach: readonly unknown[]; practice: readonly unknown[] };
}

/** Where a lesson stands: every word, every question, then the ayah, counted as one run of steps. */
export function lessonStep(v: StepSource): { now: number; total: number } {
  const teach = v.lesson.teach.length;
  const practice = v.lesson.practice.length;
  const total = teach + practice + 1;
  if (v.phase === 'teach') return { now: (v.index ?? 0) + 1, total };
  if (v.phase === 'practice') return { now: teach + (v.index ?? 0) + 1, total };
  return { now: total, total };
}

/** One bar for the whole lesson (RN, and hosted inside the SwiftUI twin). */
export function LessonProgress({ now, total }: { now: number; total: number }) {
  const j = useJariya();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={copy.lessonProgressLabel(now, total)}
      accessibilityValue={{ min: 0, max: total, now }}
      style={[styles.track, { backgroundColor: j.track }]}
    >
      <View style={[styles.fill, { backgroundColor: j.gold, width: `${Math.min(100, (now / Math.max(1, total)) * 100)}%` }]} />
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
  track: { height: 4, borderRadius: 2, overflow: 'hidden', marginHorizontal: 20, marginBottom: 8 },
  fill: { height: 4, borderRadius: 2 },
  words: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  word: { borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4, minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  wordArabic: { fontFamily: 'AmiriQuran', fontSize: 28, lineHeight: arabicLineHeight(28), writingDirection: 'rtl' },
});
