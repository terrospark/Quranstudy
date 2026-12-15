import { StyleSheet, View } from 'react-native';
import type { BalaghahNote, HausaCognate } from '../../api/teacher';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';

/** Layer 4 scholar-verified Balaghah contrast card ("Why this Arabic?"). */
export function BalaghahContrastCard({
  note,
  lang = 'en',
}: {
  note: BalaghahNote;
  lang?: 'en' | 'ar' | 'ha';
}) {
  const j = useJariya();
  const explanation =
    lang === 'ar'
      ? note.explanation_ar
      : lang === 'ha'
        ? note.explanation_ha
        : note.explanation_en;

  return (
    <View style={[styles.card, { backgroundColor: j.card, borderColor: j.goldBadge }]} testID="balaghah-card">
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, { color: j.goldText }]}>
        {copy.teacherBalaghahTitle}
      </Text>
      <Text accessibilityLanguage="ar" style={[styles.contrastArabic, { color: j.ink }]}>
        {note.contrast_arabic}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
        {explanation}
      </Text>
    </View>
  );
}

/**
 * Arabic-Hausa Cognate Bridge chip (Q14 / ADR 0008).
 * Renders ONLY when the active UI language is Hausa ('ha') and a scholar-reviewed cognate exists.
 */
export function HausaCognateChip({
  cognate,
  isHausaUi,
}: {
  cognate: HausaCognate | null;
  isHausaUi: boolean;
}) {
  const j = useJariya();
  if (!isHausaUi || !cognate) return null;

  return (
    <View
      style={[styles.chip, { backgroundColor: j.surface, borderColor: j.goldBadge }]}
      testID="hausa-cognate-chip"
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chipTitle, { color: j.goldText }]}>
        {copy.teacherHausaBridge}: {cognate.hausa_word} ({cognate.hausa_gloss})
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chipBody, { color: j.soft }]}>
        {cognate.bridge_note_ha}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 },
  eyebrow: { fontSize: 13, fontWeight: '700' },
  contrastArabic: { fontFamily: 'AmiriQuran', fontSize: 22, lineHeight: 50, writingDirection: 'rtl', textAlign: 'right' },
  body: { fontSize: 14, lineHeight: 20 },
  chip: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  chipTitle: { fontSize: 13, fontWeight: '700' },
  chipBody: { fontSize: 13, lineHeight: 19 },
});
