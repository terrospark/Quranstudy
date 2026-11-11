import type { ReactNode } from 'react';
import { VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  background,
  cornerRadius,
  frame,
  glassEffect,
  onTapGesture,
  padding,
  strokeBorder,
} from '@expo/ui/swift-ui/modifiers';
import { useJariya } from '../../theme/theme';
import { useGlassOn } from '../a11y';
import { liquidGlassAvailable } from '../native/liquidGlass';

type Props = {
  onPress?: () => void;
  /** Read by VoiceOver for a pressable card. */
  label?: string;
  /** A wash behind the card instead of the card colour (the Share banner). */
  tint?: string;
  testID?: string;
  children: ReactNode;
};

/** A Sand card: 24 pt corners, the card colour with a hairline border, or Liquid Glass on iOS 26. */
export function SwiftCard({ onPress, label, tint, testID, children }: Props) {
  const j = useJariya();
  const glass = useGlassOn() && liquidGlassAvailable() && !tint;
  const surface = glass
    ? [glassEffect({ glass: { variant: 'regular' }, shape: 'roundedRectangle' })]
    : [background(tint ?? j.card), cornerRadius(24), strokeBorder({ content: j.cardBorder, style: { lineWidth: 1 }, shape: 'roundedRectangle', cornerRadius: 24 })];
  const action = onPress ? [onTapGesture(onPress), accessibilityAddTraits(['isButton'])] : [];
  return (
    <VStack
      testID={testID}
      alignment="leading"
      spacing={8}
      modifiers={[
        padding({ horizontal: 20, vertical: 20 }),
        frame({ maxWidth: Infinity, alignment: 'leading' }),
        ...surface,
        ...action,
        ...(label ? [accessibilityLabel(label)] : []),
      ]}
    >
      {children}
    </VStack>
  );
}
