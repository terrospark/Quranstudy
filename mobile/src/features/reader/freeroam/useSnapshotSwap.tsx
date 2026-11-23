import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { captureRef } from 'react-native-view-shot';

/** How long the reflowed text gets to lay out under the snapshot before it is uncovered. */
export const SWAP_SETTLE_MS = 140;
const SWAP_FADE_MS = 150;

/**
 * Hides a re-layout behind a still picture of the screen: `run(change)` photographs the host view,
 * lays the photo over it, makes the change underneath, and fades the photo away once the new layout
 * has settled. If the photo can't be taken the change is made straight away.
 */
export function useSnapshotSwap(reduceMotion: boolean) {
  const hostRef = useRef<ComponentRef<typeof View>>(null);
  const [uri, setUri] = useState<string | null>(null);
  const pending = useRef<(() => void) | null>(null);
  const busy = useRef(false);
  const opacity = useSharedValue(1);

  const clear = useCallback(() => {
    setUri(null);
    busy.current = false;
  }, []);

  const run = useCallback(
    (change: () => void) => {
      if (busy.current || !hostRef.current) {
        change();
        return;
      }
      busy.current = true;
      captureRef(hostRef, { format: 'jpg', quality: 0.92, result: 'tmpfile' })
        .then((captured) => {
          pending.current = change;
          opacity.value = 1;
          setUri(captured);
        })
        .catch(() => {
          busy.current = false;
          change();
        });
    },
    [opacity],
  );

  // Once the photo is on screen, make the change beneath it, then uncover the settled result.
  const onPhotoShown = useCallback(() => {
    const change = pending.current;
    pending.current = null;
    if (!change) return;
    change();
    setTimeout(() => {
      if (reduceMotion) {
        clear();
        return;
      }
      opacity.value = withTiming(0, { duration: SWAP_FADE_MS, easing: Easing.out(Easing.quad) }, (finished) => {
        if (finished) runOnJS(clear)();
      });
    }, SWAP_SETTLE_MS);
  }, [clear, opacity, reduceMotion]);

  useEffect(() => () => void (pending.current = null), []);

  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const overlay = uri ? (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, fade]} testID="freeroam-zoom-snapshot">
      <Image source={{ uri }} style={StyleSheet.absoluteFill} onLoad={onPhotoShown} fadeDuration={0} />
    </Animated.View>
  ) : null;

  return { hostRef, overlay, run };
}
