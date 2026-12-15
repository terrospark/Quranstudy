/** Finding a chapter of Ḥiṣn al-Muslim by its title, for the book screen's search field. */
import { normaliseForCompare } from './arabicFold';
import type { HisnChapter } from './types';

const foldEn = (s: string) => s.toLocaleLowerCase('en').replace(/\s+/g, ' ').trim();

/**
 * Letters an Urdu or Persian keyboard types for their Arabic look-alikes: keheh for kaf, Farsi yeh
 * for yeh, heh goal, heh doachashmee and heh with yeh above for heh. Search only: the shared fold
 * also drives the build's Quran checks, which must stay exact.
 */
const KEYBOARD_LETTERS: Record<string, string> = { '\u06A9': '\u0643', '\u06CC': '\u064A', '\u06C1': '\u0647', '\u06BE': '\u0647', '\u06C0': '\u0647' };
const foldKeyboard = (s: string) => s.replace(/[\u06A9\u06CC\u06C1\u06BE\u06C0]/g, (c) => KEYBOARD_LETTERS[c]!);

/**
 * The chapters whose English title holds `query` (case and runs of spaces ignored) or whose Arabic
 * title does once both are folded (harakat, hamza forms and spaces ignored: titles are not Quran;
 * Urdu and Persian keyboard letters read as their Arabic look-alikes).
 * Keeps the order it was given and returns a new array; an empty query returns every chapter.
 */
export function searchChapters(chapters: readonly HisnChapter[], query: string): HisnChapter[] {
  const en = foldEn(query);
  if (en === '') return chapters.slice();
  const ar = normaliseForCompare(foldKeyboard(query));
  return chapters.filter(
    (c) => foldEn(c.titleEn).includes(en) || (ar !== '' && normaliseForCompare(c.titleAr).includes(ar)),
  );
}
