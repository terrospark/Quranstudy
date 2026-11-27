import { useMemo } from 'react';
import { Host, Picker, Text } from '@expo/ui/swift-ui';
import { Animation, animation, frame, offset, opacity, padding, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { View, useWindowDimensions } from 'react-native';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { swiftFont } from '../../../ui/swift';
import { MODE_SWITCH_HEIGHT, readingModes } from '../ReadingModeSwitch';
import { useReaderSettings, type ReaderLayout } from '../readerSettings';

interface Props {
  /** Shows or hides the switch with the same native spring as the bar above it; omit when it is always shown. */
  revealed?: boolean;
}

/** Study, Mushaf or Free roam as a native segmented control. */
export function ReadingModeSwitchSwift({ revealed }: Props) {
  const j = useJariya();
  const { width } = useWindowDimensions();
  const layout = useReaderSettings((s) => s.layout);
  const setLayout = useReaderSettings((s) => s.setLayout);
  const modifiers = useMemo(
    () => [
      pickerStyle('segmented'),
      padding({ horizontal: 12 }),
      frame({ width, height: MODE_SWITCH_HEIGHT }),
      ...(revealed === undefined
        ? []
        : [opacity(revealed ? 1 : 0), offset({ x: 0, y: revealed ? 0 : -24 }), animation(Animation.snappy(), revealed ? 1 : 0)]),
    ],
    [revealed, width],
  );
  if (revealed === false) {
    // Hidden chrome answers neither touch nor VoiceOver; the space stays so nothing jumps.
    return <View style={{ height: MODE_SWITCH_HEIGHT }} />;
  }
  return (
    <Host testID="reading-mode-switch" style={{ width, height: MODE_SWITCH_HEIGHT }} colorScheme={j.dark ? 'dark' : 'light'} seedColor={j.accent}>
      <Picker label={copy.readingMode} selection={layout} onSelectionChange={(v) => setLayout(v as ReaderLayout)} modifiers={modifiers}>
        {readingModes().map((m) => (
          <Text key={m.value} modifiers={[tag(m.value), swiftFont('uiMedium', 14)]}>
            {m.label}
          </Text>
        ))}
      </Picker>
    </Host>
  );
}
