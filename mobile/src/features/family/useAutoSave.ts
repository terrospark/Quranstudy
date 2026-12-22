import { errorText } from '../../api/errorText';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { haptics } from '../../haptics';

export interface AutoSave<T> {
  /** What the sheet shows: the last change, saved or on its way. */
  value: T;
  error: string | null;
  /**
   * Shows a local edit without saving it yet (typing, or a choice that does not validate yet).
   * If the sheet closes before a commit, the last edit is saved then, when `validate` passes.
   */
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
 * and a delayed change or an uncommitted valid edit is saved when the sheet closes.
 */
export interface AutoSaveOptions<T> {
  /** What makes two values the same save (default: the value itself). */
  keyOf?: (value: T) => unknown;
  /** Whether an uncommitted edit may be saved on close (default: never). */
  validate?: (value: T) => boolean;
}

export function useAutoSave<T>(
  initial: T,
  save: (value: T) => Promise<unknown>,
  fallback: string,
  { keyOf = (v) => v, validate = () => false }: AutoSaveOptions<T> = {},
): AutoSave<T> {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef({ save, keyOf, validate, fallback });
  useLayoutEffect(() => {
    latest.current = { save, keyOf, validate, fallback };
  });
  // One controller for the sheet's lifetime; its state is plain fields, not React state.
  const [ctl] = useState(() => {
    let saved = initial;
    let inFlight = false;
    let queued: { value: T } | null = null;
    let waiting: { value: T } | null = null;
    let edited: { value: T } | null = null;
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
        edited = null;
        if (mounted) {
          setValue(saved);
          setError(errorText(e, latest.current.fallback));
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
          // Closed mid-edit (swipe or back before the field ended editing): keep a valid edit.
          const e = edited;
          edited = null;
          if (e && latest.current.validate(e.value)) void run(e.value);
        };
      },
      edit: (next: T) => {
        edited = { value: next };
        setValue(next);
        setError(null);
      },
      commit: (next: T, delayMs = 0) => {
        edited = null;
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
