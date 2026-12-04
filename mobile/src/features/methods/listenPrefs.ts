import type { PlaybackPrefs } from '../../state/playback';
import type { PlayBounds } from '../../state/playRange';
import type { MethodStep } from './methods';

/** The largest allowed value that is not above `n`; `allowed` is ascending and starts at 1. */
function roundDown<T extends number>(n: number, allowed: readonly T[]): T {
  let pick = allowed[0];
  for (const a of allowed) if (a <= n) pick = a;
  return pick;
}

/**
 * The repeat settings that play a listen step with the existing player: one ayah repeats
 * itself (1|2|3|5), several ayat go round the range (1|2|3). Never moves on to another surah.
 */
export function listenPrefs(step: MethodStep, base: PlaybackPrefs): PlaybackPrefs {
  const single = step.verseKeys.length === 1;
  return {
    ...base,
    repeatAyah: single ? roundDown(step.repeats, [1, 2, 3, 5] as const) : 1,
    repeatRange: single ? 1 : roundDown(step.repeats, [1, 2, 3] as const),
    autoAdvance: false,
  };
}

const ayahIndex = (key: string): number => Number(key.split(':')[1]) - 1;

/** Zero-based ayah indexes within the surah, first to last key of the step. */
export function listenBounds(step: MethodStep): PlayBounds {
  return { first: ayahIndex(step.verseKeys[0]), last: ayahIndex(step.verseKeys[step.verseKeys.length - 1]) };
}
