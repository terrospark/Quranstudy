import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Segmented } from '../../ui/Segmented';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { RECIPES } from '../../theme/dye';
import { palette } from '../../theme/palettes';
import { lookOf, useThemeSettings } from '../../theme/settings';
import { useJariya } from '../../theme/theme';
import { FONT_SCALE_MAX, FONT_SCALE_MIN, FONT_SCALE_STEP, useReaderSettings } from '../reader/readerSettings';
import { useVerse } from '../reader/useVerse';
import { lookName, trimOf } from '../settings/lookName';
import { APPEARANCES, FAMILIES, trimOptions } from '../settings/options';
import { MushafAyah } from '../teacher/MushafAyah';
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
  const colour = useThemeSettings((s) => s.colour);
  const trim = useThemeSettings((s) => s.trim);
  // A colour or ornament of the Learner's own gets a tile too, and keeps it, so trying a theme does not lose it.
  const shown = trimOf({ family, colour, trim });
  const ownLook = colour !== null || shown !== RECIPES[family].trim;
  const [own, setOwn] = useState(ownLook ? { family, colour, trim } : null);
  if (ownLook && (own?.colour !== colour || own.trim !== trim || own.family !== family)) setOwn({ family, colour, trim });
  const tiles = [
    ...(own ? [{ id: 'own', label: own.colour ? lookName(own) : `${lookName(own)}, ${trimOptions().find((o) => o.value === own.trim)?.label ?? ''}`, ...own }] : []),
    ...FAMILIES.map((f) => ({ id: f.value, label: f.label, family: f.value, colour: null, trim: null })),
  ];
  const appearance = useThemeSettings((s) => s.appearance);
  const fontScale = useReaderSettings((s) => s.fontScale);
  const { verse } = useVerse(SAMPLE_VERSE_KEY);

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
        {/* The reader's own words; until they arrive (or offline) the line stays empty, never other text. */}
        <View testID="welcome-sample-arabic" style={{ minHeight: Math.ceil(size * 1.9) + 3 }}>
          {verse ? <MushafAyah verse={verse} size={size} maxScale={1} align="start" /> : null}
        </View>
        {meaning ? <Text style={[styles.meaning, { color: j.ink }]}>{meaning}</Text> : null}
      </View>

      <StepCard>
        <CardLabel>{copy.settingsTheme}</CardLabel>
        <View accessibilityRole="radiogroup" accessibilityLabel={copy.settingsTheme} style={styles.tiles}>
          {tiles.map((f) => {
            const look = palette(f.family, j.dark, j.highContrast, f.colour, f.trim);
            const selected = f.family === family && f.colour === colour && trimOf(f) === shown;
            return (
              <Pressable
                key={f.id}
                testID={`welcome-theme-${f.id}`}
                accessibilityRole="radio"
                accessibilityLabel={f.label}
                accessibilityState={{ selected }}
                onPress={() => {
                  if (selected) return;
                  void haptics.select();
                  const settings = useThemeSettings.getState();
                  settings.applyLook({ ...lookOf(settings), family: f.family, colour: f.colour, trim: f.trim });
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
  meaning: { fontFamily: 'CrimsonPro-Regular', fontSize: 17, lineHeight: 25 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexBasis: '30%', flexGrow: 1, minHeight: 88, borderRadius: 18, padding: 12, justifyContent: 'space-between', gap: 10 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 22, height: 22, borderRadius: 11 },
  tileName: { fontFamily: 'Inter-SemiBold', fontSize: 13, lineHeight: 17 },
});
