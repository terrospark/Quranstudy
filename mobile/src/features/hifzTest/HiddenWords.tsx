import { Pressable, StyleSheet, Text, View } from 'react-native';
import { copy } from '../../copy';
import { arabicLineHeight } from '../../theme/arabicLine';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { arabicA11y } from '../../ui/a11y';
import { quranLtr } from '../../ui/quranDirection';
import type { TestState } from './hifzTest';

const WORD_SIZE = 28;
const FAINT_OPACITY = 0.3;

export type HiddenWordsProps = {
  state: TestState;
  /** Indexes revealed by "start from": plain shown text that cannot be marked missed. */
  untested: ReadonlySet<number>;
  /** A hidden word starts the test from it (timed mode); a revealed word toggles missed. */
  onPressWord: (index: number) => void;
  pressHiddenToStart: boolean;
};

/**
 * The passage being tested, right to left, one card per ayah closed by its number in a gold
 * ring (as Recite draws it). A hidden word is a tinted box with no Arabic behind it, not even in
 * its accessibility label; the next to reveal also has a gold outline (in ayah unit, every hidden
 * word of the cursor's ayah). A hint is the whole word at low opacity. Text is shown exactly as
 * the API sent it.
 */
export function HiddenWords({ state, untested, onPressWord, pressHiddenToStart }: HiddenWordsProps) {
  const j = useJariya();
  const height = arabicLineHeight(WORD_SIZE);
  const { words, marks, help, cursor, unit, complete } = state;
  const nextAyah = !complete && unit === 'ayah' ? words[cursor]?.ayah : undefined;
  const ayat: { ayah: number; words: { i: number }[] }[] = [];
  words.forEach((word, i) => {
    const last = ayat[ayat.length - 1];
    if (last && last.ayah === word.ayah) last.words.push({ i });
    else ayat.push({ ayah: word.ayah, words: [{ i }] });
  });
  return (
    <View style={styles.ayat}>
      {ayat.map((a) => (
        <View
          key={a.ayah}
          testID={`hifz-test-ayah-${a.ayah}`}
          style={[styles.ayahCard, { backgroundColor: j.card, borderColor: j.outline }]}
        >
          <View style={styles.words}>
            {a.words.map(({ i }) => {
              const word = words[i];
              const mark = marks[i];
              if (mark === 'hidden' && !untested.has(i)) {
                const next = !complete && (i === cursor || word.ayah === nextAyah);
                const box = (
                  <View
                    accessible={!pressHiddenToStart}
                    accessibilityLabel={pressHiddenToStart ? undefined : copy.hifzTestHiddenWord(i + 1)}
                    style={[
                      styles.blankBox,
                      { height: height - 16, backgroundColor: j.tintFill },
                      next && { borderWidth: 2, borderColor: j.gold },
                    ]}
                  />
                );
                if (!pressHiddenToStart) return <View key={word.key}>{box}</View>;
                return (
                  <Pressable
                    key={word.key}
                    accessibilityRole="button"
                    accessibilityLabel={copy.hifzTestHiddenWord(i + 1)}
                    accessibilityHint={copy.hifzTestStartHere}
                    onPress={() => onPressWord(i)}
                  >
                    {box}
                  </Pressable>
                );
              }
              const missed = mark === 'missed';
              const helped = help[i] > 0 && !untested.has(i);
              const faint = mark === 'faint';
              const accessibilityLabel = missed
                ? helped
                  ? `${copy.hifzTestMissedWord(word.text)}, ${copy.reciteHelpedWord}`
                  : copy.hifzTestMissedWord(word.text)
                : helped
                  ? `${word.text}, ${copy.reciteHelpedWord}`
                  : undefined;
              const content = (
                <View style={[styles.word, (missed || helped) && { borderBottomWidth: 2, borderStyle: 'dotted', borderBottomColor: j.goldText }]}>
                  <Text
                    {...arabicA11y}
                    accessibilityLabel={accessibilityLabel}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[
                      styles.arabic,
                      { color: missed ? j.goldText : j.ink, lineHeight: height },
                      faint && { opacity: FAINT_OPACITY },
                    ]}
                  >
                    {word.text}
                  </Text>
                </View>
              );
              // Only revealed, tested words can be marked missed (selected = marked); faint and earlier-shown words are not buttons.
              if (faint || untested.has(i)) return <View key={word.key}>{content}</View>;
              return (
                <Pressable
                  key={word.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: missed }}
                  accessibilityHint={copy.hifzTestToggleMissedHint}
                  onPress={() => onPressWord(i)}
                >
                  {content}
                </Pressable>
              );
            })}
            <View
              testID={`hifz-test-ayah-number-${a.ayah}`}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[styles.ayahNumber, { borderColor: j.gold }]}
            >
              <Text maxFontSizeMultiplier={1.3} style={[styles.ayahNumberText, { color: j.tintInk }]}>
                {a.ayah}
              </Text>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  ayat: { gap: 12 },
  ayahCard: { borderRadius: 24, borderWidth: 1, paddingTop: 10, paddingBottom: 14, paddingHorizontal: 12 },
  words: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 8 },
  word: { paddingHorizontal: 8 },
  arabic: { fontFamily: 'AmiriQuran', fontSize: WORD_SIZE, writingDirection: 'rtl', textAlign: 'center' },
  blankBox: { width: 64, borderRadius: 14 },
  ayahNumber: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  ayahNumberText: { fontFamily: 'Inter-SemiBold', fontSize: 13, lineHeight: 16 },
});
