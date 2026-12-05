import { useIsFocused } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, AppState } from 'react-native';
import {
  cancelAnimation,
  Easing,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { RING_COUNT } from './model';

const TAU = Math.PI * 2;
/** Seconds per full turn, inner to outer: slow enough to feel still, fast enough to feel alive. */
const PERIODS = [180, 260, 360, 480];

/** OS reduce-motion, kept live (Reanimated only reads it once at start-up). */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduce(v));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

export interface SkyMotion {
  turns: SharedValue<number>[];
  pulse: SharedValue<number>;
  breath: SharedValue<number>;
  moving: boolean;
}

/**
 * The sky's few shared values. Everything runs on the UI thread; nothing here re-renders React per
 * frame. Motion stops when the tab is hidden, the app is in the background, or reduce motion is on.
 */
export function useSkyMotion(): SkyMotion {
  const focused = useIsFocused();
  const appActive = useAppActive();
  const reduce = useReduceMotion();
  const moving = focused && appActive && !reduce;

  const t0 = useSharedValue(0);
  const t1 = useSharedValue(1.1);
  const t2 = useSharedValue(2.3);
  const t3 = useSharedValue(3.7);
  const pulse = useSharedValue(0.6);
  const breath = useSharedValue(1);

  useEffect(() => {
    const all = [t0, t1, t2, t3];
    if (!moving) {
      all.forEach((t) => cancelAnimation(t));
      cancelAnimation(pulse);
      cancelAnimation(breath);
      pulse.value = 0.6;
      breath.value = 1;
      return;
    }
    for (let i = 0; i < RING_COUNT; i++) {
      const t = all[i];
      // Alternate directions; restart from where the ring stopped so it never jumps.
      const dir = i % 2 ? -1 : 1;
      t.value = t.value % TAU;
      t.value = withRepeat(
        withTiming(t.value + dir * TAU, { duration: PERIODS[i] * 1000, easing: Easing.linear }),
        -1,
        false,
      );
    }
    pulse.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.sin) }), -1, true);
    breath.value = withRepeat(withTiming(1.06, { duration: 2400, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => {
      all.forEach((t) => cancelAnimation(t));
      cancelAnimation(pulse);
      cancelAnimation(breath);
    };
    // Shared values are stable refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moving]);

  // One stable object, so the memoised sky is not redrawn when the screen re-renders.
  return useMemo(() => ({ turns: [t0, t1, t2, t3], pulse, breath, moving }), [t0, t1, t2, t3, pulse, breath, moving]);
}
