import type { ReactNode } from 'react';
import { Host, HStack } from '@expo/ui/swift-ui';
import { background, cornerRadius, frame, glassEffect, padding } from '@expo/ui/swift-ui/modifiers';
import { useJariya } from '../../../theme/theme';
import { useGlassOn } from '../../../ui/a11y';
import { liquidGlassAvailable } from '../../../ui/native/liquidGlass';

type Props = {
  height: number;
  /**
   * The bar's exact width in points. Give it whenever the width is known: a host sized by a
   * percentage came out half-width on the device. Leave it out only for a bar that hugs its
   * buttons (the open toolbar).
   */
  width?: number;
  /** Corner radius of the bar; 0 draws no surface (the header sits on the React Native glass). */
  radius: number;
  spacing?: number;
  children: ReactNode;
};

/**
 * One small SwiftUI host for a bar of reader chrome, placed by React Native over the list. The
 * bar is Liquid Glass when glass is on, else the solid card colour.
 */
export function ChromeHost({ height, width, radius, spacing = 6, children }: Props) {
  const j = useJariya();
  const glass = useGlassOn() && liquidGlassAvailable();
  const fixed = width !== undefined;
  const surface =
    radius === 0
      ? []
      : glass
        ? [glassEffect({ glass: { variant: 'regular' }, shape: 'roundedRectangle', cornerRadius: radius })]
        : [background(j.card), cornerRadius(radius)];
  return (
    <Host
      {...(fixed ? {} : { matchContents: true })}
      style={fixed ? { width, height } : { height }}
      colorScheme={j.dark ? 'dark' : 'light'}
      seedColor={j.accent}
    >
      <HStack
        testID="chrome-bar"
        spacing={spacing}
        alignment="center"
        modifiers={[
          // A bar as wide as it is tall is a round button: no side padding to squeeze it.
          ...(fixed && width === height ? [] : [padding({ horizontal: 6 })]),
          ...(fixed ? [frame({ width, height })] : [frame({ height })]),
          ...surface,
        ]}
      >
        {children}
      </HStack>
    </Host>
  );
}
