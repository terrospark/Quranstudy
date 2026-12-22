import { chance, mixed, seedOf, shuffled } from './shuffle';

/**
 * Pairs of Quran words that differ in one letter a new ear mixes up (ADR 0029). The words are
 * references only, as surah:ayah:word: their text, meanings and voice come from Quran Foundation.
 * The two letters are named as letters of the alphabet, as the Ground names them.
 *
 * Each pair stands on the first rung of the Ground where both of its letters have been met, and
 * each place was checked against Quran Foundation's words.
 */
export interface SoundPair {
  letters: readonly [string, string];
  words: readonly [string, string];
}

const pair = (a: string, b: string, first: string, second: string): SoundPair => ({ letters: [a, b], words: [first, second] });

export const SOUND_PAIRS: Readonly<Record<string, readonly SoundPair[]>> = {
  'g-02': [pair('ح', 'خ', '19:47:10', '19:3:5'), pair('ذ', 'ز', '29:33:10', '39:21:16')],
  'g-03': [
    pair('ت', 'ط', '28:67:3', '4:3:9'),
    pair('د', 'ض', '79:30:2', '69:44:4'),
    pair('س', 'ص', '36:76:7', '56:46:2'),
    pair('س', 'ش', '63:2:9', '87:7:3'),
    pair('خ', 'غ', '87:10:3', '92:1:3'),
    pair('ح', 'ع', '64:17:12', '64:11:16'),
  ],
  'g-04': [
    pair('ح', 'ه', '5:4:3', '16:115:9'),
    pair('ع', 'أ', '64:11:16', '71:1:14'),
    pair('ق', 'ك', '15:73:3', '40:84:12'),
    pair('ض', 'ظ', '68:7:6', '43:17:8'),
  ],
};

/** One word is played; `options[answer]` is the one that was heard. */
export interface HearRound {
  letters: readonly [string, string];
  options: readonly string[];
  answer: number;
}

/** Rounds on one visit. A rung with more pairs brings the others on another visit. */
const ROUNDS = 4;

/** The rounds of a rung: which pairs, which word of each is played, and where the two words stand. */
export function hearRounds(waypointId: string, visit = 0): HearRound[] {
  const seed = seedOf(`${waypointId}.hear`) + visit;
  return shuffled(SOUND_PAIRS[waypointId] ?? [], seed)
    .slice(0, ROUNDS)
    .map((p) => {
      const own = seedOf(p.words.join('/')) + visit;
      return mixed({ letters: p.letters, options: p.words, answer: chance(own)() < 0.5 ? 0 : 1 }, own + 1);
    });
}
