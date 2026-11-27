import type { RootDetail } from '../../api/roots';

const SURAHS = 114;

export interface RootSummary {
  /** Every word from the root, as the service counts them. */
  words: number;
  /** Distinct ayat the root appears in, across all its forms. */
  ayat: number;
  /** How many of the 114 surahs it appears in. */
  surahs: number;
  /** Words per surah; index 0 is surah 1. */
  perSurah: number[];
  max: number;
  /** The five surahs with the most words, ties by surah number. */
  top: [chapter: number, count: number][];
}

/** Where a root lives across the Quran, counted from its recorded occurrences. */
export function rootSummary(detail: RootDetail): RootSummary {
  const perSurah = new Array<number>(SURAHS).fill(0);
  const ayat = new Set<string>();
  for (const form of detail.forms) {
    for (const { verseKey } of form.occurrences) {
      ayat.add(verseKey);
      const chapter = Number(verseKey.split(':')[0]);
      if (Number.isInteger(chapter) && chapter >= 1 && chapter <= SURAHS) perSurah[chapter - 1] += 1;
    }
  }
  const present: [number, number][] = [];
  let max = 0;
  perSurah.forEach((count, index) => {
    if (count === 0) return;
    present.push([index + 1, count]);
    if (count > max) max = count;
  });
  const top = [...present].sort(([a, countA], [b, countB]) => countB - countA || a - b).slice(0, 5);
  return { words: detail.occurrences, ayat: ayat.size, surahs: present.length, perSurah, max, top };
}
