import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../AccessibleText';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { haptics } from '../../haptics';
import { isRtl } from '../../i18n/language';
import { useLanguageCode } from '../../i18n/store';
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

  // The first choice sits on the right in Arabic, so the pill starts there and slides left.
  const towards = isRtl(useLanguageCode()) ? -1 : 1;
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * towards }] }), [towards]);

  return (
    <View
      testID="segmented-pill"
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: j.track }]}
    >
      {/* A row of its own, so the pill starts on the reading side by layout, on phones and the web alike. */}
      <View pointerEvents="none" style={styles.rail}>
        <Animated.View
          testID="segmented-pill-selected"
          style={[styles.pill, { width: segW, backgroundColor: j.buttonFill, borderColor: j.goldText }, pill]}
        />
      </View>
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
  rail: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, padding: PAD, flexDirection: 'row' },
  pill: { borderWidth: 1, borderRadius: 999 },
  segment: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  text: { fontSize: 15 },
});
