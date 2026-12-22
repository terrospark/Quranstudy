import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { Text, VStack } from '@expo/ui/swift-ui';
import {
  background,
  cornerRadius,
  strokeBorder,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { useJariya } from '../../../theme/theme';
import { SwiftButton, swiftFont } from '../../../ui/swift';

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
