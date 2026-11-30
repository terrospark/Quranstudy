/* eslint-disable react-hooks/immutability -- Reanimated shared values are written through `.value` by design. */
import { useCallback, useLayoutEffect, useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { PINCH_RELEASE_SPRING as RELEASE_SPRING, usePinchReadout } from './pinchReadout';
import { FONT_SCALE_MAX, FONT_SCALE_MIN } from './readerSettings';

/** The text size a pinch lands on: any whole percent between the smallest and largest sizes. */
export function pinchedTextSize(start: number, pinch: number): number {
  'worklet';
  const next = Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, start * pinch));
  return Math.round(next * 100) / 100;
}

const READOUT_LINGER_MS = 650;

/**
 * Pinch the word-by-word reader to size its text. While the fingers are down the page is a scaled
 * preview; on release the size is saved (the same setting as Text size in reader settings) and the
 * words lay out again at it. `readout` is the size to show while it changes, or null.
 */
export function usePinchTextSize(fontScale: number, setFontScale: (scale: number) => void) {
  const { readout, show, linger, tick: edge, reduce } = usePinchReadout(READOUT_LINGER_MS);
  const committed = useSharedValue(fontScale);
  const previewScale = useSharedValue(1);
  const lastReadout = useSharedValue(0);
  const lastEdge = useSharedValue(false);

  // The new size lays the words out for real, so the preview drops to identity in the same commit.
  useLayoutEffect(() => {
    committed.value = fontScale;
    previewScale.value = 1;
  }, [fontScale, committed, previewScale]);

  const commit = useCallback((size: number) => setFontScale(size), [setFontScale]);

  const hasGestureBuilder = typeof Gesture?.Pinch === 'function';
  const gesture = useMemo(() => {
    if (!hasGestureBuilder) return null;
    return Gesture.Pinch()
      .onStart(() => {
        lastReadout.value = committed.value;
        lastEdge.value = false;
        runOnJS(show)(committed.value);
      })
      .onUpdate((e) => {
        const size = pinchedTextSize(committed.value, e.scale);
        if (!reduce.value) previewScale.value = size / committed.value;
        // A tick when the size stops at either end.
        const atEdge = size === FONT_SCALE_MIN || size === FONT_SCALE_MAX;
        if (atEdge && !lastEdge.value) runOnJS(edge)();
        lastEdge.value = atEdge;
        if (size !== lastReadout.value) {
          lastReadout.value = size;
          runOnJS(show)(size);
        }
      })
      .onEnd((e) => {
        const size = pinchedTextSize(committed.value, e.scale);
        if (size === committed.value) previewScale.value = withSpring(1, RELEASE_SPRING);
        else runOnJS(commit)(size);
        runOnJS(linger)();
      })
      .onFinalize((_e, success) => {
        if (success) return;
        previewScale.value = withSpring(1, RELEASE_SPRING);
        runOnJS(linger)();
      });
  }, [hasGestureBuilder, committed, previewScale, reduce, lastReadout, lastEdge, show, linger, edge, commit]);

  const previewStyle = useAnimatedStyle(() => ({ transform: [{ scale: previewScale.value }] }));

  return { gesture, previewStyle, readout };
}
