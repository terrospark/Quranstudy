import { useEffect, useState } from 'react';

/**
 * How many of `total` items to render: `first` at once, then `step` more each frame. A long list of native
 * rows built in one go holds the screen blank until the last row is made; built a few at a time, the top
 * shows in the first frame and the rest follows below it.
 */
export function useGrowingCount(total: number, first: number, step: number): number {
  const [count, setCount] = useState(() => Math.min(total, first));
  useEffect(() => {
    if (count >= total) return;
    const frame = requestAnimationFrame(() => setCount((n) => Math.min(total, n + step)));
    return () => cancelAnimationFrame(frame);
  }, [count, total, step]);
  return Math.min(count, total);
}

/**
 * True once the screen has been seen, or once the app has been idle for `afterMs` after mounting: a tab's
 * heavy body is then built ahead, while the learner is elsewhere, and is there when they first open it.
 */
export function useWhenSeenOrIdle(seen: boolean, afterMs: number): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (seen || idle) return;
    let idleId: number | undefined;
    const timer = setTimeout(() => {
      // React Native has requestIdleCallback; Jest's environment does not.
      if (typeof requestIdleCallback === 'function') idleId = requestIdleCallback(() => setIdle(true));
      else setIdle(true);
    }, afterMs);
    return () => {
      clearTimeout(timer);
      if (idleId !== undefined) cancelIdleCallback(idleId);
    };
  }, [seen, idle, afterMs]);
  return seen || idle;
}
