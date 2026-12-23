import { copy } from '../../copy';
import { useRef, useState } from 'react';
import { I18nManager, Platform, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { AccessibleText as Text } from '../AccessibleText';
import { Host, Slider as SwiftSlider } from '@expo/ui/swift-ui';
import { accessibilityLabel, accessibilityValue, tint } from '@expo/ui/swift-ui/modifiers';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { MAX_FONT_SCALE } from '../../theme/type';
import { size } from '../../theme/scale';

type Props = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  /** The value as read aloud and shown, such as "1.25×". */
  format: (v: number) => string;
};

const KNOB = 24;

/** Snaps to the step and keeps the result inside the track; rounds away float dust. */
export const snapToStep = (v: number, { min, max, step }: Pick<Props, 'min' | 'max' | 'step'>) =>
  Math.round(Math.min(max, Math.max(min, Math.round(v / step) * step)) * 1000) / 1000;

/**
 * The bar and knob on Android. A drag moves the knob from where it is, as on iPhone; it starts only
 * once the finger goes sideways, so a page can still be scrolled from here without changing the value.
 */
function Track(props: Props) {
  const { value, min, max, onChange } = props;
  const j = useJariya();
  const [width, setWidth] = useState(0);
  const drag = useRef({ x: 0, y: 0, from: 0, sent: 0 });
  const down = (e: GestureResponderEvent) => {
    const { pageX: x, pageY: y } = e.nativeEvent;
    drag.current = { x, y, from: value, sent: value };
  };
  const sideways = (e: GestureResponderEvent) => {
    const dx = Math.abs(e.nativeEvent.pageX - drag.current.x);
    return dx > 4 && dx > Math.abs(e.nativeEvent.pageY - drag.current.y);
  };
  const move = (e: GestureResponderEvent) => {
    const room = width - KNOB;
    if (room <= 0) return;
    const dx = (e.nativeEvent.pageX - drag.current.x) * (I18nManager.isRTL ? -1 : 1);
    const next = snapToStep(drag.current.from + (dx / room) * (max - min), props);
    if (next === drag.current.sent) return;
    drag.current.sent = next;
    onChange(next);
  };
  const part = Math.min(1, Math.max(0, (value - min) / (max - min)));
  const start = part * Math.max(0, width - KNOB);
  return (
    <View
      testID="slider-track"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onTouchStart={down}
      onMoveShouldSetResponder={sideways}
      onResponderTerminationRequest={() => false}
      onResponderMove={move}
      style={styles.track}
    >
      <View style={[styles.line, { backgroundColor: j.track }]} />
      <View style={[styles.line, { backgroundColor: j.accent, end: undefined, width: start + KNOB / 2 }]} />
      <View testID="slider-knob" style={[styles.knob, { backgroundColor: j.accent, borderColor: j.card, start }]} />
    </View>
  );
}

/**
 * A native SwiftUI slider on iOS. Elsewhere a minus and a plus, which keep the same role, label
 * and spoken value, around a bar to drag on Android and around the value on the web.
 */
export function Slider(props: Props) {
  const { label, value, min, max, step, onChange, format } = props;
  const j = useJariya();
  const spoken = format(value);

  if (Platform.OS === 'ios') {
    return (
      <Host matchContents={{ vertical: true }} style={{ width: '100%' }} seedColor={j.goldText} colorScheme={j.dark ? 'dark' : 'light'}>
        <SwiftSlider
          value={value}
          min={min}
          max={max}
          step={step}
          onValueChange={(v) => onChange(snapToStep(v, props))}
          modifiers={[tint(j.accent), accessibilityLabel(label), accessibilityValue(spoken)]}
        />
      </Host>
    );
  }

  const nudge = (direction: 1 | -1) => {
    const next = snapToStep(value + direction * step, props);
    if (next === value) return;
    void haptics.select();
    onChange(next);
  };
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: spoken }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      style={styles.row}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.decreaseItem(label)}
        accessibilityState={{ disabled: value <= min }}
        onPress={() => nudge(-1)}
        style={styles.button}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.glyph, { color: j.ink }]}>−</Text>
      </Pressable>
      {Platform.OS === 'android' ? (
        <Track {...props} />
      ) : (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.value, { color: j.ink }]}>
          {spoken}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.increaseItem(label)}
        accessibilityState={{ disabled: value >= max }}
        onPress={() => nudge(1)}
        style={styles.button}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.glyph, { color: j.ink }]}>+</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  button: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  track: { flex: 1, height: 44, justifyContent: 'center' },
  line: { position: 'absolute', start: 0, end: 0, height: 4, borderRadius: 2 },
  knob: { position: 'absolute', width: KNOB, height: KNOB, borderRadius: KNOB / 2, borderWidth: 3 },
  glyph: { fontFamily: font.uiMedium, fontSize: size.title2 },
  value: { fontFamily: font.uiMedium, fontSize: 17 },
});
