import type { ReactNode } from 'react';
import { Host, HStack } from '@expo/ui/swift-ui';
import { background, cornerRadius, frame, glassEffect, padding } from '@expo/ui/swift-ui/modifiers';
import { useJariya } from '../../../theme/theme';
import { useGlassOn } from '../../../ui/a11y';
import { liquidGlassAvailable } from '../../../ui/native/liquidGlass';

type Props = {
  height: number;
  /** Corner radius of the bar; 0 draws no surface (the header sits on the React Native glass). */
  radius: number;
  /** Fill the width (the header, the pill) or hug the content (the toolbar). */
  fill?: boolean;
  spacing?: number;
  children: ReactNode;
};

/**
 * One small SwiftUI host for a bar of reader chrome, placed by React Native over the list. The
 * bar is Liquid Glass when glass is on, else the solid card colour.
 */
export function ChromeHost({ height, radius, fill = true, spacing = 6, children }: Props) {
  const j = useJariya();
  const glass = useGlassOn() && liquidGlassAvailable();
  const surface =
    radius === 0
      ? []
      : glass
        ? [glassEffect({ glass: { variant: 'regular' }, shape: 'roundedRectangle', cornerRadius: radius })]
        : [background(j.card), cornerRadius(radius)];
  return (
    <Host
      matchContents={fill ? { vertical: true } : true}
      style={fill ? { width: '100%', height } : { height }}
      colorScheme={j.dark ? 'dark' : 'light'}
      seedColor={j.accent}
    >
      <HStack
        testID="chrome-bar"
        spacing={spacing}
        alignment="center"
        modifiers={[padding({ horizontal: 6 }), frame({ height }), ...(fill ? [frame({ maxWidth: Infinity })] : []), ...surface]}
      >
        {children}
      </HStack>
    </Host>
  );
}
