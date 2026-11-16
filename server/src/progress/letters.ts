/**
 * Arabic letters in a Uthmani verse text: U+0621–U+063A, U+0641–U+064A and U+0671 (alif
 * wasla). Harakat, other marks, tatweel and the small raised letters are not letters.
 * The basmala counts 19.
 */
const LETTER = /[ء-غف-يٱ]/gu;

export function countLetters(text: string): number {
  return text.match(LETTER)?.length ?? 0;
}
