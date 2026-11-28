/**
 * Comparing what was heard with an ayah's words. Everything here is for comparison only:
 * the results never reach the screen, storage or the network, and the Quran text shown is
 * always the text the API returned.
 */

// Harakat, Quranic annotation signs, the dagger alif and tatweel.
const MARKS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;

/** Text without marks and with letter forms unified. */
export function normaliseArabic(text: string): string {
  return text
    .replace(MARKS, '')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ء/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * The form two spellings of one word share. The Mushaf writes many long alifs as a small mark
 * (ٱلْعَـٰلَمِينَ) where a speech recogniser writes the letter (العالمين), so an alif inside a word is
 * left out of the key. A leading alif stays, which keeps ٱللَّهِ and لِلَّهِ apart.
 */
export function matchKey(word: string): string {
  const plain = normaliseArabic(word);
  return plain.slice(0, 1) + plain.slice(1).replace(/ا/g, '');
}

/** A transcript as comparable words. */
export function heardWords(transcript: string): string[] {
  return normaliseArabic(transcript)
    .split(' ')
    .filter(Boolean)
    .map(matchKey);
}

/** How far ahead of the next expected word a heard word may match. */
export const LOOKAHEAD = 2;

/**
 * How many words are revealed after hearing `heard`, starting from `from` revealed.
 * `expected` holds match keys. Forward only: the count never drops and never passes the end.
 */
export function advance(expected: readonly string[], from: number, heard: readonly string[], lookahead = LOOKAHEAD): number {
  let at = from;
  for (const word of heard) {
    for (let k = 0; k <= lookahead && at + k < expected.length; k += 1) {
      if (expected[at + k] === word) {
        at += k + 1;
        break;
      }
    }
  }
  return at;
}
