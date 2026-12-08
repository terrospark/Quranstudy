import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { haptics } from '../../haptics';

const HOLD_MS = 700;

function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((v) => alive && setOn(v));
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return on;
}

/**
 * The main button. A short hold makes beginning a small, deliberate act; the fill runs on the UI
 * thread. With a screen reader on it is a plain button, since holding is hard to do there.
 */
export function HoldToBegin({
  label,
  hint,
  onBegin,
  testID,
  fill: colour,
  ink,
  hold = true,
}: {
  label: string;
  hint?: string;
  onBegin: () => void;
  testID?: string;
  /** Button colour and its text: the theme's button colours, so the learner's accent shows here. */
  fill: string;
  ink: string;
  /** False for a plain tap, for buttons that only open a screen (holding is for beginning a session). */
  hold?: boolean;
}) {
  const reader = useScreenReader();
  const fill = useSharedValue(0);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  const done = () => {
    void haptics.complete();
    onBegin();
  };
  const tap = reader || !hold;
  const start = () => {
    if (tap) return;
    fill.value = withTiming(1, { duration: HOLD_MS, easing: Easing.linear }, (finished) => {
      if (finished) runOnJS(done)();
    });
  };
  const release = () => {
    cancelAnimation(fill);
    fill.value = withTiming(0, { duration: 200 });
  };

  return (
    <View>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={hint}
        onPressIn={start}
        onPressOut={release}
        onPress={tap ? done : undefined}
        onAccessibilityTap={done}
        style={[styles.button, { backgroundColor: colour, shadowColor: colour }]}
      >
        <Animated.View style={[styles.fill, { backgroundColor: ink }, fillStyle]} />
        <Text style={[styles.label, { color: ink }]}>{label}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, opacity: 0.22 },
  label: { fontFamily: 'Inter-SemiBold', fontSize: 16.5 },
});
