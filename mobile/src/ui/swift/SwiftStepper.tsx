import { copy } from '../../copy';
import { HStack, Spacer, Text } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { useJariya } from '../../theme/theme';
import { SwiftIconButton } from './SwiftIconButton';
import { swiftFont } from './type';

type Props = { label: string; value: number; min: number; max: number; onChange: (v: number) => void };

/** "From ayah 3" with a minus and a plus (44 pt hit areas), clamped to `min..max`. */
export function SwiftStepper({ label, value, min, max, onChange }: Props) {
  const j = useJariya();
  const lower = label.toLowerCase();
  return (
    <HStack spacing={12} alignment="center">
      <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.ink)]}>{`${label} ${value}`}</Text>
      <Spacer />
      <SwiftIconButton hitArea systemImage="minus" label={copy.decreaseItem(lower)} disabled={value <= min} onPress={() => onChange(value - 1)} />
      <SwiftIconButton hitArea systemImage="plus" label={copy.increaseItem(lower)} disabled={value >= max} onPress={() => onChange(value + 1)} />
    </HStack>
  );
}
