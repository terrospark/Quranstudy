import { Button, HStack, ScrollView, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  buttonBorderShape,
  buttonStyle,
  foregroundStyle,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { swiftFont } from './type';

type Props<T extends string | number> = {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  /** Called only when a different chip is chosen. */
  onChange: (v: T) => void;
};

/** A caption over one row of pill buttons that scrolls sideways; the native twin of `Chips`. */
export function SwiftChips<T extends string | number>({ label, options, value, onChange }: Props<T>) {
  const j = useJariya();
  return (
    <VStack alignment="leading" spacing={8}>
      <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.muted)]}>{label}</Text>
      <ScrollView axes="horizontal" showsIndicators={false}>
        <HStack testID={`chips-${label}`} spacing={8}>
          {options.map((o) => {
            const selected = o.value === value;
            return (
              <Button
                key={String(o.value)}
                onPress={() => {
                  if (selected) return;
                  void haptics.select();
                  onChange(o.value);
                }}
                modifiers={[
                  buttonStyle(selected ? 'borderedProminent' : 'bordered'),
                  buttonBorderShape('capsule'),
                  tint(selected ? j.chipOn : j.ink),
                  accessibilityLabel(o.label),
                  ...(selected ? [accessibilityAddTraits(['isSelected'])] : []),
                ]}
              >
                <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(selected ? j.buttonInk : j.ink)]}>{o.label}</Text>
              </Button>
            );
          })}
        </HStack>
      </ScrollView>
    </VStack>
  );
}
