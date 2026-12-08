import type { ReactNode } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { Text, VStack } from '@expo/ui/swift-ui';
import {
  background,
  cornerRadius,
  font,
  strokeBorder,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { arabicLineHeight } from '../../../theme/arabicLine';
import { quranLtr } from '../../../ui/quranDirection';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE } from '../../../theme/type';
import { arabicA11y } from '../../../ui/a11y';
import { AccessibleText } from '../../../ui/AccessibleText';
import { SwiftButton, SwiftRNHostView, swiftFont } from '../../../ui/swift';

/** Amiri Quran as a SwiftUI font, scaled with Dynamic Type up to the app's cap (native option labels). */
export function arabicFont(size: number) {
  return font({
    family: 'AmiriQuran',
    size: size * Math.min(PixelRatio.getFontScale(), MAX_FONT_SCALE),
  });
}

/**
 * Arabic drawn by React Native in a host that takes its height from the text, so the marks above
 * and below never clip (line height 2 × size) and long lines wrap right to left.
 */
export function HostedArabic({
  text,
  size,
  color,
  align = 'center',
  passThrough,
}: {
  text: string;
  size: number;
  color?: string;
  /** 'left' is the reading side of the interface: it mirrors in the Arabic interface, as it should. */
  align?: 'center' | 'right' | 'left';
  /** Inside a tappable SwiftUI row: touches fall through the text to the row. */
  passThrough?: boolean;
}) {
  const j = useJariya();
  return (
    <SwiftRNHostView>
      <View pointerEvents={passThrough ? 'none' : 'auto'}>
        <AccessibleText
          {...arabicA11y}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={{
            fontFamily: 'AmiriQuran',
            fontSize: size,
            lineHeight: arabicLineHeight(size),
            writingDirection: 'rtl',
            textAlign: align,
            color: color ?? j.ink,
            // Right-aligned Arabic stays on the right in the Arabic interface too.
            ...(align === 'right' ? quranLtr : null),
          }}
        >
          {text}
        </AccessibleText>
      </View>
    </SwiftRNHostView>
  );
}

/** A friendly line and one way forward, for the phases with nothing to practise (or a failed load). */
export function SwiftMessage({
  text,
  action,
  onAction,
  variant = 'filled',
  secondary,
}: {
  text: string;
  action: string;
  onAction: () => void;
  variant?: 'filled' | 'outlined';
  secondary?: ReactNode;
}) {
  const j = useJariya();
  return (
    <VStack spacing={16} modifiers={[frame({ maxWidth: Infinity }), padding({ top: 32 })]}>
      <Text
        modifiers={[swiftFont('reading', 20, text), foregroundStyle(j.soft), multilineTextAlignment('center'), frame({ maxWidth: Infinity })]}
      >
        {text}
      </Text>
      <SwiftButton label={action} variant={variant} onPress={onAction} />
      {secondary}
    </VStack>
  );
}

/** The RN Card's surface as SwiftUI modifiers: card colour, a 16 pt radius and a hairline border. */
export function cardSurface(j: ReturnType<typeof useJariya>, border?: string) {
  return [
    background(j.card),
    cornerRadius(16),
    strokeBorder({
      content: border ?? j.cardBorder,
      style: { lineWidth: StyleSheet.hairlineWidth },
      shape: 'roundedRectangle',
      cornerRadius: 16,
    }),
  ];
}
