import { useEffect, useState } from 'react';
import { useIsRestoring } from '@tanstack/react-query';

/**
 * The longest the screens wait for the saved answers: a storage read that hangs never holds the
 * screens back. (Requests still wait for the read itself: the library starts none while restoring.)
 */
export const RESTORE_WAIT_MAX_MS = 2500;

/**
 * Whether the saved answers have been read back (or the wait has run out). The screens are held
 * until then behind the opening, so Today first draws with them, never with an empty, loading state.
 */
export function useRestoreSettled(maxMs = RESTORE_WAIT_MAX_MS): boolean {
  const restoring = useIsRestoring();
  const [timedOut, setTimedOut] = useState(false);
  useEffect(() => {
    if (!restoring) return;
    const id = setTimeout(() => setTimedOut(true), maxMs);
    return () => clearTimeout(id);
  }, [restoring, maxMs]);
  return !restoring || timedOut;
}
