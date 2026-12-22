import { copy } from '../../copy';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../AccessibleText';
import { Host, Slider as SwiftSlider } from '@expo/ui/swift-ui';
import { accessibilityLabel, accessibilityValue, tint } from '@expo/ui/swift-ui/modifiers';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { MAX_FONT_SCALE } from '../../theme/type';
import { size } from '../../theme/scale';

type Props = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  /** The value as read aloud and shown, such as "1.25×". */
  format: (v: number) => string;
};

/** Snaps to the step and keeps the result inside the track; rounds away float dust. */
export const snapToStep = (v: number, { min, max, step }: Pick<Props, 'min' | 'max' | 'step'>) =>
  Math.round(Math.min(max, Math.max(min, Math.round(v / step) * step)) * 1000) / 1000;

/**
 * A native SwiftUI slider on iOS. Elsewhere a minus and a plus around the value, which keep
 * the same role, label and spoken value.
 */
export function Slider(props: Props) {
  const { label, value, min, max, step, onChange, format } = props;
  const j = useJariya();
  const spoken = format(value);

  if (Platform.OS === 'ios') {
    return (
      <Host matchContents={{ vertical: true }} style={{ width: '100%' }} seedColor={j.goldText} colorScheme={j.dark ? 'dark' : 'light'}>
        <SwiftSlider
          value={value}
          min={min}
          max={max}
          step={step}
          onValueChange={(v) => onChange(snapToStep(v, props))}
          modifiers={[tint(j.accent), accessibilityLabel(label), accessibilityValue(spoken)]}
        />
      </Host>
    );
  }

  const nudge = (direction: 1 | -1) => {
    const next = snapToStep(value + direction * step, props);
    if (next === value) return;
    void haptics.select();
    onChange(next);
  };
  return (
    <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: spoken }} style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.decreaseItem(label)}
        accessibilityState={{ disabled: value <= min }}
        onPress={() => nudge(-1)}
        style={styles.button}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.glyph, { color: j.ink }]}>−</Text>
      </Pressable>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.value, { color: j.ink }]}>
        {spoken}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.increaseItem(label)}
        accessibilityState={{ disabled: value >= max }}
        onPress={() => nudge(1)}
        style={styles.button}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.glyph, { color: j.ink }]}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  button: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontFamily: font.uiMedium, fontSize: size.title2 },
  value: { fontFamily: font.uiMedium, fontSize: 17 },
});
