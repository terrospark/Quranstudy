import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Segmented } from '../../ui/Segmented';
import { quranLtr } from '../../ui/quranDirection';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { palette } from '../../theme/palettes';
import { useThemeSettings } from '../../theme/settings';
import { useJariya } from '../../theme/theme';
import { FONT_SCALE_MAX, FONT_SCALE_MIN, FONT_SCALE_STEP, useReaderSettings } from '../reader/readerSettings';
import { SCRIPTS } from '../reader/script';
import { useVerse } from '../reader/useVerse';
import { APPEARANCES, FAMILIES } from '../settings/options';
import { CardLabel, StepCard, Stepper } from './controls';
import { onboardingText as text } from './onboardingText';

/** The ayah the sample shows: the first of Al-Fatihah, read from the reader's own verses. */
export const SAMPLE_VERSE_KEY = '1:1';
const SAMPLE_SIZE = 28;

/** Footnote markup such as `<sup foot_note=1>1</sup>` is left out, as the reader does. */
const plain = (html: string) => html.replace(/<sup[^>]*>[\s\S]*?<\/sup>/g, '').replace(/<[^>]+>/g, '').trim();

export const sizePercent = (scale: number) => Math.round(scale * 100);

/**
 * "Make it yours": the theme, light or dark, and the Arabic size, each saved to the same settings
 * the Settings screen and the reader use, so the choice is live at once and nothing is lost on skip.
 */
export function LookStep() {
  const j = useJariya();
  const family = useThemeSettings((s) => s.family);
  const appearance = useThemeSettings((s) => s.appearance);
  const fontScale = useReaderSettings((s) => s.fontScale);
  const { verse } = useVerse(SAMPLE_VERSE_KEY);

  // The words come from the reader's data; until they arrive (or offline) the script preview the app already ships stands in.
  const arabic = verse?.textUthmani || SCRIPTS[0].preview;
  const translation = verse?.translations[0];
  const meaning = translation ? plain(translation.text) : '';
  const size = Math.round(SAMPLE_SIZE * fontScale);
  const setScale = (scale: number) => useReaderSettings.getState().setFontScale(Math.round(scale * 100) / 100);

  return (
    <View style={styles.step}>
      <View
        testID="welcome-sample"
        accessible
        accessibilityLabel={meaning ? `${text.lookSample}. ${meaning}` : text.lookSample}
        style={[styles.sample, { backgroundColor: j.card, borderColor: j.cardBorder, borderTopColor: j.accent }]}
      >
        <Text
          testID="welcome-sample-arabic"
          allowFontScaling={false}
          style={[styles.arabic, { color: j.ink, fontSize: size, lineHeight: Math.round(size * 1.9) }]}
        >
          {arabic}
        </Text>
        {meaning ? <Text style={[styles.meaning, { color: j.ink }]}>{meaning}</Text> : null}
        {translation?.resourceName ? <Text style={[styles.source, { color: j.muted }]}>{translation.resourceName}</Text> : null}
      </View>

      <StepCard>
        <CardLabel>{copy.settingsTheme}</CardLabel>
        <View accessibilityRole="radiogroup" accessibilityLabel={copy.settingsTheme} style={styles.tiles}>
          {FAMILIES.map((f) => {
            const look = palette(f.value, j.dark, j.highContrast);
            const selected = f.value === family;
            return (
              <Pressable
                key={f.value}
                testID={`welcome-theme-${f.value}`}
                accessibilityRole="radio"
                accessibilityLabel={f.label}
                accessibilityState={{ selected }}
                onPress={() => {
                  if (!selected) void haptics.select();
                  useThemeSettings.getState().setFamily(f.value);
                }}
                style={[
                  styles.tile,
                  { backgroundColor: look.bg, borderColor: selected ? look.accent : look.outline, borderWidth: selected ? 2 : 1 },
                ]}
              >
                <View style={styles.dots}>
                  <View style={[styles.dot, { backgroundColor: look.buttonFill }]} />
                  <View style={[styles.dot, { backgroundColor: look.gold }]} />
                </View>
                <Text numberOfLines={2} style={[styles.tileName, { color: look.ink }]}>{f.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Segmented
          label={copy.settingsMode}
          options={APPEARANCES}
          value={appearance}
          onChange={(v) => useThemeSettings.getState().setAppearance(v)}
        />

        <Stepper
          testID="welcome-size"
          label={text.lookArabicSize}
          value={text.lookSizeValue(sizePercent(fontScale))}
          lessLabel={text.lookSmaller}
          moreLabel={text.lookLarger}
          canLess={fontScale > FONT_SCALE_MIN + 0.001}
          canMore={fontScale < FONT_SCALE_MAX - 0.001}
          onLess={() => setScale(fontScale - FONT_SCALE_STEP)}
          onMore={() => setScale(fontScale + FONT_SCALE_STEP)}
        />
      </StepCard>
    </View>
  );
}

const styles = StyleSheet.create({
  step: { gap: 14 },
  sample: { borderRadius: 24, borderWidth: 1, borderTopWidth: 4, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 18, gap: 6 },
  arabic: { ...quranLtr, fontFamily: 'UthmanicHafs', textAlign: 'right', writingDirection: 'rtl' },
  meaning: { fontFamily: 'CrimsonPro-Regular', fontSize: 17, lineHeight: 25 },
  source: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexBasis: '30%', flexGrow: 1, minHeight: 88, borderRadius: 18, padding: 12, justifyContent: 'space-between', gap: 10 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 22, height: 22, borderRadius: 11 },
  tileName: { fontFamily: 'Inter-SemiBold', fontSize: 13, lineHeight: 17 },
});
