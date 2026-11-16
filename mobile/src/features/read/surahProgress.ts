import type { Chapter, ChapterRead } from '../../api/types';

/** Surah row destination and partial-read progress (null verse means open at the start). */
export function surahProgress(c: Chapter, read: ChapterRead | undefined): { verse: number | null; fraction: number } {
  if (!read || read.read <= 0) return { verse: null, fraction: 0 };
  if (read.read >= c.versesCount) return { verse: null, fraction: 1 };
  const verse = Math.min(read.lastVerse + 1, c.versesCount);
  return { verse, fraction: read.read / c.versesCount };
}
