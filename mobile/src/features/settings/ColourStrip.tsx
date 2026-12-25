import { useEffect, useId, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { quranLtr } from '../../ui/quranDirection';

const THUMB = 32;

interface Props {
  label: string;
  /** Where the thumb is, 0 to 1. */
  value: number;
  /** One step for a screen reader's swipe up or down. */
  step: number;
  /** Colours along the strip, evenly spaced. */
  stops: string[];
  /** The colour under the thumb. */
  fill: string;
  /** The value as read aloud. */
  spoken: string;
  onChange: (value: number) => void;
  testID: string;
}

/** One draggable strip of colour. The thumb follows the finger on the UI thread; the page still scrolls. */
export function ColourStrip({ label, value, step, stops, fill, spoken, onChange, testID }: Props) {
  const j = useJariya();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [width, setWidth] = useState(0);
  const at = useSharedValue(value);
  const held = useSharedValue(false);
  useEffect(() => {
    if (!held.get()) at.set(value);
  }, [at, held, value]);

  const gesture = useMemo(() => {
    const travel = Math.max(1, width - THUMB);
    const move = (x: number) => {
      'worklet';
      const next = Math.min(1, Math.max(0, (x - THUMB / 2) / travel));
      at.set(next);
      runOnJS(onChange)(next);
    };
    const pan = Gesture.Pan()
      .activeOffsetX([-4, 4])
      .failOffsetY([-12, 12])
      .onStart((e) => {
        held.set(true);
        move(e.x);
      })
      .onUpdate((e) => move(e.x))
      .onFinalize(() => {
        held.set(false);
      });
    const tap = Gesture.Tap().onEnd((e) => move(e.x));
    return Gesture.Race(pan, tap);
  }, [at, held, onChange, width]);

  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: at.get() * Math.max(0, width - THUMB) }] }));
  const nudge = (by: number) => onChange(Math.min(1, Math.max(0, value + by)));

  return (
    <View style={styles.block}>
      <Text accessible={false} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.soft }]}>
        {label}
      </Text>
      <GestureDetector gesture={gesture}>
        <View
          testID={testID}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ text: spoken }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === 'increment' ? step : -step)}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          // Left to right in Arabic too: the finger's x and the thumb's must agree.
          style={[styles.hit, quranLtr]}
        >
          <View style={[styles.track, { borderColor: j.outline }]}>
            <Svg width="100%" height="100%">
              <Defs>
                <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
                  {stops.map((c, i) => (
                    <Stop key={i} offset={i / (stops.length - 1)} stopColor={c} />
                  ))}
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill={`url(#${id})`} />
            </Svg>
          </View>
          <Animated.View pointerEvents="none" style={[styles.thumb, { backgroundColor: fill, borderColor: j.card, boxShadow: `0 0 0 1.5px ${j.ink}` }, thumb]} />
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 2 },
  label: { fontFamily: font.ui, fontSize: 13 },
  hit: { height: 48, justifyContent: 'center' },
  track: { height: 24, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  thumb: { position: 'absolute', left: 0, width: THUMB, height: THUMB, borderRadius: THUMB / 2, borderWidth: 3 },
});
