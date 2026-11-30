import { useMemo, type ReactNode } from 'react';
import { Host, HStack } from '@expo/ui/swift-ui';
import {
  Animation,
  animation,
  background,
  cornerRadius,
  frame,
  glassEffect,
  offset,
  opacity,
  padding,
} from '@expo/ui/swift-ui/modifiers';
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
  /**
   * When set, the bar reveals/hides with a native SwiftUI spring instead of a React Native
   * animation: opacity and a small slide run on the UI thread, so the chrome never stutters
   * behind the page. Omit it for chrome that is always shown.
   */
  revealed?: boolean;
  /** Points the bar slides by when hidden (header slides up, the bottom bars slide down). */
  hiddenOffset?: number;
  children: ReactNode;
};

/**
 * One small SwiftUI host for a bar of reader chrome, placed by React Native over the list. The
 * bar is Liquid Glass when glass is on, else the solid card colour.
 */
export function ChromeHost({ height, width, radius, spacing = 6, revealed, hiddenOffset = 24, children }: Props) {
  const j = useJariya();
  const glass = useGlassOn() && liquidGlassAvailable();
  const fixed = width !== undefined;
  // The modifier array crosses the native bridge on every render; build it once per state change.
  const modifiers = useMemo(() => {
    const surface =
      radius === 0
        ? []
        : glass
          ? [glassEffect({ glass: { variant: 'regular' }, shape: 'roundedRectangle', cornerRadius: radius })]
          : [background(j.card), cornerRadius(radius)];
    const reveal = revealed === undefined
      ? []
      : [
          opacity(revealed ? 1 : 0),
          offset({ x: 0, y: revealed ? 0 : hiddenOffset }),
          animation(Animation.snappy(), revealed ? 1 : 0),
        ];
    return [
      // A bar as wide as it is tall is a round button: no side padding to squeeze it.
      ...(fixed && width === height ? [] : [padding({ horizontal: 6 })]),
      ...(fixed ? [frame({ width, height })] : [frame({ height })]),
      ...surface,
      ...reveal,
    ];
  }, [fixed, glass, height, hiddenOffset, j.card, radius, revealed, width]);
  return (
    <Host
      {...(fixed ? {} : { matchContents: true })}
      style={fixed ? { width, height } : { height }}
      colorScheme={j.dark ? 'dark' : 'light'}
      seedColor={j.accent}
    >
      <HStack testID="chrome-bar" spacing={spacing} alignment="center" modifiers={modifiers}>
        {children}
      </HStack>
    </Host>
  );
}
