import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from './AccessibleText';
import { haptics } from '../haptics';
import { useJariya } from '../theme/theme';
import { radius, size, space } from '../theme/scale';

interface Props<T> {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  /** Called only when a different chip is chosen. */
  onChange(v: T): void;
}

/** A labelled row of 44 pt choice chips that wrap and grow with Dynamic Type. */
export function Chips<T extends string | number>({ label, options, value, onChange }: Props<T>) {
  const j = useJariya();
  return (
    <View style={styles.block}>
      <Text style={[styles.label, { color: j.muted }]}>{label}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.row}>
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={String(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              // iOS has no radiogroup trait, so each chip names its row.
              accessibilityHint={label}
              onPress={() => {
                if (selected) return;
                void haptics.select();
                onChange(o.value);
              }}
              style={[
                styles.chip,
                selected
                  ? { backgroundColor: j.buttonFill, borderColor: j.buttonFill }
                  : { borderColor: j.outline },
              ]}
            >
              <Text style={[styles.text, { color: selected ? j.buttonInk : j.ink }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  label: { fontFamily: 'Inter-Medium', fontSize: 13 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { fontFamily: 'Inter-Medium', fontSize: size.subhead, textAlign: 'center' },
});
