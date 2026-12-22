import { translationForDisplay } from '../reader/VerseTile';

export interface TextPart {
  text: string;
  hit: boolean;
}

const ARABIC = /[؀-ۿ]/u;
const WORD = /([\p{L}\p{M}\p{N}']+)/u;

/** Folds a word for matching: lower case, and for Arabic no marks, no tatweel, one form of alef and ya. */
export function foldWord(word: string): string {
  return word
    .toLowerCase()
    .replace(/[ؐ-ًؚ-ٰٟۖ-ۭـ]/gu, '')
    .replace(/[ٱآأإ]/gu, 'ا')
    .replace(/ى/gu, 'ي');
}

/** The words the search service marked in its snippet (`<em>word</em>`), folded. */
export function markedWords(snippet: string): string[] {
  const out = new Set<string>();
  for (const match of snippet.matchAll(/<em>([\s\S]*?)<\/em>/g)) {
    for (const word of translationForDisplay(match[1] ?? '').split(WORD)) {
      const folded = foldWord(word);
      if (folded && WORD.test(word)) out.add(folded);
    }
  }
  return [...out];
}

/** The words of what the Learner typed, folded. */
export function queryWords(query: string): string[] {
  return [...new Set(query.split(WORD).filter((w) => WORD.test(w)).map(foldWord).filter(Boolean))];
}

/** Whether a whole word answers one of the folded terms. */
export function matches(word: string, terms: string[]): boolean {
  const folded = foldWord(word);
  if (!folded) return false;
  if (ARABIC.test(word)) return terms.some((t) => ARABIC.test(t) && t.length >= 2 && folded.includes(t));
  return terms.some((t) => folded === t || (t.length >= 3 && folded.startsWith(t)));
}

/** Splits text into runs, whole words only, flagging the words that match a term. Text is never altered. */
export function highlightParts(text: string, terms: string[]): TextPart[] {
  if (!terms.length) return text ? [{ text, hit: false }] : [];
  const parts: TextPart[] = [];
  for (const piece of text.split(WORD)) {
    if (!piece) continue;
    const hit = WORD.test(piece) && matches(piece, terms);
    const last = parts[parts.length - 1];
    if (last && last.hit === hit && !hit) last.text += piece;
    else parts.push({ text: piece, hit });
  }
  return parts;
}
