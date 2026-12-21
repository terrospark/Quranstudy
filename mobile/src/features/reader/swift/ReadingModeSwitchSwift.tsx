import { useMemo } from 'react';
import { Host, Picker, Text } from '@expo/ui/swift-ui';
import { Animation, animation, type BuiltInModifier, frame, offset, opacity, padding, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { copy } from '../../../copy';
import { swiftFont } from '../../../ui/swift';
import { GlassHost } from '../freeroam/GlassHost';
import { MODE_SWITCH_HEIGHT, changeReadingMode, readingModes, useModeSwitchTone } from '../ReadingModeSwitch';
import { useReaderSettings, type ReaderLayout } from '../readerSettings';
import { useHintOn } from '../../hints/useHint';
import { useSwiftPulse } from '../../hints/swiftPulse';
import { useContentDimensions } from '../../../ui/primitives/contentWidth';

/** Height of the scrolling Mushaf's floating glass capsule that carries the switch. */
export const MODE_CAPSULE_HEIGHT = 44;

interface Props {
  /** Shows or hides the switch with the same native spring as the bar above it; omit when it is always shown. */
  revealed?: boolean;
  /**
   * The scrolling Mushaf: the switch floats as its own glass capsule, stained like the bar above it, at this
   * place. Leave it out for the switch that sits inside the Study and Mushaf header.
   */
  floating?: { width: number; placement: StyleProp<ViewStyle> };
}

function ModePicker({ modifiers }: { modifiers: BuiltInModifier[] }) {
  const layout = useReaderSettings((s) => s.layout);
  // The ring goes straight after the picker style, so it hugs the picker and not the padding around it.
  const pulse = useSwiftPulse(useHintOn('reader.mode'), 10);
  const all = pulse.length ? [modifiers[0], ...pulse, ...modifiers.slice(1)] : modifiers;
  return (
    <Picker label={copy.readingMode} selection={layout} onSelectionChange={(v) => changeReadingMode(v as ReaderLayout)} modifiers={all}>
      {readingModes().map((m) => (
        <Text key={m.value} modifiers={[tag(m.value), swiftFont('uiMedium', 14)]}>
          {m.label}
        </Text>
      ))}
    </Picker>
  );
}

/** Mushaf or Study as a native segmented control, in the colours of the bar it sits on. */
export function ReadingModeSwitchSwift({ revealed, floating }: Props) {
  const tone = useModeSwitchTone();
  const { width } = useContentDimensions();
  const inline = useMemo(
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
  const capsule = useMemo(() => [pickerStyle('segmented'), frame({ maxWidth: Infinity })], []);

  if (floating) {
    return (
      <GlassHost
        testID="reading-mode-switch"
        width={floating.width}
        height={MODE_CAPSULE_HEIGHT}
        radius={MODE_CAPSULE_HEIGHT / 2}
        tint={tone.track}
        scheme={tone.scheme}
        revealed={revealed ?? true}
        hiddenOffset={-(MODE_CAPSULE_HEIGHT + 120)}
        placement={floating.placement}
      >
        <ModePicker modifiers={capsule} />
      </GlassHost>
    );
  }
  if (revealed === false) {
    // Hidden chrome answers neither touch nor VoiceOver; the space stays so nothing jumps.
    return <View style={{ height: MODE_SWITCH_HEIGHT }} />;
  }
  return (
    <Host testID="reading-mode-switch" style={{ width, height: MODE_SWITCH_HEIGHT }} colorScheme={tone.scheme} seedColor={tone.seed}>
      <ModePicker modifiers={inline} />
    </Host>
  );
}
