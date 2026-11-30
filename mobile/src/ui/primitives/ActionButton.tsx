import { Pressable, StyleSheet } from 'react-native';
import { AccessibleText as Text } from '../AccessibleText';
import { haptics } from '../../haptics';
import { type IconName } from '../icons';
import { SfSymbol } from '../native/Symbol';
import { type as font } from '../../theme/type';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';

/** 'outline' is the old name for 'tinted'; call sites move over screen by screen. */
export type ButtonVariant = 'filled' | 'tinted' | 'plain' | 'outline';

type Props = {
  label: string;
  onPress: () => void;
  /** One filled button per screen (the main action); tinted for the others; plain for text-only actions. */
  variant: ButtonVariant;
  /** 'teal' fills with the teal accent. Filled only. */
  tone?: 'brown' | 'teal';
  icon?: IconName;
  disabled?: boolean;
};

export function ActionButton({ label, onPress, variant, tone = 'brown', icon, disabled }: Props) {
  const j = useJariya();
  const teal = tone === 'teal';
  let bg = j.tintFill;
  let ink = j.tintInk;
  if (disabled) {
    ink = j.muted;
  } else if (variant === 'filled') {
    bg = teal ? j.teal : j.buttonFill;
    // White on the light teal; the dark page colour on the lighter dark-mode teal.
    ink = teal ? (j.dark ? j.bg : j.card) : j.buttonInk;
  } else if (variant === 'plain') {
    bg = 'transparent';
    ink = j.accent;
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
      style={[styles.btn, variant === 'plain' && !disabled && styles.plain, { backgroundColor: bg }, disabled && styles.off]}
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
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 8,
  },
  plain: { minHeight: 44, paddingHorizontal: 12 },
  off: { opacity: 0.5 },
  // Shrinks and wraps so a long label at a large text size grows the button instead of overflowing.
  text: { fontFamily: font.uiSemiBold, fontSize: 17, flexShrink: 1, textAlign: 'center' },
});
