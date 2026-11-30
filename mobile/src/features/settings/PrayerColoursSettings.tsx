import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { SettingsGroup } from '../../ui/SettingsGroup';
import { Slider } from '../../ui/native/Slider';
import { contrastRatio, hexToHsb, resolvePrayerColours, type HsbColour, type PrayerColourSlot } from '../prayer/colours';
import { usePrayerSettings } from '../prayer/settings';

const SLOTS: { slot: PrayerColourSlot; label: string }[] = [
  { slot: 'accent', get label() { return copy.prayerColourAccent; } },
  { slot: 'highlight', get label() { return copy.prayerColourHighlight; } },
  { slot: 'text', get label() { return copy.prayerColourText; } },
];

const SLIDERS: {
  key: keyof HsbColour;
  label: string;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
}[] = [
  { key: 'h', get label() { return copy.prayerColourHue; }, min: 0, max: 360, step: 1, format: (value) => `${Math.round(value)}°` },
  { key: 's', get label() { return copy.prayerColourSaturation; }, min: 0, max: 1, step: 0.01, format: (value) => `${Math.round(value * 100)}%` },
  { key: 'b', get label() { return copy.prayerColourBrightness; }, min: 0, max: 1, step: 0.01, format: (value) => `${Math.round(value * 100)}%` },
];

export function PrayerColoursSettings() {
  const j = useJariya();
  const settings = usePrayerSettings();
  const themeColours = { accent: j.accent, highlight: j.surface, text: j.ink };
  const resolved = resolvePrayerColours(settings.colours, themeColours);
  const lowContrast = contrastRatio(resolved.text, j.card) < 3;

  return (
    <SettingsGroup title={copy.prayerColours}>
      {SLOTS.map(({ slot, label }, index) => {
        const colour = settings.colours[slot] ?? hexToHsb(themeColours[slot]);
        return (
          <View key={slot} style={styles.slot}>
            <View style={styles.header}>
              <View style={[styles.swatch, { backgroundColor: resolved[slot], borderColor: j.cardBorder }]} />
              <Text style={[styles.slotLabel, { color: j.ink }]}>{label}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.prayerColourReset(label)}
                onPress={() => settings.resetColour(slot)}
                hitSlop={8}
              >
                <Text style={[styles.reset, { color: j.accent }]}>{copy.prayerColourReset(label)}</Text>
              </Pressable>
            </View>
            {SLIDERS.map(({ key, label: adjustment, ...props }) => (
              <View key={key} style={styles.slider}>
                <Text style={[styles.sliderLabel, { color: j.muted }]}>
                  {`${adjustment} · ${props.format(colour[key])}`}
                </Text>
                <Slider
                  label={copy.prayerColourSlider(label, adjustment)}
                  value={colour[key]}
                  {...props}
                  onChange={(value) => settings.setColour(slot, { ...colour, [key]: value })}
                />
              </View>
            ))}
            {slot === 'text' && lowContrast ? (
              <Text accessibilityRole="alert" style={[styles.warning, { color: j.error }]}>
                {copy.prayerColourLowContrast}
              </Text>
            ) : null}
            {index < SLOTS.length - 1 ? <View style={[styles.separator, { backgroundColor: j.cardBorder }]} /> : null}
          </View>
        );
      })}
      <View style={styles.resetAll}>
        <Pressable accessibilityRole="button" accessibilityLabel={copy.prayerColourResetAll} onPress={settings.resetColours}>
          <Text style={[styles.reset, { color: j.accent }]}>{copy.prayerColourResetAll}</Text>
        </Pressable>
      </View>
    </SettingsGroup>
  );
}

const styles = StyleSheet.create({
  slot: { paddingHorizontal: 16, paddingTop: 14, gap: 10 },
  header: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 10 },
  swatch: { width: 24, height: 24, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  slotLabel: { flex: 1, fontFamily: 'Inter-Medium', fontSize: 15 },
  reset: { fontFamily: 'Inter-Medium', fontSize: 14 },
  slider: { gap: 2 },
  sliderLabel: { fontFamily: 'Inter-Regular', fontSize: 13 },
  warning: { fontFamily: 'Inter-Medium', fontSize: 13, paddingBottom: 4 },
  separator: { height: StyleSheet.hairlineWidth, marginTop: 4 },
  resetAll: { minHeight: 48, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 16 },
});
