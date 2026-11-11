import { Platform } from 'react-native';
import { Host, Picker, Text } from '@expo/ui/swift-ui';
import { font as fontModifier, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { Segmented } from '../Segmented';
import { SegmentedPill } from '../sand/SegmentedPill';

type Props<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  /** Hides the visible caption; the group keeps `label` for screen readers. */
  hideLabel?: boolean;
};

/**
 * A native SwiftUI segmented picker on iOS. Elsewhere the pill (up to three
 * options) or the two-column grid, which keep the same roles and labels.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  hideLabel,
}: Props<T>) {
  const j = useJariya();

  // The fallbacks fire their own selection haptic; only the native picker needs this one.
  const handle = (next: T) => {
    if (next !== value) void haptics.select();
    onChange(next);
  };

  if (Platform.OS !== 'ios') {
    return options.length <= 3 ? (
      <SegmentedPill options={options} value={value} onChange={onChange} label={label} />
    ) : (
      <Segmented options={options} value={value} onChange={onChange} label={label} hideLabel={hideLabel} />
    );
  }

  return (
    <Host matchContents={{ vertical: true }} style={{ width: '100%' }} seedColor={j.goldText} colorScheme={j.dark ? 'dark' : 'light'}>
      <Picker
        modifiers={[pickerStyle('segmented')]}
        label={label}
        selection={value}
        onSelectionChange={handle}
      >
        {options.map((o) => (
          <Text key={o.value} modifiers={[tag(o.value), fontModifier({ family: font.uiMedium, textStyle: 'body' })]}>
            {o.label}
          </Text>
        ))}
      </Picker>
    </Host>
  );
}
