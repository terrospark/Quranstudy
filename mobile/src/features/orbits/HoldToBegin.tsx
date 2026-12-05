import { useEffect, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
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
 * The gold button. A short hold makes beginning a small, deliberate act; the fill runs on the UI
 * thread. With a screen reader on it is a plain button, since holding is hard to do there.
 */
export function HoldToBegin({ label, hint, onBegin, testID }: { label: string; hint?: string; onBegin: () => void; testID?: string }) {
  const reader = useScreenReader();
  const fill = useSharedValue(0);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  const done = () => {
    void haptics.complete();
    onBegin();
  };
  const start = () => {
    if (reader) return;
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
        onPress={reader ? done : undefined}
        onAccessibilityTap={done}
        style={styles.button}
      >
        <Animated.View style={[styles.fill, fillStyle]} />
        <Text style={styles.label}>{label}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 56,
    borderRadius: 28,
    backgroundColor: '#E2BC6E',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowColor: '#E8C277',
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.45)' },
  label: { color: '#1D1505', fontFamily: 'Inter-SemiBold', fontSize: 16.5 },
});
