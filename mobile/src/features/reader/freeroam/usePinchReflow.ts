/* eslint-disable react-hooks/immutability -- Reanimated shared values are written through `.value` by design. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useA11y } from '../../../ui/a11y';
import { haptics } from '../../../haptics';
import { ZOOM, clampZoom, isFixedPage, rubberBand, snapZoom } from './zoom';

export interface ZoomState {
  zoom: number;
  /** True for a moment after settling on the fixed 15-line page, to show the "15-lines" label. */
  showFixedLabel: boolean;
}

export type ZoomAction = { type: 'commit'; zoom: number } | { type: 'doubleTap' } | { type: 'hideLabel' } | { type: 'reset' };

const land = (zoom: number): ZoomState => ({ zoom, showFixedLabel: isFixedPage(zoom) });

export function zoomReducer(state: ZoomState, action: ZoomAction): ZoomState {
  switch (action.type) {
    case 'commit':
      return land(snapZoom(Math.round(clampZoom(action.zoom) * 100) / 100));
    case 'doubleTap':
      return isFixedPage(state.zoom) ? land(ZOOM.doubleTap) : land(1);
    case 'reset':
      return land(1);
    case 'hideLabel':
      return { ...state, showFixedLabel: false };
  }
}

/** Scale of the live preview while pinching: the ratio of the target zoom to the committed one. */
export function previewScaleFor(reduceMotion: boolean, target: number, committed: number): number {
  return reduceMotion ? 1 : target / committed;
}

const RELEASE_SPRING = { damping: 22, stiffness: 340, mass: 0.7 } as const;
const DOUBLE_TAP_MS = 190;

/** Zoom to the nearest 5%, so the readout changes a few times a second, not every frame. */
const readoutStep = (zoom: number) => {
  'worklet';
  return Math.round(clampZoom(zoom) * 20) / 20;
};

/**
 * -2 at the far end of the overview, -1 in the overview, 0 on the fixed page, 1 while reflowed, 2 at
 * the top of the range: a haptic tick marks each crossing.
 */
const zoneOf = (zoom: number) => {
  'worklet';
  if (zoom >= ZOOM.max) return 2;
  if (zoom <= ZOOM.min) return -2;
  if (zoom < 1 - ZOOM.snapBand) return -1;
  return zoom < ZOOM.fixedPageBelow ? 0 : 1;
};

/**
 * Pinch to zoom the text. While the fingers are down the page is a scaled preview that stays pinned
 * under them and stretches against a rubber band at the ends; on release the zoom is committed and the
 * text reflows crisp at the new size, settling in with a small spring.
 */
