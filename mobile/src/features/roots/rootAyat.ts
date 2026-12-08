import type { RootDetail, RootForm } from '../../api/roots';

/** One ayah the root appears in, with every word of the root in it. */
export interface RootAyah {
  verseKey: string;
  chapter: number;
  verse: number;
  locations: string[];
}

const parts = (verseKey: string): [number, number] => {
  const [chapter, verse] = verseKey.split(':').map(Number);
  return [Number.isInteger(chapter) ? chapter : 0, Number.isInteger(verse) ? verse : 0];
};

/** Every ayah of the root once, in the order of the Quran, whatever form the word takes. */
export function rootAyat(detail: RootDetail): RootAyah[] {
  const byKey = new Map<string, RootAyah>();
  for (const form of detail.forms) {
    for (const { verseKey, location } of form.occurrences) {
      const [chapter, verse] = parts(verseKey);
      if (chapter < 1 || chapter > 114) continue;
      const ayah = byKey.get(verseKey);
      if (ayah) ayah.locations.push(location);
      else byKey.set(verseKey, { verseKey, chapter, verse, locations: [location] });
    }
  }
  return [...byKey.values()].sort((a, b) => a.chapter - b.chapter || a.verse - b.verse);
}

/** Where a form first appears in the Quran; null when it has no usable occurrence. */
export function firstPlace(form: RootForm): { chapter: number; verseKey: string } | null {
  let best: { chapter: number; verse: number; verseKey: string } | null = null;
  for (const { verseKey } of form.occurrences) {
    const [chapter, verse] = parts(verseKey);
    if (chapter < 1 || chapter > 114) continue;
    if (!best || chapter < best.chapter || (chapter === best.chapter && verse < best.verse)) best = { chapter, verse, verseKey };
  }
  return best ? { chapter: best.chapter, verseKey: best.verseKey } : null;
}

export const MAP_COLUMNS = 19;

/**
 * The surah with the root nearest to a cell of the map (row and column from 0), so a touch between
 * or beside the small cells still lands on one. Ties go to the earlier surah. Null when no surah has it.
 */
export function nearestSurah(perSurah: number[], row: number, column: number): number | null {
  let best: number | null = null;
  let bestDistance = Infinity;
  perSurah.forEach((count, index) => {
    if (count === 0) return;
    const distance = (Math.floor(index / MAP_COLUMNS) - row) ** 2 + ((index % MAP_COLUMNS) - column) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index + 1;
    }
  });
  return best;
}

/** The next (step 1) or previous (step -1) surah that has the root; stays put at either end. */
export function stepSurah(perSurah: number[], from: number, step: 1 | -1): number {
  for (let chapter = from + step; chapter >= 1 && chapter <= perSurah.length; chapter += step) {
    if (perSurah[chapter - 1] > 0) return chapter;
  }
  return from;
}
