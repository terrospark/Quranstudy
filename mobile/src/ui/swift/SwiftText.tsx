import { Text, ZStack } from '@expo/ui/swift-ui';
import {
  background,
  clipShape,
  foregroundStyle,
  frame,
  strokeBorder,
} from '@expo/ui/swift-ui/modifiers';
import { useJariya } from '../../theme/theme';
import { scale } from '../../theme/type';
import { swiftFont } from './type';

export function SwiftSectionLabel({ children }: { children: string }) {
  const j = useJariya();
  return <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>{children}</Text>;
}

export function SwiftEditorialHeading({ children }: { children: string }) {
  const j = useJariya();
  return <Text modifiers={[swiftFont('uiSemiBold', scale.heading), foregroundStyle(j.ink)]}>{children}</Text>;
}

export function SwiftNumberMark({ n, size = 28 }: { n: number; size?: number }) {
  const j = useJariya();
  return (
    <ZStack
      alignment="center"
      modifiers={[
        frame({ width: size, height: size }),
        background(j.bg),
        clipShape('circle'),
        strokeBorder({ content: j.soft, style: { lineWidth: 1 }, shape: 'circle' }),
      ]}
    >
      <Text modifiers={[swiftFont('uiMedium', 12), foregroundStyle(j.soft)]}>{String(n)}</Text>
    </ZStack>
  );
}
