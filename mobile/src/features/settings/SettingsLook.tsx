import { MushafAyah, joined } from '../teacher/MushafAyah';
import { useSampleAyat } from '../reader/useSampleAyat';
import { router } from '../../navigation/router';
import { StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useThemeSettings, type GlassLevel } from '../../theme/settings';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Glass } from '../../ui/Glass';
import { useReaderSettings } from '../reader/readerSettings';
import { MATCH_APP_PAPER, useMushafStyle, type MushafPaperId, type MushafStyleId } from '../reader/mushafStyles';
import { APPEARANCES } from './options';
import { PillSegments, SettingsItemRow } from './SettingsParts';
import { settingsText } from './settingsText';
import { ThemeSwatches } from './ThemeSwatches';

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
  const { verse } = useSampleAyat();
  // Three lines of Al-Fatihah, read from the reader's verses: enough page to judge the paper and ink.
  const lines = [[2], [3, 4], [5]].map((ayat) => joined(ayat.map(verse)));
  return (
    <View
      testID="settings-look-preview"
      accessible
      accessibilityLabel={settingsText.lookPreview}
      style={[styles.preview, { backgroundColor: s.page, borderColor: j.cardBorder }]}
    >
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {lines.map((line, i) => (line ? <MushafAyah key={i} verse={line} size={17} maxScale={1} ink={s.ink} oneLine /> : null))}
      </View>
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
  const family = useThemeSettings((s) => s.family);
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
          <ThemeSwatches
            value={family}
            onChange={(next) => {
              void haptics.select();
              useThemeSettings.getState().setFamily(next);
            }}
          />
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
  dockLabel: { fontFamily: font.uiSemiBold, fontSize: 12 },
  note: { fontFamily: font.ui, fontSize: 12.5, lineHeight: 17 },
  block: { gap: 8 },
  label: { fontFamily: font.uiSemiBold, fontSize: 13 },
});
