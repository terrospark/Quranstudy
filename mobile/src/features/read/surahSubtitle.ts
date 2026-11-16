import type { Chapter, ChapterRead } from '../../api/types';
import { copy } from '../../copy';

/** The Sand surah row's gold subtitle, the verse its tap opens (null = the surah's start) and the ring's fill. */
export function surahSubtitle(c: Chapter, read: ChapterRead | undefined): { text: string; verse: number | null; fraction: number } {
  if (!read || read.read <= 0) return { text: copy.versesPlace(c.versesCount, c.revelationPlace), verse: null, fraction: 0 };
  if (read.read >= c.versesCount) return { text: copy.completedVerses(c.versesCount), verse: null, fraction: 1 };
  const verse = Math.min(read.lastVerse + 1, c.versesCount);
  return { text: copy.continueFromVerse(verse), verse, fraction: read.read / c.versesCount };
}
