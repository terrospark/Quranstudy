import { Button, HStack, Image, Text } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled as disabledModifier,
  foregroundStyle,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';
import { useJariya } from '../../theme/theme';
import { swiftFont } from './type';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'filled' | 'outlined';
  systemImage?: SFSymbol;
  disabled?: boolean;
};

/** The Sand pill button as the system's: prominent (filled) or bordered (outlined), capsule, large. */
export function SwiftButton({ label, onPress, variant = 'filled', systemImage, disabled }: Props) {
  const j = useJariya();
  const filled = variant === 'filled';
  return (
    <Button
      onPress={disabled ? undefined : onPress}
      modifiers={[
        buttonStyle(filled ? 'borderedProminent' : 'bordered'),
        buttonBorderShape('capsule'),
        controlSize('large'),
        tint(filled ? j.buttonFill : j.ink),
        accessibilityLabel(label),
        disabledModifier(!!disabled),
      ]}
    >
      {/* The native button only draws systemImage together with a text label, so the pair is built here. */}
      <HStack spacing={8} alignment="center">
        {systemImage ? <Image systemName={systemImage} size={17} color={filled ? j.buttonInk : j.ink} /> : null}
        <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(filled ? j.buttonInk : j.ink)]}>{label}</Text>
      </HStack>
    </Button>
  );
}
