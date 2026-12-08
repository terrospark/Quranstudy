/* eslint-disable react-hooks/immutability -- Reanimated shared values are written through `.value` by design. */
/* eslint-disable react-hooks/refs -- the gesture callbacks read the options ref when a gesture ends, never during render. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { haptics } from '../../../haptics';
import { useA11y } from '../../../ui/a11y';
import { PINCH_RELEASE_SPRING as RELEASE_SPRING } from '../pinchReadout';
import { ZOOM, clampZoom, isFixedPage, isOverview, landingZoom, rubberBand } from './zoom';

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
      return land(landingZoom(action.zoom));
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

const DOUBLE_TAP_MS = 190;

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

/** The zoom readout, driven on the UI thread so a pinch never re-renders the reader. */
export interface ZoomHud {
  /** The zoom the readout names. */
  zoom: SharedValue<number>;
  /** 0 when the readout is away, 1 when it is up. */
  opacity: SharedValue<number>;
}

export interface PinchReflowOptions {
  /**
   * Called on the JS thread just before a new zoom is committed, with the y (in the list view) of
   * the point the pinch was pinned on, and the y it sits at under the fingers now. The reader notes
   * what text is there, so it can bring it back under the fingers once the text has reflowed.
   */
  onBeforeCommit?: (pinnedY: number, fingerY: number) => void;
  /**
   * Called right after the reflowed text is committed; the text stays a dim ghost until the promise
   * settles (the reader has scrolled it back under the fingers), then fades in sharp.
   */
  onCommitted?: () => Promise<void> | void;
}

const HUD_IN_MS = 140;
const HUD_OUT_MS = 260;

/**
 * Pinch to zoom the text. While the fingers are down the page is a scaled preview that stays pinned
 * under them and stretches against a rubber band at the ends; on release the zoom is committed and the
 * text reflows crisp at the new size, then fades in where the fingers left it.
 *
 * Nothing in the gesture touches React state except a crossing tick and the pinching flag at the
 * start and end: the preview, the readout and its text all run on the UI thread.
 */