export function usePinchReflow() {
  const { reduceMotion } = useA11y();
  const [state, dispatch] = useReducer(zoomReducer, { zoom: 1, showFixedLabel: false });
  const [liveZoom, setLiveZoom] = useState<number | null>(null);
  const [held, setHeld] = useState(false);
  const committed = useSharedValue(1);
  const previewScale = useSharedValue(1);
  // While pinching the old text dims to a ghost; the reflowed text then fades in sharp over it.
  const ghost = useSharedValue(1);
  const reduce = useSharedValue(reduceMotion);
  // The pinch pins the point the fingers started on: `origin` is where they began, `drift` how far the
  // fingers have moved since, and `centre` the middle of the view the scale is taken about.
  const originX = useSharedValue(0);
  const originY = useSharedValue(0);
  const driftX = useSharedValue(0);
  const driftY = useSharedValue(0);
  const centreX = useSharedValue(0);
  const centreY = useSharedValue(0);
  const startScale = useSharedValue(1);
  const zone = useSharedValue(1);
  const lastReadout = useSharedValue(0);

  useEffect(() => {
    reduce.value = reduceMotion;
  }, [reduce, reduceMotion]);

  // A new committed zoom reflows the text at its real size, so the preview transform must drop to
  // identity in the very same commit; a layout effect keeps the two from ever painting apart.
  useLayoutEffect(() => {
    committed.value = state.zoom;
    previewScale.value = 1;
    if (ghost.value < 1) ghost.value = withTiming(1, { duration: ZOOM.ghostFadeInMs, easing: Easing.out(Easing.quad) });
    driftX.value = 0;
    driftY.value = 0;
    originX.value = centreX.value;
    originY.value = centreY.value;
  }, [state.zoom, committed, previewScale, ghost, driftX, driftY, originX, originY, centreX, centreY]);

  useEffect(() => {
    if (!state.showFixedLabel) return;
    const timer = setTimeout(() => dispatch({ type: 'hideLabel' }), ZOOM.labelMs);
    return () => clearTimeout(timer);
  }, [state.showFixedLabel]);

  // The readout stays up while the fingers are down, then lingers a moment and goes.
  useEffect(() => {
    if (held || liveZoom === null) return;
    const timer = setTimeout(() => setLiveZoom(null), ZOOM.hudLingerMs);
    return () => clearTimeout(timer);
  }, [held, liveZoom]);

  const showReadout = useCallback((zoom: number) => {
    setHeld(true);
    setLiveZoom(zoom);
  }, []);
  const lingerReadout = useCallback(() => setHeld(false), []);
  const crossing = useCallback(() => void haptics.select(), []);
  const commit = useCallback((zoom: number) => dispatch({ type: 'commit', zoom }), []);
  const doubleTap = useCallback(() => {
    void haptics.select();
    dispatch({ type: 'doubleTap' });
  }, []);
  const reset = useCallback(() => dispatch({ type: 'reset' }), []);

  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      centreX.value = event.nativeEvent.layout.width / 2;
      centreY.value = event.nativeEvent.layout.height / 2;
    },
    [centreX, centreY],
  );

  const hasGestureBuilder = typeof Gesture?.Pinch === 'function' && typeof Gesture?.Tap === 'function';
  const gesture = useMemo(() => {
    if (!hasGestureBuilder) return null;
    // These run on the UI thread, so everything they call is a worklet.
    const rawZoom = (scale: number) => {
      'worklet';
      return committed.value * startScale.value * scale;
    };
    const settleBack = () => {
      'worklet';
      previewScale.value = withSpring(1, RELEASE_SPRING);
      ghost.value = withTiming(1, { duration: ZOOM.ghostFadeInMs });
      driftX.value = withTiming(0, { duration: 160, easing: Easing.out(Easing.cubic) });
      driftY.value = withTiming(0, { duration: 160, easing: Easing.out(Easing.cubic) });
    };

    const pinch = Gesture.Pinch()
      .onStart((e) => {
        cancelAnimation(previewScale);
        cancelAnimation(ghost);
        if (!reduce.value) ghost.value = withTiming(ZOOM.ghostOpacity, { duration: 120 });
        cancelAnimation(driftX);
        cancelAnimation(driftY);
        startScale.value = previewScale.value;
        originX.value = e.focalX;
        originY.value = e.focalY;
        driftX.value = 0;
        driftY.value = 0;
        zone.value = zoneOf(rawZoom(1));
        lastReadout.value = readoutStep(rawZoom(1));
        runOnJS(showReadout)(lastReadout.value);
      })
      .onUpdate((e) => {
        const raw = rawZoom(e.scale);
        const shown = rubberBand(raw);
        if (!reduce.value) {
          const scale = shown / committed.value;
          previewScale.value = scale;
          driftX.value = e.focalX - originX.value;
          driftY.value = e.focalY - originY.value;
        }
        const nextZone = zoneOf(raw);
        if (nextZone !== zone.value) {
          zone.value = nextZone;
          runOnJS(crossing)();
        }
        const step = readoutStep(raw);
        if (step !== lastReadout.value) {
          lastReadout.value = step;
          runOnJS(showReadout)(step);
        }
      })
      .onEnd((e) => {
        const final = snapZoom(Math.round(clampZoom(rawZoom(e.scale)) * 100) / 100);
        if (Math.abs(final - committed.value) < 0.005) {
          // Nothing to reflow, so let the stretched page spring home.
          settleBack();
        } else {
          runOnJS(commit)(final);
        }
        runOnJS(lingerReadout)();
      })
      .onFinalize((_e, success) => {
        if (!success) {
          settleBack();
          runOnJS(lingerReadout)();
        }
      });

    const tap = Gesture.Tap()
      .numberOfTaps(2)
      .maxDistance(24)
      .onEnd((e, success) => {
        if (!success) return;
        if (reduce.value) {
          runOnJS(doubleTap)();
          return;
        }
        // Grow or shrink the page about the tapped point, then reflow it at the new size.
        // From the fixed page or the overview it zooms in to read; from reflowed text, back to the page.
        const next = isFixedPage(committed.value) ? ZOOM.doubleTap : 1;
        cancelAnimation(previewScale);
        startScale.value = 1;
        originX.value = e.x;
        originY.value = e.y;
        driftX.value = 0;
        driftY.value = 0;
        runOnJS(showReadout)(readoutStep(next));
        ghost.value = withTiming(ZOOM.ghostOpacity, { duration: DOUBLE_TAP_MS });
        previewScale.value = withTiming(
          next / committed.value,
          { duration: DOUBLE_TAP_MS, easing: Easing.out(Easing.cubic) },
          (finished) => {
            if (finished) {
              runOnJS(doubleTap)();
              runOnJS(lingerReadout)();
            }
          },
        );
      });
    return Gesture.Simultaneous(pinch, tap);
  }, [
    commit,
    committed,
    crossing,
    doubleTap,
    driftX,
    driftY,
    ghost,
    hasGestureBuilder,
    lastReadout,
    lingerReadout,
    originX,
    originY,
    previewScale,
    reduce,
    showReadout,
    startScale,
    zone,
  ]);

  const previewStyle = useAnimatedStyle(() => {
    const scale = previewScale.value;
    return {
      opacity: ghost.value,
      transform: [
        // Scaling about the view's middle, then sliding so the touched point stays under the fingers.
        { translateX: driftX.value + (originX.value - centreX.value) * (1 - scale) },
        { translateY: driftY.value + (originY.value - centreY.value) * (1 - scale) },
        { scale },
      ],
    };
  });

  const hudZoom = liveZoom ?? (state.showFixedLabel ? 1 : null);
  return { zoom: state.zoom, showFixedLabel: state.showFixedLabel, hudZoom, gesture, previewStyle, onLayout, reset };
}
