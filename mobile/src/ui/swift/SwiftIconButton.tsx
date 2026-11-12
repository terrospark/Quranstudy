import { Button, Image } from '@expo/ui/swift-ui';
import { accessibilityLabel, disabled as disabledModifier } from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';
import { useJariya } from '../../theme/theme';

type Props = { systemImage: SFSymbol; label: string; onPress: () => void; disabled?: boolean };

/**
 * A toolbar icon. The native button ignores `systemImage` unless it also has a text `label`, so the
 * symbol is its child; `label` is for VoiceOver.
 */
export function SwiftIconButton({ systemImage, label, onPress, disabled }: Props) {
  const j = useJariya();
  return (
    <Button onPress={disabled ? undefined : onPress} modifiers={[accessibilityLabel(label), disabledModifier(!!disabled)]}>
      <Image systemName={systemImage} size={20} color={disabled ? j.muted : j.ink} />
    </Button>
  );
}
