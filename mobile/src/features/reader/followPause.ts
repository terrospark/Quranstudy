import { useMemo, useRef } from 'react';

/** After the Learner scrolls by hand, the reader stops following the recitation this long. */
export const FOLLOW_PAUSE_MS = 4000;

export interface FollowPause {
  /** The Learner moved the text themselves: leave it alone for a while. */
  note: () => void;
  /** The Learner asked to follow again (Play, the Return pill). */
  clear: () => void;
  paused: () => boolean;
}

/**
 * One rule for every Reading Layout: a scroll by hand wins over following the recitation
 * for FOLLOW_PAUSE_MS. The same object for the life of the screen.
 */
export function useFollowPause(): FollowPause {
  const last = useRef(-Infinity);
  return useMemo(
    () => ({
      note: () => {
        last.current = Date.now();
      },
      clear: () => {
        last.current = -Infinity;
      },
      paused: () => Date.now() - last.current < FOLLOW_PAUSE_MS,
    }),
    [],
  );
}
