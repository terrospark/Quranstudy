import type { ReactNode } from 'react';
import { VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityLabel,
  background,
  cornerRadius,
  fixedSize,
  frame,
  glassEffect,
  padding,
  strokeBorder,
} from '@expo/ui/swift-ui/modifiers';
import { useJariya } from '../../theme/theme';
import { tappable } from './tappable';
import { useGlassOn } from '../a11y';
import { liquidGlassAvailable } from '../native/liquidGlass';

type Props = {
  onPress?: () => void;
  /** Read by VoiceOver for a pressable card. */
  label?: string;
  /** A wash behind the card instead of the card colour (the Share banner). */
  tint?: string;
  /** 14 pt padding instead of 20, for small tiles. */
  compact?: boolean;
  /** Marks the card as the chosen one: an accent outline and the selected trait for VoiceOver. */
  selected?: boolean;
  /** Size to the content instead of filling the row: a tile inside a horizontal scroll. */
  hug?: boolean;
  testID?: string;
  children: ReactNode;
};

/** A Sand card: 24 pt corners, the card colour with a hairline border, or Liquid Glass on iOS 26. */
export function SwiftCard({ onPress, label, tint, compact, hug, selected, testID, children }: Props) {
  const j = useJariya();
  const glass = useGlassOn() && liquidGlassAvailable() && !tint;
  const surface = glass
    ? [glassEffect({ glass: { variant: 'regular' }, shape: 'roundedRectangle', cornerRadius: 24 })]
    : [background(tint ?? j.card), cornerRadius(24), strokeBorder({ content: j.cardBorder, style: { lineWidth: 1 }, shape: 'roundedRectangle', cornerRadius: 24 })];
  const a11y = onPress ? tappable(label ?? '', onPress) : label ? [accessibilityElement('ignore'), accessibilityLabel(label)] : [];
  return (
    <VStack
      testID={testID}
      alignment="leading"
      spacing={8}
      modifiers={[
        padding(compact ? { horizontal: 14, vertical: 14 } : { horizontal: 20, vertical: 20 }),
        ...(hug ? [] : [frame({ maxWidth: Infinity, alignment: 'leading' })]),
        ...surface,
        ...a11y,
        ...(selected ? [accessibilityAddTraits(['isSelected']), strokeBorder({ content: j.accent, style: { lineWidth: 2 }, shape: 'roundedRectangle', cornerRadius: 24 })] : []),
        ...(hug ? [fixedSize({ horizontal: true, vertical: false })] : []),
      ]}
    >
      {children}
    </VStack>
  );
}
