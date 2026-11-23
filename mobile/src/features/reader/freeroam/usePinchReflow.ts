/* eslint-disable react-hooks/immutability -- Reanimated shared values are written through `.value` by design. */
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { runOnJS, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useA11y } from '../../../ui/a11y';
import { haptics } from '../../../haptics';
import { ZOOM, clampZoom, isFixedPage, snapZoom } from './zoom';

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

const MAX_PREVIEW_BLUR = 4;

/**
 * Pinch to zoom the text. While the fingers are down the page is a scaled, softly blurred preview;
 * on release the zoom is committed and the text reflows crisp at the new size.
 */
export function usePinchReflow() {
  const { reduceMotion } = useA11y();
  const [state, dispatch] = useReducer(zoomReducer, { zoom: 1, showFixedLabel: false });
  const committed = useSharedValue(1);
  const previewScale = useSharedValue(1);
  const previewBlur = useSharedValue(0);
  const reduce = useSharedValue(reduceMotion);
  const zoomRef = useRef(1);

  useEffect(() => {
    reduce.value = reduceMotion;
  }, [reduce, reduceMotion]);

  useEffect(() => {
    zoomRef.current = state.zoom;
    committed.value = state.zoom;
    previewScale.value = 1;
    previewBlur.value = 0;
  }, [state.zoom, committed, previewScale, previewBlur]);

  useEffect(() => {
    if (!state.showFixedLabel) return;
    const timer = setTimeout(() => dispatch({ type: 'hideLabel' }), ZOOM.labelMs);
    return () => clearTimeout(timer);
  }, [state.showFixedLabel]);

  const commit = useCallback((zoom: number) => dispatch({ type: 'commit', zoom }), []);
  const doubleTap = useCallback(() => {
    void haptics.select();
    dispatch({ type: 'doubleTap' });
  }, []);
  const reset = useCallback(() => dispatch({ type: 'reset' }), []);

  const hasGestureBuilder = typeof Gesture?.Pinch === 'function' && typeof Gesture?.Tap === 'function';
  const gesture = useMemo(() => {
    if (!hasGestureBuilder) return null;
    // Called from the gesture callbacks, which run on the UI thread, so it must be a worklet itself.
    const target = (scale: number) => {
      'worklet';
      return Math.min(ZOOM.max, Math.max(ZOOM.min, committed.value * scale));
    };
    const pinch = Gesture.Pinch()
      .onUpdate((e) => {
        const t = target(e.scale);
        previewScale.value = reduce.value ? 1 : t / committed.value;
        previewBlur.value = reduce.value ? 0 : Math.min(MAX_PREVIEW_BLUR, Math.abs(t / committed.value - 1) * 8);
      })
      .onEnd((e) => {
        runOnJS(commit)(target(e.scale));
      });
    const tap = Gesture.Tap()
      .numberOfTaps(2)
      .maxDistance(24)
      .onEnd(() => {
        runOnJS(doubleTap)();
      });
    return Gesture.Simultaneous(pinch, tap);
  }, [commit, committed, doubleTap, hasGestureBuilder, previewBlur, previewScale, reduce]);

  const previewStyle = useAnimatedStyle(() => ({
    transform: [{ scale: previewScale.value }],
    filter: [{ blur: previewBlur.value }],
  }));

  return { zoom: state.zoom, showFixedLabel: state.showFixedLabel, gesture, previewStyle, reset };
}
