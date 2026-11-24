import { Pressable, StyleSheet } from 'react-native';
import { AccessibleText as Text } from '../AccessibleText';
import { haptics } from '../../haptics';
import { type IconName } from '../icons';
import { SfSymbol } from '../native/Symbol';
import { type as font } from '../../theme/type';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';

type Props = {
  label: string;
  onPress: () => void;
  variant: 'filled' | 'outline';
  tone?: 'brown' | 'teal';
  icon?: IconName;
  disabled?: boolean;
};

export function ActionButton({ label, onPress, variant, tone = 'brown', icon, disabled }: Props) {
  const j = useJariya();
  const teal = tone === 'teal';
  let bg = 'transparent';
  let border = 'transparent';
  let ink = j.ink;
  if (disabled) {
    border = j.outline;
    ink = j.muted;
  } else if (variant === 'filled') {
    bg = teal ? j.teal : j.buttonFill;
    // White on the light teal; the dark page colour on the lighter dark-mode teal.
    ink = teal ? (j.dark ? j.bg : j.card) : j.buttonInk;
  } else {
    border = teal ? j.tealOutline : j.outline;
    ink = teal ? j.tealInk : j.ink;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        void haptics.select();
        onPress();
      }}
      style={[styles.btn, { backgroundColor: bg, borderColor: border }]}
    >
      {icon ? <SfSymbol name={icon} color={ink} size={20} /> : null}
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.text, { color: ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    minHeight: 52,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 8,
  },
  // Shrinks and wraps so a long label at a large text size grows the button instead of overflowing.
  text: { fontFamily: font.uiSemiBold, fontSize: 17, flexShrink: 1, textAlign: 'center' },
});
