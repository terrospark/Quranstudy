import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { haptics } from '../../haptics';

export interface AutoSave<T> {
  /** What the sheet shows: the last change, saved or on its way. */
  value: T;
  error: string | null;
  /** Shows a local edit without saving it (typing, or a choice that does not validate yet). */
  edit: (next: T) => void;
  /** Shows the change and saves it, now or after `delayMs` (later changes restart the wait). */
  commit: (next: T, delayMs?: number) => void;
  /** Shows an inline error for a change that was not sent. */
  reject: (message: string) => void;
}

/**
 * Save-as-you-go for a sheet: each change shows at once (optimistic) with a selection
 * haptic, then saves. A failure rolls back to the last saved value and shows the server's
 * message inline. One request runs at a time; a change made meanwhile is sent after it,
 * and a delayed change is flushed when the sheet closes.
 */
export function useAutoSave<T>(
  initial: T,
  save: (value: T) => Promise<unknown>,
  fallback: string,
  /** What makes two values the same save (default: the value itself). */
  keyOf: (value: T) => unknown = (v) => v,
): AutoSave<T> {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef({ save, keyOf, fallback });
  useLayoutEffect(() => {
    latest.current = { save, keyOf, fallback };
  });
  // One controller for the sheet's lifetime; its state is plain fields, not React state.
  const [ctl] = useState(() => {
    let saved = initial;
    let inFlight = false;
    let queued: { value: T } | null = null;
    let waiting: { value: T } | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let mounted = true;
    const same = (a: T, b: T) => {
      const key = latest.current.keyOf;
      return JSON.stringify(key(a)) === JSON.stringify(key(b));
    };
    const run = async (next: T): Promise<void> => {
      if (inFlight) {
        queued = { value: next };
        return;
      }
      if (same(next, saved)) return;
      inFlight = true;
      try {
        await latest.current.save(next);
        saved = next;
      } catch (e) {
        queued = null;
        if (mounted) {
          setValue(saved);
          setError(e instanceof Error ? e.message : latest.current.fallback);
        }
        void haptics.warn();
      } finally {
        inFlight = false;
        const q = queued;
        queued = null;
        if (q) void run(q.value);
      }
    };
    const flush = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      const w = waiting;
      waiting = null;
      if (w) void run(w.value);
    };
    return {
      mount: () => {
        mounted = true;
        return () => {
          mounted = false;
          flush();
        };
      },
      edit: (next: T) => {
        setValue(next);
        setError(null);
      },
      commit: (next: T, delayMs = 0) => {
        setValue(next);
        setError(null);
        // A blur or tap that changes nothing is silent.
        if (!same(next, saved)) void haptics.select();
        if (timer) clearTimeout(timer);
        timer = null;
        if (delayMs > 0) {
          waiting = { value: next };
          timer = setTimeout(flush, delayMs);
          return;
        }
        waiting = null;
        void run(next);
      },
      reject: (message: string) => {
        setError(message);
        void haptics.warn();
      },
    };
  });

  useEffect(() => ctl.mount(), [ctl]);

  return { value, error, edit: ctl.edit, commit: ctl.commit, reject: ctl.reject };
}
