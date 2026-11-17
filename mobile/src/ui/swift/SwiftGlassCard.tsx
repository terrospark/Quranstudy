import type { ReactNode } from 'react';
import { VStack } from '@expo/ui/swift-ui';
import type { ShapeStyle } from '@expo/ui/swift-ui/modifiers';
import {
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
import { useLiquidGlass } from '../native/liquidGlass';
import { tappable } from './tappable';

type Props = {
  onPress?: () => void;
  label?: string;
  compact?: boolean;
  /** Size to the content instead of filling the row (a tile in a horizontal scroll). */
  hug?: boolean;
  radius?: number;
  surface?: ShapeStyle;
  testID?: string;
  children: ReactNode;
};

/**
 * A card that is Liquid Glass on iOS 26 when glass is on, and the plain hairline card otherwise.
 * SwiftCard stays solid; use this where the Read tab should feel like glass over the page.
 */
export function SwiftGlassCard({ onPress, label, compact, hug, radius = 20, surface: surfaceStyle, testID, children }: Props) {
  const j = useJariya();
  const glass = useLiquidGlass();
  const surface = surfaceStyle
    ? [
        background(surfaceStyle),
        cornerRadius(radius),
        strokeBorder({ content: j.cardBorder, style: { lineWidth: 1 }, shape: 'roundedRectangle', cornerRadius: radius }),
      ]
    : glass
    ? [glassEffect({ glass: { variant: 'regular' }, shape: 'roundedRectangle', cornerRadius: radius })]
    : [
        background(j.card),
        cornerRadius(radius),
        strokeBorder({ content: j.cardBorder, style: { lineWidth: 1 }, shape: 'roundedRectangle', cornerRadius: radius }),
      ];
  const a11y = onPress ? tappable(label ?? '', onPress) : label ? [accessibilityElement('ignore'), accessibilityLabel(label)] : [];
  return (
    <VStack
      testID={testID}
      alignment="leading"
      spacing={8}
      modifiers={[
        padding(compact ? { horizontal: 14, vertical: 14 } : { horizontal: 18, vertical: 18 }),
        ...(hug ? [] : [frame({ maxWidth: Infinity, alignment: 'leading' })]),
        ...surface,
        ...a11y,
        ...(hug ? [fixedSize({ horizontal: true, vertical: false })] : []),
      ]}
    >
      {children}
    </VStack>
  );
}
