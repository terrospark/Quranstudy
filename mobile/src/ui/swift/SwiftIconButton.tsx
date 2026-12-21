import { Button, Image } from '@expo/ui/swift-ui';
import { accessibilityLabel, contentShape, disabled as disabledModifier, frame, shapes } from '@expo/ui/swift-ui/modifiers';
import type { BuiltInModifier } from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';
import { useJariya } from '../../theme/theme';

type Props = {
  systemImage: SFSymbol;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /**
   * Give the button a 44 pt square hit area. A navigation toolbar supplies one itself; anywhere
   * else (a floating bar, a sheet) a bare button is only as big as its glyph.
   */
  hitArea?: boolean;
  /** Optional explicit icon tint (e.g. for dark/light Mushaf pages independent of app theme). */
  color?: string;
  /** Extra modifiers on the button itself (a hint's ring and breath). */
  modifiers?: BuiltInModifier[];
};

const HIT = 44;

/**
 * An icon button. The native button ignores `systemImage` unless it also has a text `label`, so the
 * symbol is its child; `label` is for VoiceOver.
 */
export function SwiftIconButton({ systemImage, label, onPress, disabled, hitArea, color, modifiers }: Props) {
  const j = useJariya();
  return (
    <Button onPress={disabled ? undefined : onPress} modifiers={[accessibilityLabel(label), disabledModifier(!!disabled), ...(modifiers ?? [])]}>
      <Image
        systemName={systemImage}
        size={20}
        color={disabled ? j.muted : (color ?? j.ink)}
        modifiers={hitArea ? [frame({ width: HIT, height: HIT }), contentShape(shapes.rectangle())] : []}
      />
    </Button>
  );
}
