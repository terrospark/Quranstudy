import { router } from '../../navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { useReaderInks } from './appearance';
import { STUDY_SHOWS, studyShowOf, useReaderSettings, type StudyShow } from './readerSettings';

/** The pill's word, the line beside it and its spoken label, for what is really on screen. */
function showText(show: StudyShow, s: { showTranslation: boolean; showWordMeanings: boolean }) {
  if (show === 'meaning') return { label: copy.wordLineMeaning, hint: copy.studyShowHintMeaning, a11y: copy.studyShowLabelMeaning };
  if (show === 'translit') {
    return s.showTranslation
      ? { label: copy.studyShowTranslit, hint: copy.studyShowHintTranslit, a11y: copy.studyShowLabelTranslit }
      : { label: copy.studyShowTranslit, hint: copy.studyShowHintTranslitOnly, a11y: copy.studyShowLabelTranslitOnly };
  }
  return s.showWordMeanings
    ? { label: copy.studyShowArabic, hint: copy.studyShowHintArabicGloss, a11y: copy.studyShowLabelArabicGloss }
    : { label: copy.studyShowArabic, hint: copy.studyShowHintArabic, a11y: copy.studyShowLabelArabic };
}

/**
 * Under the Study header: one pill that steps through what shows with the Arabic (the meaning under each ayah,
 * the transliteration under each word too, or the Arabic alone), with a line saying what that means. While
 * tajweed colours the words, a second pill opens their key.
 */
export function StudyShowBar({ chapter }: { chapter: number }) {
  const j = useJariya();
  const inks = useReaderInks();
  const classic = useReaderSettings((s) => s.readerStyle) === 'classic';
  const show = useReaderSettings((s) => studyShowOf(s));
  const script = useReaderSettings((s) => s.script);
  const tajweed = useReaderSettings((s) => s.tajweed) && (script === 'uthmani' || script === 'naskh');
  const edge = classic ? j.outline : withAlpha(inks.text, 0.18);
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const showWordMeanings = useReaderSettings((s) => s.showWordMeanings);
  const text = showText(show, { showTranslation, showWordMeanings });
  const pill = [styles.pill, { borderColor: edge }];
  return (
    <View testID="study-show-bar" style={styles.bar}>
      <Pressable
        testID="study-show"
        accessibilityRole="button"
        accessibilityLabel={text.a11y}
        onPress={() => {
          void haptics.select();
          const next = STUDY_SHOWS[(STUDY_SHOWS.indexOf(show) + 1) % STUDY_SHOWS.length];
          useReaderSettings.getState().setStudyShow(next);
        }}
        style={({ pressed }) => [pill, pressed && styles.pressed]}
      >
        <Icon name="list" color={inks.text} size={15} mirror={false} />
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pillText, { color: inks.text }]}>{text.label}</Text>
      </Pressable>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.showHint, { color: inks.muted }]}>{text.hint}</Text>
      {tajweed ? (
        <Pressable
          testID="study-tajweed-key"
          accessibilityRole="button"
          accessibilityLabel={copy.tajweedLegendTitle}
          onPress={() => {
            void haptics.select();
            router.push(`/reader/tajweed?chapter=${chapter}` as never);
          }}
          style={({ pressed }) => [pill, pressed && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.pillText, { color: inks.text }]}>{copy.tajweedLegendTitle}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Above the first ayah, until the learner first touches a word: what touching one does. */
export function ThreadHint({ color }: { color?: string }) {
  const j = useJariya();
  const seen = useReaderSettings((s) => s.threadHintSeen);
  if (seen) return null;
  return (
    <View style={styles.hint}>
      <Text style={[styles.text, { color: color ?? j.soft }]}>{copy.studyHint}</Text>
    </View>
  );
}

/** Under the last ayah: whose translation this is, and where word meanings and roots come from. */
export function StudyCredit({ translation, color }: { translation: string | null; color?: string }) {
  const j = useJariya();
  return (
    <Text style={[styles.text, styles.credit, { color: color ?? j.soft }]}>
      {translation ? `${copy.creditTranslation(translation)} ${copy.creditWordsAndRoots}` : copy.creditWordsAndRoots}
    </Text>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 2, paddingBottom: 8 },
  pill: {
    minHeight: 44,
    paddingHorizontal: 13,
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  pillText: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  showHint: { flexGrow: 1, flexShrink: 1, flexBasis: 140, fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 16 },
  pressed: { opacity: 0.7 },
  hint: { paddingHorizontal: 20, paddingBottom: 12 },
  text: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  credit: { paddingHorizontal: 20, paddingBottom: 14 },
});
