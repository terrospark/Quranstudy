import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { copy } from '../copy';
import { PROGRESS_MS } from '../theme/motion';
import { useJariya } from '../theme/theme';
import { useA11y } from './a11y';
import { radius } from '../theme/scale';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * A shared value that starts at `value` and eases to each new one over PROGRESS_MS on the UI
 * thread, or jumps there under Reduce Motion.
 */
export function useEasedProgress(value: number): SharedValue<number> {
  const { reduceMotion } = useA11y();
  const target = clamp01(value);
  const progress = useSharedValue(target);
  const mounted = useRef(false);
  useEffect(() => {
    // It already starts at the value it mounts with.
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    progress.value = reduceMotion ? target : withTiming(target, { duration: PROGRESS_MS });
  }, [target, reduceMotion, progress]);
  return progress;
}

/** A 3 pt line showing how far through the surah the recitation is, with a marker when asked. */
export function ProgressLine({ value, marker }: { value: number /* 0..1 */; marker?: boolean }) {
  const j = useJariya();
  const progress = useEasedProgress(value);
  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  const dot = useAnimatedStyle(() => ({ left: `${progress.value * 100}%` }));
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={copy.surahProgress}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamp01(value) * 100) }}
      style={[styles.track, { backgroundColor: j.ringTrack }]}
    >
      <Animated.View style={[styles.fill, { backgroundColor: j.accent }, fill]} />
      {marker && <Animated.View testID="progress-marker" style={[styles.marker, { backgroundColor: j.accent }, dot]} />}
    </View>
  );
}

const MARKER = 10;

const styles = StyleSheet.create({
  // The marker is wider than the track, so a marker track does not clip.
  track: { height: 3, borderRadius: 2 },
  fill: { height: 3, borderRadius: 2 },
  marker: { position: 'absolute', top: -3.5, width: MARKER, height: MARKER, borderRadius: radius.pill, marginLeft: -MARKER / 2 },
});
