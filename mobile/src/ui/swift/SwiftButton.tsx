import { Button, HStack, Image, Text } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled as disabledModifier,
  foregroundStyle,
  frame,
  multilineTextAlignment,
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
  /** Span the available width (default). A button beside another passes false. */
  fill?: boolean;
  /** 'teal' fills with the teal accent (a step forward, like ActionButton's teal tone). Filled only. */
  tone?: 'brown' | 'teal';
};

/** A prominent (filled) or bordered (outlined) capsule button with a 44pt minimum target. */
export function SwiftButton({ label, onPress, variant = 'filled', systemImage, disabled, fill = true, tone = 'brown' }: Props) {
  const j = useJariya();
  const filled = variant === 'filled';
  const teal = filled && tone === 'teal';
  // White on the light teal; the dark page colour on the lighter dark-mode teal.
  const ink = filled ? (teal ? (j.dark ? j.bg : j.card) : j.buttonInk) : j.ink;
  return (
    <Button
      onPress={disabled ? undefined : onPress}
      modifiers={[
        buttonStyle(filled ? 'borderedProminent' : 'bordered'),
        buttonBorderShape('capsule'),
        controlSize('large'),
        tint(filled ? (teal ? j.teal : j.buttonFill) : j.ink),
        accessibilityLabel(label),
        disabledModifier(!!disabled),
      ]}
    >
      {/* The native button only draws systemImage together with a text label, so the pair is built here. */}
      <HStack testID="swift-button-label" spacing={8} alignment="center" modifiers={fill ? [frame({ maxWidth: Infinity })] : []}>
        {systemImage ? <Image systemName={systemImage} size={17} color={ink} /> : null}
        <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(ink), multilineTextAlignment('center')]}>{label}</Text>
      </HStack>
    </Button>
  );
}
