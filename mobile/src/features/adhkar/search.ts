/** Finding a chapter of Ḥiṣn al-Muslim by its title, for the book screen's search field. */
import { normaliseForCompare } from './arabicFold';
import type { HisnChapter } from './types';

const foldEn = (s: string) => s.toLocaleLowerCase('en').replace(/\s+/g, ' ').trim();

/**
 * The chapters whose English title holds `query` (case and runs of spaces ignored) or whose Arabic
 * title does once both are folded (harakat, hamza forms and spaces ignored: titles are not Quran).
 * Keeps the order it was given and returns a new array; an empty query returns every chapter.
 */
export function searchChapters(chapters: readonly HisnChapter[], query: string): HisnChapter[] {
  const en = foldEn(query);
  if (en === '') return chapters.slice();
  const ar = normaliseForCompare(query);
  return chapters.filter(
    (c) => foldEn(c.titleEn).includes(en) || (ar !== '' && normaliseForCompare(c.titleAr).includes(ar)),
  );
}
