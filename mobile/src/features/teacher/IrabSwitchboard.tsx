import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { ArabicLabMinimalPair, IrabSwitchboardTask } from '../../api/teacher';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';

interface QuranModeProps {
  task: IrabSwitchboardTask;
  words: ReadonlyArray<{ position: number; arabic: string }>;
  onResult?: (correct: boolean) => void;
}

/**
 * Mode A: VanPatten Processing Instruction on 100% unmodified Quranic ayahs (ADR 0008).
 * Forces Learners to identify the grammatical doer from case endings (never mutating Quran text).
 */
export function IrabSwitchboardCard({ task, words, onResult }: QuranModeProps) {
  const j = useJariya();
  const [pickedPos, setPickedPos] = useState<number | null>(null);

  const choose = (pos: number) => {
    void haptics.tick();
    setPickedPos(pos);
    onResult?.(pos === task.doerPos);
  };

  return (
    <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]} testID="irab-switchboard">
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prompt, { color: j.ink }]}>
        {copy.teacherIrabWhoActs}
      </Text>
      <View style={styles.wordRow}>
        {words.map((w) => {
          const isPicked = pickedPos === w.position;
          const isRight = w.position === task.doerPos;
          return (
            <Pressable
              key={w.position}
              accessibilityRole="button"
              disabled={pickedPos !== null}
              onPress={() => choose(w.position)}
              style={[
                styles.wordBtn,
                {
                  borderColor: isPicked ? (isRight ? j.goldText : j.accent) : j.outline,
                  backgroundColor: j.surface,
                },
              ]}
            >
              <Text accessibilityLanguage="ar" style={[styles.arabic, { color: j.ink }]}>
                {w.arabic}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Mode B: Clearly badged non-Quranic "Arabic Lab" minimal-pair vowel-flip sandbox (Q7 / ADR 0008).
 */
export function ArabicLabSandbox({
  pair,
  lang = 'en',
}: {
  pair: ArabicLabMinimalPair;
  lang?: 'en' | 'ar' | 'ha';
}) {
  const j = useJariya();
  const [flipped, setFlipped] = useState(false);
  const active = flipped ? pair.variantB : pair.variantA;
  const meaning =
    lang === 'ar' ? active.meaningAr : lang === 'ha' ? active.meaningHa : active.meaningEn;

  return (
    <View style={[styles.card, { backgroundColor: j.surface, borderColor: j.goldBadge }]} testID="arabic-lab-sandbox">
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.badge, { color: j.goldText }]}>
        {copy.teacherArabicLabBadge}
      </Text>
      <Text accessibilityLanguage="ar" style={[styles.labArabic, { color: j.ink }]}>
        {active.arabic}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.meaning, { color: j.soft }]}>
        {meaning}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          void haptics.select();
          setFlipped((f) => !f);
        }}
        style={[styles.flipBtn, { backgroundColor: j.buttonFill }]}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.flipText, { color: j.buttonInk }]}>
          {copy.teacherArabicLabFlip}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12 },
  prompt: { fontSize: 15, fontWeight: '700' },
  wordRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 },
  wordBtn: { minHeight: 48, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, justifyContent: 'center' },
  arabic: { fontFamily: 'AmiriQuran', fontSize: 22, lineHeight: 50, writingDirection: 'rtl' },
  badge: { fontSize: 12, fontWeight: '700' },
  labArabic: { fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 59, writingDirection: 'rtl', textAlign: 'center' },
  meaning: { fontSize: 15, textAlign: 'center', fontWeight: '600' },
  flipBtn: { minHeight: 48, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  flipText: { fontSize: 14, fontWeight: '700' },
});
