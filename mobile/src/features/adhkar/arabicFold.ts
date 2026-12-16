/**
 * Folds Arabic for comparison only: drops harakat, Quranic marks, tatweel, punctuation, digits
 * and spaces, and folds أ إ آ ٱ → ا, ى → ي, ة → ه. Used to check the book's ﴿…﴾ spans against
 * QF words at build time and to match titles in search. Never displayed, never stored.
 */
export function normaliseForCompare(s: string): string {
  return s
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^ء-غف-ي]/g, '');
}
