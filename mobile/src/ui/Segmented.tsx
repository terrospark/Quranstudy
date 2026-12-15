import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from './AccessibleText';
import { haptics } from '../haptics';
import { useJariya } from '../theme/theme';
import { MAX_FONT_SCALE } from '../theme/type';
import { radius, size, space } from '../theme/scale';

interface Props<T extends string> {
  label: string;
  /** The row above already shows the label; keep it for screen readers only. */
  hideLabel?: boolean;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** Four or more options sit in a 2-column grid so labels never break mid-word on a phone. */
export const GRID_FROM = 4;

export function Segmented<T extends string>({ label, hideLabel, options, value, onChange }: Props<T>) {
  const j = useJariya();
  const grid = options.length >= GRID_FROM;
  return (
    <View style={styles.block}>
      {!hideLabel && <Text style={[styles.label, { color: j.soft }]}>{label}</Text>}
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={hideLabel ? label : undefined}
        testID={grid ? 'segmented-grid' : undefined}
        style={[styles.track, grid && styles.trackGrid, { backgroundColor: j.surface, borderColor: j.outline }]}
      >
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => {
                if (!selected) void haptics.select();
                onChange(o.value);
              }}
              style={[styles.segment, grid && styles.segmentGrid, selected && { backgroundColor: j.buttonFill }]}
            >
              <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[styles.text, { color: selected ? j.buttonInk : j.ink }]}
              >
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  label: { fontFamily: 'Inter-Medium', fontSize: size.footnote },
  track: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.control, padding: space.xs, gap: space.xs },
  trackGrid: { flexWrap: 'wrap' },
  segment: { flex: 1, minHeight: 44, borderRadius: radius.control - space.xs, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.sm },
  // Two per row: basis just under half so the 3pt gap fits.
  segmentGrid: { flexBasis: '48%', flexGrow: 1 },
  text: { fontFamily: 'Inter-SemiBold', fontSize: size.subhead, textAlign: 'center' },
});
