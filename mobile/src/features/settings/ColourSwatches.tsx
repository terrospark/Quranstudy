import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { space, text } from '../../theme/scale';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { NAMED_COLOURS } from './namedColours';

/** Twelve colours as named circles, laid out like the ready-made themes. Each one dyes the whole app. */
export function ColourSwatches({ value, onChange }: { value: string | null; onChange: (hex: string) => void }) {
  const j = useJariya();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={copy.customizeColour} style={styles.swatches}>
      {NAMED_COLOURS.map(({ id, hex, label }) => {
        const on = value === hex;
        return (
          <Pressable
            key={id}
            testID={`colour-${id}`}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ selected: on, checked: on }}
            onPress={() => {
              if (on) return;
              void haptics.select();
              onChange(hex);
            }}
            style={styles.swatch}
          >
            {/* The ring stands off the colour, so the chosen one shows by shape as well. */}
            <View style={[styles.ring, { borderColor: on ? j.ink : 'transparent' }]}>
              <View style={[styles.disc, { backgroundColor: hex }]} />
            </View>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.name, { color: on ? j.ink : j.soft, fontFamily: on ? font.uiSemiBold : font.ui }]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  swatches: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.md },
  swatch: { width: '25%', maxWidth: 82, minHeight: 48, alignItems: 'center', gap: space.xs, paddingHorizontal: space.hair },
  ring: { width: 48, height: 48, borderRadius: 24, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  disc: { width: 38, height: 38, borderRadius: 19 },
  name: { ...text.caption, textAlign: 'center' },
});
