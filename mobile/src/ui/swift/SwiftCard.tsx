import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { Background, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityLabel,
  background,
  cornerRadius,
  fixedSize,
  frame,
  padding,
  shadow,
  strokeBorder,
} from '@expo/ui/swift-ui/modifiers';
import { shape } from '../../theme/shape';
import { useJariya } from '../../theme/theme';
import { useCardFinish } from '../primitives/finish';
import { tappable } from './tappable';

type Props = {
  onPress?: () => void;
  /** A long press on the same view as the tap (needs `onPress`). */
  onLongPress?: () => void;
  /** Read by VoiceOver for a pressable card. */
  label?: string;
  /** A wash behind the card instead of the card colour (the Share banner). */
  tint?: string;
  /** Tighter padding, for small tiles. */
  compact?: boolean;
  /** Marks the card as the chosen one: an accent outline and the selected trait for VoiceOver. */
  selected?: boolean;
  /** Size to the content instead of filling the row: a tile inside a horizontal scroll. */
  hug?: boolean;
  /** Decoration drawn behind the content and over the card colour (the prayer sky, the hero lattice). */
  backdrop?: ReactNode;
  testID?: string;
  children: ReactNode;
};

/** Card in the shared shape: a hairline border, flat; glossy inside `GlossyCards`. */
export function SwiftCard({ onPress, onLongPress, label, tint, compact, hug, selected, backdrop, testID, children }: Props) {
  const j = useJariya();
  const finish = useCardFinish();
  const pad = compact ? shape.cardPaddingCompact : shape.cardPadding;
  const surface = [
    background(
      finish && !tint
        ? { type: 'linearGradient', colors: finish.fill, startPoint: { x: 0.5, y: 0 }, endPoint: { x: 0.5, y: 1 } }
        : (tint ?? j.card),
    ),
    cornerRadius(shape.cardRadius),
    strokeBorder({
      content: finish ? { type: 'linearGradient', colors: finish.rim, startPoint: { x: 0, y: 0 }, endPoint: { x: 1, y: 1 } } : j.cardBorder,
      style: { lineWidth: finish ? finish.rimWidth : StyleSheet.hairlineWidth },
      shape: 'roundedRectangle',
      cornerRadius: shape.cardRadius,
    }),
    ...(finish?.shadow ? [shadow(finish.shadow)] : []),
  ];
  const a11y = onPress ? tappable(label ?? '', onPress, onLongPress) : label ? [accessibilityElement('ignore'), accessibilityLabel(label)] : [];
  const stack = (
    <VStack
      testID={testID}
      alignment="leading"
      spacing={8}
      modifiers={[
        padding({ horizontal: pad, vertical: pad }),
        ...(hug ? [] : [frame({ maxWidth: Infinity, alignment: 'leading' })]),
        ...(backdrop ? [] : surface),
        ...a11y,
        ...(selected ? [accessibilityAddTraits(['isSelected']), strokeBorder({ content: j.accent, style: { lineWidth: 2 }, shape: 'roundedRectangle', cornerRadius: shape.cardRadius })] : []),
        ...(hug ? [fixedSize({ horizontal: true, vertical: false })] : []),
      ]}
    >
      {children}
    </VStack>
  );
  if (!backdrop) return stack;
  // The card colour goes under the backdrop, and the border over both.
  return (
    <Background modifiers={surface}>
      {stack}
      <Background.Content>{backdrop}</Background.Content>
    </Background>
  );
}
