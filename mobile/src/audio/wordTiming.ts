import type { WordSegment } from '../api/types';

/**
 * The word being recited at `positionMs`: the last segment that has started.
 * Gaps keep the earlier word; before the first word (or with no segments) it is null.
 */
export function wordAt(segments: WordSegment[], positionMs: number): number | null {
  let found: number | null = null;
  for (const s of segments) {
    if (s.startMs <= positionMs) found = s.position;
    else break;
  }
  return found;
}
