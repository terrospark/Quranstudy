import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { palette, type Family } from '../../theme/palettes';
import { space, text } from '../../theme/scale';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { FAMILIES } from './options';

/**
 * The seven themes as colour circles: each shows its page colour with its accent, in the current
 * light or dark, and its whole name underneath. They wrap onto a second row rather than shrink or
 * cut a name. None is chosen (null) while the Learner's own colour is on.
 */
export function ThemeSwatches({ value, onChange }: { value: Family | null; onChange: (family: Family) => void }) {
  const j = useJariya();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={copy.settingsTheme} style={styles.swatches}>
      {FAMILIES.map((f) => {
        const on = f.value === value;
        const p = palette(f.value, j.dark);
        return (
          <Pressable
            key={f.value}
            testID={`settings-theme-${f.value}`}
            accessibilityRole="radio"
            accessibilityLabel={f.label}
            accessibilityState={{ selected: on, checked: on }}
            onPress={() => {
              if (!on) onChange(f.value);
            }}
            style={styles.swatch}
          >
            <View style={[styles.disc, { backgroundColor: p.bg, borderColor: on ? j.accent : j.cardBorder, borderWidth: on ? 3 : 1 }]}>
              <View style={[styles.dot, { backgroundColor: p.accent }]} />
            </View>
            <Text
              accessible={false}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.name, { color: on ? j.ink : j.muted, fontFamily: on ? font.uiSemiBold : font.ui }]}
            >
              {f.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Four to a row on a phone, all seven in one row from about 580 pt.
  swatches: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md },
  swatch: { width: '25%', maxWidth: 82, minHeight: 44, alignItems: 'center', gap: space.xs, paddingHorizontal: space.hair },
  disc: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 16, height: 16, borderRadius: 8 },
  name: { ...text.caption, textAlign: 'center' },
});
