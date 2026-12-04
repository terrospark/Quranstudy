import { useEffect, useRef } from 'react';

/** Timed reveal steps in ms, per hide unit; the default is the middle one (index 1). */
export const TIMER_STEPS_MS = { word: [2000, 3000, 5000], ayah: [5000, 8000, 12000] } as const;

/**
 * Calls `onTick` every `intervalMs` while `running`. The interval is cleared when `running`
 * turns false, when the interval changes, and on unmount. The caller passes
 * `running = playing && isFocused && !state.complete`.
 */
export function useRevealTimer({ running, intervalMs, onTick }: { running: boolean; intervalMs: number; onTick: () => void }): void {
  const tick = useRef(onTick);
  useEffect(() => {
    tick.current = onTick;
  }, [onTick]);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick.current(), intervalMs);
    return () => clearInterval(id);
  }, [running, intervalMs]);
}
