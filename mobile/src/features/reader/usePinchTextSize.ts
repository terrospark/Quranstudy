/* eslint-disable react-hooks/immutability -- Reanimated shared values are written through `.value` by design. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { haptics } from '../../haptics';
import { useA11y } from '../../ui/a11y';
import { FONT_SCALE_MAX, FONT_SCALE_MIN } from './readerSettings';

/** The text size a pinch lands on: any whole percent between the smallest and largest sizes. */
export function pinchedTextSize(start: number, pinch: number): number {
  'worklet';
  const next = Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, start * pinch));
  return Math.round(next * 100) / 100;
}

const RELEASE_SPRING = { damping: 22, stiffness: 340, mass: 0.7 } as const;
const READOUT_LINGER_MS = 650;

/**
 * Pinch the word-by-word reader to size its text. While the fingers are down the page is a scaled
 * preview; on release the size is saved (the same setting as Text size in reader settings) and the
 * words lay out again at it. `readout` is the size to show while it changes, or null.
 */
export function usePinchTextSize(fontScale: number, setFontScale: (scale: number) => void) {
  const { reduceMotion } = useA11y();
  const [readout, setReadout] = useState<number | null>(null);
  const [held, setHeld] = useState(false);
  const committed = useSharedValue(fontScale);
  const previewScale = useSharedValue(1);
  const reduce = useSharedValue(reduceMotion);
  const lastReadout = useSharedValue(0);
  const lastEdge = useSharedValue(false);

  useEffect(() => {
    reduce.value = reduceMotion;
  }, [reduce, reduceMotion]);

  // The new size lays the words out for real, so the preview drops to identity in the same commit.
  useLayoutEffect(() => {
    committed.value = fontScale;
    previewScale.value = 1;
  }, [fontScale, committed, previewScale]);

  useEffect(() => {
    if (held || readout === null) return;
    const timer = setTimeout(() => setReadout(null), READOUT_LINGER_MS);
    return () => clearTimeout(timer);
  }, [held, readout]);

  const show = useCallback((size: number) => {
    setHeld(true);
    setReadout(size);
  }, []);
  const linger = useCallback(() => setHeld(false), []);
  const edge = useCallback(() => void haptics.select(), []);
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