export function usePinchReflow(options: PinchReflowOptions = {}) {
  const { reduceMotion } = useA11y();
  const reduce = useSharedValue(reduceMotion);
  useEffect(() => {
    reduce.value = reduceMotion;
  }, [reduce, reduceMotion]);
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const [state, dispatch] = useReducer(zoomReducer, { zoom: 1, showFixedLabel: false });
  // True from the moment the fingers land until the readout has gone; the Translation card steps aside.
  const [pinching, setPinching] = useState(false);
  const committed = useSharedValue(1);
  const previewScale = useSharedValue(1);
  // While pinching the old text dims to a ghost; the reflowed text then fades in sharp over it.
  const ghost = useSharedValue(1);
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
  const hudZoom = useSharedValue(1);
  const hudOpacity = useSharedValue(0);

  // A new committed zoom reflows the text at its real size, so the preview transform must drop to
  // identity in the very same commit; a layout effect keeps the two from ever painting apart.
  useLayoutEffect(() => {
    committed.value = state.zoom;
    previewScale.value = 1;
    driftX.value = 0;
    driftY.value = 0;
    originX.value = centreX.value;
    originY.value = centreY.value;
    const fadeIn = () => {
      if (ghost.value < 1) ghost.value = withTiming(1, { duration: ZOOM.ghostFadeInMs, easing: Easing.out(Easing.quad) });
    };
    const settled = optionsRef.current.onCommitted?.();
    if (settled) void settled.then(fadeIn, fadeIn);
    else fadeIn();
  }, [state.zoom, committed, previewScale, ghost, driftX, driftY, originX, originY, centreX, centreY]);

  const commit = useCallback((zoom: number, pinnedY: number, fingerY: number) => {
    optionsRef.current.onBeforeCommit?.(pinnedY, fingerY);
    dispatch({ type: 'commit', zoom });
  }, []);
  const doubleTap = useCallback((pinnedY: number) => {
    void haptics.select();
    optionsRef.current.onBeforeCommit?.(pinnedY, pinnedY);
    dispatch({ type: 'doubleTap' });
  }, []);
  const reset = useCallback(() => dispatch({ type: 'reset' }), []);
  const crossing = useCallback(() => void haptics.select(), []);
  const pinchDone = useCallback(() => setPinching(false), []);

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
    const showHud = (zoom: number) => {
      'worklet';
      hudZoom.value = zoom;
      if (hudOpacity.value < 1) {
        cancelAnimation(hudOpacity);
        hudOpacity.value = withTiming(1, { duration: HUD_IN_MS });
      }
    };
    // Once the fingers lift the readout lingers, then fades; landing on the printed page it names the
    // page type a little longer.
    const lingerHud = (landed: number) => {
      'worklet';
      const onPage = isFixedPage(landed) && !isOverview(landed);
      if (onPage) hudZoom.value = 1;
      hudOpacity.value = withDelay(
        onPage ? ZOOM.labelMs : ZOOM.hudLingerMs,
        withTiming(0, { duration: HUD_OUT_MS }, (finished) => {
          if (finished) runOnJS(pinchDone)();
        }),
      );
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
        showHud(rawZoom(1));
        runOnJS(setPinching)(true);
      })
      .onUpdate((e) => {
        const raw = rawZoom(e.scale);
        const shown = rubberBand(raw);
        if (!reduce.value) {
          previewScale.value = shown / committed.value;
          driftX.value = e.focalX - originX.value;
          driftY.value = e.focalY - originY.value;
        }
        const nextZone = zoneOf(raw);
        if (nextZone !== zone.value) {
          zone.value = nextZone;
          runOnJS(crossing)();
        }
        // In 5% steps, so the number reads steadily instead of flickering every frame.
        hudZoom.value = Math.round(clampZoom(raw) * 20) / 20;
      })
      .onEnd((e) => {
        const final = landingZoom(rawZoom(e.scale));
        if (Math.abs(final - committed.value) < 0.005) {
          // Nothing to reflow, so let the stretched page spring home.
          settleBack();
        } else {
          runOnJS(commit)(final, originY.value, originY.value + driftY.value);
        }
        lingerHud(final);
      })
      .onFinalize((_e, success) => {
        if (!success) {
          settleBack();
          lingerHud(committed.value);
        }
      });

    const tap = Gesture.Tap()
      .numberOfTaps(2)
      .maxDistance(24)
      .onEnd((e, success) => {
        if (!success) return;
        // From the fixed page or the overview it zooms in to read; from reflowed text, back to the page.
        const next = isFixedPage(committed.value) ? ZOOM.doubleTap : 1;
        showHud(next);
        runOnJS(setPinching)(true);
        if (reduce.value) {
          runOnJS(doubleTap)(e.y);
          lingerHud(next);
          return;
        }
        // Grow or shrink the page about the tapped point, then reflow it at the new size.
        cancelAnimation(previewScale);
        startScale.value = 1;
        originX.value = e.x;
        originY.value = e.y;
        driftX.value = 0;
        driftY.value = 0;
        ghost.value = withTiming(ZOOM.ghostOpacity, { duration: DOUBLE_TAP_MS });
        previewScale.value = withTiming(
          next / committed.value,
          { duration: DOUBLE_TAP_MS, easing: Easing.out(Easing.cubic) },
          (finished) => {
            if (finished) runOnJS(doubleTap)(e.y);
          },
        );
        lingerHud(next);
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
    hudOpacity,
    hudZoom,
    originX,
    originY,
    pinchDone,
    previewScale,
    reduce,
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

  const hud = useMemo<ZoomHud>(() => ({ zoom: hudZoom, opacity: hudOpacity }), [hudZoom, hudOpacity]);
  return { zoom: state.zoom, pinching, hud, gesture, previewStyle, onLayout, reset };
}
