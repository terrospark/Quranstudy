import { useCallback, useEffect, useMemo, useRef } from 'react';

/**
 * Runs `fn` at once, then at most every `ms` with the newest value, never dropping the last one.
 * A dragged colour redraws the preview through this, so an old phone is not asked to do it per frame.
 */
export function useThrottled<T>(fn: (value: T) => void, ms = 100) {
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waiting = useRef<{ value: T } | null>(null);
  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    waiting.current = null;
  }, []);
  const call = useCallback(
    (value: T) => {
      const send = () => {
        timer.current = null;
        if (!waiting.current) return;
        const next = waiting.current.value;
        waiting.current = null;
        latest.current(next);
        timer.current = setTimeout(send, ms);
      };
      waiting.current = { value };
      if (!timer.current) send();
    },
    [ms],
  );
  /** Stops, and hands over the value still waiting, if there is one. */
  const take = useCallback((): T | null => {
    const late = waiting.current;
    cancel();
    return late ? late.value : null;
  }, [cancel]);
  useEffect(() => cancel, [cancel]);
  return useMemo(() => ({ call, cancel, take }), [call, cancel, take]);
}
