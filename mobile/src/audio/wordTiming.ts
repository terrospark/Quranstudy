import type { WordSegment } from '../api/types';

/**
 * The word being recited at `positionMs`: the segment that started most recently.
 * Gaps keep the earlier word; before the first word (or with no segments) it is null.
 *
 * Segments are not assumed to be in time order, and a segment with no length is ignored: published
 * timings have a few of each, and stopping at the first one froze the highlight for the rest of the ayah.
 */
export function wordAt(segments: WordSegment[], positionMs: number): number | null {
  let found: number | null = null;
  let foundStart = -Infinity;
  for (const s of segments) {
    if (s.endMs <= s.startMs || s.startMs > positionMs || s.startMs < foundStart) continue;
    found = s.position;
    foundStart = s.startMs;
  }
  return found;
}
