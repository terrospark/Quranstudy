import type { ArEn } from './chapters';
import type { Drill } from './practice';
import { CLIPS } from './voiceClips';

/**
 * Spoken teaching Arabic for the Madinah Route (ADR 0021). Each clip is keyed by the exact text
 * it reads, so a line whose text changes goes quiet until its clip is remade, instead of
 * speaking the old words. Never Quran text: Quran audio comes only from the recitation engine.
 */
export function clipFor(text: string | null | undefined): number | null {
  if (!text) return null;
  return CLIPS[text.normalize('NFC').trim()] ?? null;
}

/** The line a drill speaks: a gap sentence is read whole, with the right answer in the gap. */
export function drillLine(drill: Drill): string | undefined {
  if (!drill.ar) return undefined;
  return drill.optionsAr ? drill.ar.replace(/ـ{2,}/, drill.options[drill.answer]) : drill.ar;
}

export interface ListenRound {
  /** The word that is played. */
  word: ArEn;
  /** Three words to choose from, the played one among them. */
  options: readonly ArEn[];
  answer: number;
}

const ROUNDS = 3;
const OPTIONS = 3;

/**
 * "Which one did you hear?": up to three rounds from a chapter's own words, each playing one word
 * and offering it among two others. Only words with a clip take part, and no two options look
 * alike, so every round has exactly one right answer. Fixed, not random, so it can be tested.
 */
export function listenRounds(words: readonly ArEn[]): ListenRound[] {
  const seen = new Set<string>();
  const voiced = words.filter((w) => {
    const t = w.ar.normalize('NFC').trim();
    if (!clipFor(t) || seen.has(t)) return false;
    seen.add(t);
    return true;
  });
  if (voiced.length < OPTIONS) return [];
  const count = Math.min(ROUNDS, voiced.length);
  const step = Math.max(1, Math.floor(voiced.length / count));
  return Array.from({ length: count }, (_, r) => {
    const at = (r * step) % voiced.length;
    const others = [1, 2].map((k) => voiced[(at + k * step + k) % voiced.length]);
    // Distinct even when the step wraps onto the played word.
    const pool = [voiced[at], ...others.filter((o, i) => o !== voiced[at] && others.indexOf(o) === i)];
    for (let k = 1; pool.length < OPTIONS; k++) {
      const w = voiced[(at + k) % voiced.length];
      if (!pool.includes(w)) pool.push(w);
    }
    const answer = r % OPTIONS;
    const options = [...pool.slice(1, 1 + answer), pool[0], ...pool.slice(1 + answer)];
    return { word: voiced[at], options, answer };
  });
}
