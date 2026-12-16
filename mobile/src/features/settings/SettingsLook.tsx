import { QuranText } from '../../ui/QuranText';
import { useSampleAyat } from '../reader/useSampleAyat';
import { router } from '../../navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { palette } from '../../theme/palettes';
import { useThemeSettings, type GlassLevel } from '../../theme/settings';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Glass } from '../../ui/Glass';
import { quranLtr } from '../../ui/quranDirection';
import { useReaderSettings } from '../reader/readerSettings';
import { MATCH_APP_PAPER, useMushafStyle, type MushafPaperId, type MushafStyleId } from '../reader/mushafStyles';
import { APPEARANCES, FAMILIES } from './options';
import { PillSegments, SettingsItemRow } from './SettingsParts';
import { settingsText } from './settingsText';

const glassChoices = (): { value: GlassLevel; label: string }[] => [
  { value: 'minimal', label: settingsText.glassSolid },
  { value: 'balanced', label: copy.settingsGlassBalanced },
  { value: 'immersive', label: copy.settingsGlassImmersive },
];

const paperChoices = (): { value: MushafPaperId; label: string }[] => [
  { value: MATCH_APP_PAPER, label: settingsText.paperMatch },
  { value: 'green', label: settingsText.paperMadinah },
  { value: 'cyan', label: settingsText.paperCyan },
  { value: 'warm', label: settingsText.paperParchment },
  { value: 'night', label: settingsText.paperNight },
];

/** A small Mushaf page in the chosen paper with the reader's glass dock over it. Decoration only. */
function PagePreview({ paper }: { paper: MushafPaperId }) {
  const j = useJariya();
  const s = useMushafStyle(paper);
  const { ayah } = useSampleAyat();
  // Three lines of Al-Fatihah, read from the reader's verses: enough page to judge the paper and ink.
  const lines = [`${ayah(2)} ${ayah(3)}`, `${ayah(4)} ${ayah(5)}`, ayah(6)];
  return (
    <View
      testID="settings-look-preview"
      accessible
      accessibilityLabel={settingsText.lookPreview}
      style={[styles.preview, { backgroundColor: s.page, borderColor: j.cardBorder }]}
    >
      {lines.map((line, i) => (
        <QuranText
          key={i}
          accessible={false}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1}
          style={[styles.line, { color: s.ink }]}
        >
          {line}
        </QuranText>
      ))}
      <Glass kind="chrome" strength="bar" radius={22} style={styles.dock}>
        {[settingsText.dockPages, settingsText.dockMeaning, settingsText.dockText, settingsText.dockListen].map((label) => (
          <Text key={label} accessible={false} maxFontSizeMultiplier={1} style={[styles.dockLabel, { color: j.ink }]}>
            {label}
          </Text>
        ))}
      </Glass>
    </View>
  );
}

/** Seven theme swatches: each shows its page colour with its accent, in the current light or dark. */
function ThemeSwatches() {
  const j = useJariya();
  const family = useThemeSettings((s) => s.family);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={copy.settingsTheme} style={styles.swatches}>
      {FAMILIES.map((f) => {
        const on = f.value === family;
        const p = palette(f.value, j.dark);
        return (
          <Pressable
            key={f.value}
            testID={`settings-theme-${f.value}`}
            accessibilityRole="radio"
            accessibilityLabel={f.label}
            accessibilityState={{ selected: on, checked: on }}
            onPress={() => {
              if (on) return;
              void haptics.select();
              useThemeSettings.getState().setFamily(f.value);
            }}
            style={styles.swatch}
          >
            <View style={[styles.swatchDisc, { backgroundColor: p.bg, borderColor: on ? j.accent : j.cardBorder, borderWidth: on ? 2 : 1 }]}>
              <View style={[styles.swatchDot, { backgroundColor: p.accent }]} />
            </View>
            <Text
              accessible={false}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              maxFontSizeMultiplier={1.2}
              style={[styles.swatchName, { color: on ? j.ink : j.muted }]}
            >
              {f.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Label({ children }: { children: string }) {
  const j = useJariya();
  return (
    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.ink }]}>
      {children}
    </Text>
  );
}

/**
 * The Look card of Settings: a sample Mushaf page, then theme, light or dark, glass and paper, each
 * applied at once, and a row to Customise for accent colour and presets. Sits inside a SettingsCard.
 */
export function SettingsLookCard() {
  const j = useJariya();
  const appearance = useThemeSettings((s) => s.appearance);
  const glass = useThemeSettings((s) => s.glass);
  // The store types only the four printed papers; "Match" is saved through the same field.
  const paper = useReaderSettings((s) => s.mushafStyle) as MushafPaperId;
  const note = [
    paper === MATCH_APP_PAPER ? settingsText.lookFollowsTheme : settingsText.lookOwnPaper,
    glass === 'minimal' ? settingsText.lookGlassOff : '',
  ].filter(Boolean).join(' ');
  return (
    <View testID="settings-look-card">
      <View style={styles.inner}>
        <PagePreview paper={paper} />
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.muted }]}>
          {note}
        </Text>
        <View style={styles.block}>
          <Label>{copy.settingsTheme}</Label>
          <ThemeSwatches />
        </View>
        <View style={styles.block}>
          <Label>{copy.settingsLookNow}</Label>
          <PillSegments
            label={copy.settingsLookNow}
            options={APPEARANCES}
            value={appearance}
            onChange={(v) => useThemeSettings.getState().setAppearance(v)}
            testIDPrefix="settings-look"
          />
        </View>
        <View style={styles.block}>
          <Label>{copy.settingsGlass}</Label>
          <PillSegments
            label={copy.settingsGlass}
            options={glassChoices()}
            value={glass}
            onChange={(v) => useThemeSettings.getState().setGlass(v)}
            testIDPrefix="settings-glass"
          />
        </View>
        <View style={styles.block}>
          <Label>{settingsText.mushafPage}</Label>
          <PillSegments
            label={settingsText.mushafPage}
            options={paperChoices()}
            value={paper}
            onChange={(v) => useReaderSettings.getState().setMushafStyle(v as MushafStyleId)}
            testIDPrefix="settings-paper"
            small
          />
        </View>
      </View>
      <SettingsItemRow
        item={{ id: 'accent', icon: 'palette', label: settingsText.accentAndPresets, onPress: () => router.push('/customize') }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  inner: { padding: 12, gap: 14 },
  preview: { height: 142, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', paddingHorizontal: 12, paddingTop: 6 },
  line: { ...quranLtr, fontFamily: 'AmiriQuran', fontSize: 19.5, lineHeight: 34, textAlign: 'center', writingDirection: 'rtl' },
  dock: {
    position: 'absolute',
    left: 44,
    right: 44,
    bottom: 10,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  dockLabel: { fontFamily: font.uiSemiBold, fontSize: 11 },
  note: { fontFamily: font.ui, fontSize: 12.5, lineHeight: 17 },
  block: { gap: 8 },
  label: { fontFamily: font.uiSemiBold, fontSize: 13 },
  swatches: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  swatch: { flex: 1, minHeight: 44, alignItems: 'center', gap: 4 },
  swatchDisc: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  swatchDot: { width: 14, height: 14, borderRadius: 7 },
  swatchName: { fontFamily: font.ui, fontSize: 10.5 },
});
