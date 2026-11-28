import { copy } from '../../copy';
import type { Chapter, Juz } from '../../api/types';

/** Surahs many people recite often: Al-Kahf, Ya-Sin, Ar-Rahman, Al-Mulk. */
export const OFTEN_RECITED = [18, 36, 55, 67] as const;

export type JuzStart = { chapter: number; verse: number };
export type SurahGroup = { juz: number; chapters: Chapter[] };

/** The chapter and verse where a juz begins, from the first verse-mapping entry. */
export function juzStart(juz: Juz): JuzStart | null {
  const first = Object.entries(juz.verseMapping)
    .map(([chapter, range]) => ({ chapter: Number(chapter), verse: Number(range.split('-')[0]) }))
    .sort((a, b) => a.chapter - b.chapter)[0];
  return first && Number.isFinite(first.verse) ? first : null;
}

/** Surahs belong to the juz containing their first verse. Empty juzs are omitted. */
export function surahsByStartingJuz(chapters: Chapter[], juzs: Juz[]): SurahGroup[] {
  const groups = new Map<number, Chapter[]>();
  const orderedJuzs = [...juzs].sort((a, b) => a.number - b.number);
  for (const chapter of chapters) {
    const startsIn = orderedJuzs.find((juz) => {
      const range = juz.verseMapping[chapter.id];
      if (!range) return false;
      const [start, end] = range.split('-').map(Number);
      return start === 1 && end! >= 1;
    });
    if (!startsIn) continue;
    const group = groups.get(startsIn.number) ?? [];
    group.push(chapter);
    groups.set(startsIn.number, group);
  }
  return [...groups.entries()].map(([juz, groupedChapters]) => ({ juz, chapters: groupedChapters }));
}

export function surahDescriptor(chapter: Chapter): string {
  return `${chapter.translatedName} · ${copy.versesPlace(chapter.versesCount, chapter.revelationPlace)}`;
}
