import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../AccessibleText';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { haptics } from '../../haptics';
import { useA11y } from '../a11y';
import { type as font } from '../../theme/type';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';

type Props<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
};

const PAD = 4;

export function ChoicePill<T extends string>({ options, value, onChange, label }: Props<T>) {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const [width, setWidth] = useState(0);
  const n = Math.max(options.length, 1);
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const segW = Math.max(0, (width - 2 * PAD) / n);
  const x = useSharedValue(index * segW);

  const placed = useRef(false);
  useEffect(() => {
    const to = index * segW;
    if (!placed.current) {
      // First measurement: put the pill in place with no slide.
      x.value = to;
      if (segW > 0) placed.current = true;
      return;
    }
    x.value = reduceMotion ? to : withTiming(to, { duration: 200 });
  }, [index, segW, reduceMotion, x]);

  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View
      testID="segmented-pill"
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: j.track }]}
    >
      <Animated.View
        testID="segmented-pill-selected"
        pointerEvents="none"
        style={[styles.pill, { width: segW, backgroundColor: j.buttonFill, borderColor: j.buttonFill }, pill]}
      />
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) void haptics.select();
              onChange(o.value);
            }}
            style={styles.segment}
          >
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={[styles.text, { color: selected ? j.buttonInk : j.ink, fontFamily: selected ? font.uiSemiBold : font.uiMedium }]}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { minHeight: 52, borderRadius: 999, flexDirection: 'row', padding: PAD },
  pill: { borderWidth: 1, position: 'absolute', top: PAD, bottom: PAD, left: PAD, borderRadius: 999 },
  segment: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  text: { fontSize: 15 },
});
