import { useCallback, useEffect, useState } from 'react';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';
import { haptics } from '../../haptics';
import { useA11y } from '../../ui/a11y';

/** How a pinched preview springs home when the fingers lift without changing the size. */
export const PINCH_RELEASE_SPRING = { damping: 22, stiffness: 340, mass: 0.7 } as const;

export interface PinchReadout {
  /** The size to show while it changes, or null once it has gone. */
  readout: number | null;
  /** The fingers are down and the size is this: show it and keep it up. */
  show: (size: number) => void;
  /** The fingers lifted: let the readout linger a moment, then go. */
  linger: () => void;
  /** A tick for a size the pinch stops at or crosses. */
  tick: () => void;
  /** Reduce Motion, readable from a gesture worklet. */
  reduce: SharedValue<boolean>;
}

/**
 * What every pinch-to-size gesture in the reader shares, whatever it sizes: a readout that stays up
 * while the fingers are down and lingers `lingerMs` after, the tick, and Reduce Motion for worklets.
 */
export function usePinchReadout(lingerMs: number): PinchReadout {
  const { reduceMotion } = useA11y();
  const [readout, setReadout] = useState<number | null>(null);
  const [held, setHeld] = useState(false);
  const reduce = useSharedValue(reduceMotion);

  useEffect(() => {
    reduce.value = reduceMotion;
  }, [reduce, reduceMotion]);

  useEffect(() => {
    if (held || readout === null) return;
    const timer = setTimeout(() => setReadout(null), lingerMs);
    return () => clearTimeout(timer);
  }, [held, readout, lingerMs]);

  const show = useCallback((size: number) => {
    setHeld(true);
    setReadout(size);
  }, []);
  const linger = useCallback(() => setHeld(false), []);
  const tick = useCallback(() => void haptics.select(), []);

  return { readout, show, linger, tick, reduce };
}
