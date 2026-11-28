import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { type AccentId, accentHex } from '../../theme/accents';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ACCENT_CHOICES, accentLabel } from './presets';

/** The accent colours as round swatches (48pt targets) with the chosen one's name underneath. */
export function AccentSwatches({ value, onChange }: { value: AccentId | null; onChange: (id: AccentId | null) => void }) {
  const j = useJariya();
  return (
    <View>
      <View accessibilityRole="radiogroup" accessibilityLabel={copy.customizeAccent} style={styles.swatches}>
        {ACCENT_CHOICES.map((id) => {
          const on = value === id;
          const hex = accentHex(id);
          return (
            <Pressable
              key={id ?? 'theme'}
              testID={`accent-${id ?? 'theme'}`}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={accentLabel(id)}
              onPress={() => onChange(id)}
              style={[styles.hit, on && { borderColor: j.ink }]}
            >
              <View style={[styles.swatch, hex ? { backgroundColor: hex } : { backgroundColor: j.card, borderColor: j.ink, borderWidth: 1.5 }]}>
                {hex ? null : <Text style={[styles.auto, { color: j.ink }]}>A</Text>}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.name, { color: j.soft }]}>
        {accentLabel(value)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 12, paddingTop: 14 },
  hit: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  auto: { fontFamily: font.uiSemiBold, fontSize: 14 },
  name: { fontFamily: font.ui, fontSize: 13, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 14 },
});
