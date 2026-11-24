import { useMemo, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Host, HStack } from '@expo/ui/swift-ui';
import { Animation, accessibilityHidden, animation, background, cornerRadius, frame, glassEffect, offset, opacity, padding } from '@expo/ui/swift-ui/modifiers';
import { useA11y, useGlassOn } from '../../../ui/a11y';
import { liquidGlassAvailable } from '../../../ui/native/liquidGlass';

interface Props {
  height: number;
  /** Exact width in points; leave it out for a bar that hugs its buttons. */
  width?: number;
  radius: number;
  /** The colour the glass is stained with. */
  tint: string;
  /** The scheme the glass draws in: dark for white ink, light for dark ink. */
  scheme?: 'light' | 'dark';
  /** Shown or tucked away; the change runs natively as a spring, so it never stutters behind the page. */
  revealed: boolean;
  /** Points the bar slides by when tucked: up for the header, down for the bar. */
  hiddenOffset: number;
  /** Where React Native puts the host. */
  placement?: StyleProp<ViewStyle>;
  testID?: string;
  children: ReactNode;
}

/** Hex colour with an alpha byte, for the glass stain; anything that is not `#RRGGBB` is left alone. */
export const withAlpha = (hex: string, alpha: number) =>
  /^#[0-9a-f]{6}$/i.test(hex) ? `${hex}${Math.round(Math.min(1, Math.max(0, alpha)) * 255).toString(16).padStart(2, '0')}` : hex;

/**
 * A floating bar of Freeroam chrome: one small SwiftUI host, Liquid Glass stained in the Mushaf
 * style's bar colour on iOS 26, a solid capsule of it elsewhere (older iOS, Reduce Transparency).
 */
export function GlassHost({ height, width, radius, tint, scheme = 'dark', revealed, hiddenOffset, placement, testID, children }: Props) {
  const glass = useGlassOn() && liquidGlassAvailable();
  const { reduceMotion } = useA11y();
  const fixed = width !== undefined;
  // The modifier array crosses the native bridge on every render; build it once per state change.
  const modifiers = useMemo(
    () => [
      padding({ horizontal: 8 }),
      ...(fixed ? [frame({ width, height })] : [frame({ height })]),
      glass
        ? glassEffect({ glass: { variant: 'regular', tint: withAlpha(tint, 0.78) }, shape: 'roundedRectangle', cornerRadius: radius })
        : background(tint),
      ...(glass ? [] : [cornerRadius(radius)]),
      opacity(revealed ? 1 : 0),
      // Tucked away means gone for VoiceOver too, so the compact and open bars never both answer.
      accessibilityHidden(!revealed),
      offset({ x: 0, y: revealed ? 0 : hiddenOffset }),
      ...(reduceMotion ? [] : [animation(Animation.snappy(), revealed ? 1 : 0)]),
    ],
    [fixed, glass, height, hiddenOffset, radius, reduceMotion, revealed, tint, width],
  );
  return (
    <Host
      {...(fixed ? {} : { matchContents: true })}
      pointerEvents={revealed ? 'auto' : 'none'}
      style={[fixed ? { width, height } : { height }, placement]}
      colorScheme={scheme}
      seedColor={scheme === 'dark' ? '#FFFFFF' : '#1A140E'}
    >
      <HStack testID={testID} spacing={4} alignment="center" modifiers={modifiers}>
        {children}
      </HStack>
    </Host>
  );
}
