import type { ChapterRead } from '../../api/types';

/** Ayat in each surah, 1-based by index + 1 (Hafs). Sums to 6236. */
export const VERSE_COUNTS: readonly number[] = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77,
  227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55,
  78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36,
  25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6,
];

/** First ayah of each juz as [surah, ayah]. */
export const JUZ_STARTS: readonly (readonly [number, number])[] = [
  [1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 82], [6, 111], [7, 88], [8, 41],
  [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1], [25, 21], [27, 56],
  [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1],
];

/** Index of an ayah from 0 across the whole Quran. */
function absolute(surah: number, ayah: number): number {
  let n = 0;
  for (let s = 1; s < surah; s++) n += VERSE_COUNTS[s - 1]!;
  return n + ayah - 1;
}

const JUZ_BOUNDS: readonly number[] = [...JUZ_STARTS.map(([s, a]) => absolute(s, a)), 6236];

/** Ayat in each juz. */
export const JUZ_SIZES: readonly number[] = JUZ_BOUNDS.slice(0, 30).map((b, i) => JUZ_BOUNDS[i + 1]! - b);

/**
 * How much of each of the 30 juz has been read, from 0 to 1. The server only reports how many
 * distinct ayat of a surah were read, not which ones, so a surah's reads are spread evenly across
 * the juz it spans: an estimate, exact for any surah read in full.
 */
export function juzProgress(chapters: readonly ChapterRead[]): number[] {
  const read = new Array<number>(30).fill(0);
  for (const c of chapters) {
    const total = VERSE_COUNTS[c.chapter - 1];
    if (!total || !(c.read > 0)) continue;
    const share = Math.min(c.read, total) / total;
    const first = absolute(c.chapter, 1);
    const last = first + total; // exclusive
    for (let j = 0; j < 30; j++) {
      const overlap = Math.min(last, JUZ_BOUNDS[j + 1]!) - Math.max(first, JUZ_BOUNDS[j]!);
      if (overlap > 0) read[j]! += overlap * share;
    }
  }
  return read.map((r, j) => Math.min(1, r / JUZ_SIZES[j]!));
}

/** A juz counts as complete once every ayah in it has been read (allowing float error). */
export const isJuzComplete = (fraction: number) => fraction >= 0.999;

/** Summary of the juz fractions for the ring's centre and its spoken label. */
export function khatmahSummary(juz: readonly number[]) {
  const complete = juz.filter(isJuzComplete).length;
  const read = juz.reduce((a, b) => a + b, 0);
  return { complete, read: Math.round(read * 10) / 10, remaining: 30 - complete };
}
