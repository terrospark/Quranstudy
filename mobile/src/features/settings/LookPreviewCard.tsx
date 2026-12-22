import { MushafAyah } from '../teacher/MushafAyah';
import { useSampleAyat } from '../reader/useSampleAyat';
import { StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Glass } from '../../ui/Glass';
import { HeroBackdrop } from '../today/HeroBackdrop';
import { heroColours } from '../today/heroColours';

/**
 * A small picture of the app in the look being chosen: the page, a hero card with its pattern,
 * a button and a glass chip. Render it inside LookPreview so it draws the draft, not the saved look.
 * Decoration only for screen readers: the choices below it say what changes.
 */
export function LookPreviewCard() {
  const j = useJariya();
  const c = heroColours(j);
  const { verse } = useSampleAyat();
  const basmala = verse(1);
  return (
    <View
      testID="look-preview"
      accessibilityLabel={copy.customizePreview}
      style={[styles.page, { backgroundColor: j.bg, borderColor: j.cardBorder }]}
    >
      <View style={[styles.hero, { backgroundColor: c.fill }]}>
        <HeroBackdrop ink={c.ink} metal={j.gold} />
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, { color: c.ink }]}>
          {copy.todayPortion}
        </Text>
        <View style={styles.arabic}>{basmala ? <MushafAyah verse={basmala} size={18} ink={c.ink} asOne /> : null}</View>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: c.ink }]}>
          {copy.previewSampleTitle}
        </Text>
        <View style={[styles.button, { backgroundColor: c.buttonFill }]}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonLabel, { color: c.buttonInk }]}>
            {copy.customizeApply}
          </Text>
        </View>
      </View>
      <View style={styles.row}>
        <Glass radius={16} style={styles.chip}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chipLabel, { color: j.ink }]}>
            {copy.customizeInterface}
          </Text>
        </Glass>
        <View style={[styles.pill, { backgroundColor: j.tintFill }]}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chipLabel, { color: j.tintInk }]}>
            {copy.customizeAccent}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 10, overflow: 'hidden' },
  hero: { borderRadius: 18, padding: 12, gap: 4, overflow: 'hidden' },
  eyebrow: { fontFamily: font.uiSemiBold, fontSize: 12 },
  // Holds the line's room until the ayah arrives.
  arabic: { minHeight: 42, justifyContent: 'center' },
  title: { fontFamily: font.display, fontSize: 16, lineHeight: 21 },
  button: { alignSelf: 'flex-start', marginTop: 4, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6 },
  buttonLabel: { fontFamily: font.uiSemiBold, fontSize: 13 },
  row: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, paddingHorizontal: 12, paddingVertical: 10 },
  pill: { flex: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10 },
  chipLabel: { fontFamily: font.uiSemiBold, fontSize: 13 },
});
