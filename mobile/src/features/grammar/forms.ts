import type { ArEn } from './chapters';
import { arabicWords, skeleton } from './content/check';
import { clipFor } from './voice';

/**
 * Questions a Learner answers by making something, not by choosing (ADR 0029): put the words of a
 * sentence back in order, and spell a word letter by letter. Both are cut from sentences and words
 * the rung already shows, so no Arabic is written for them and nothing new needs a teacher's eye.
 */
export interface PutBack {
  /** Stable: `${waypointId}.build.${n}` or `${waypointId}.spell.${n}`. */
  id: string;
  kind: 'build' | 'spell';
  /** The whole line, as the rung shows it. */
  ar: string;
  en: string;
  /** Its pieces in the right order: words, or letters with their marks. */
  parts: readonly string[];
  /** Punctuation that closes the line, drawn after the pieces and never as a piece. */
  close: string;
}

const MARKS = /[ً-ْٰ]/;
const CLOSE = /[.،؟!]+$/;
const INSIDE = /[.،؟!:؛"«»()]/;

/** The letters of a word, each holding its own marks. */
export function letters(word: string): string[] {
  const out: string[] = [];
  for (const c of word.normalize('NFC')) {
    if (MARKS.test(c) && out.length > 0) out[out.length - 1] += c;
    else out.push(c);
  }
  return out;
}

const BUILD = { min: 3, max: 7 } as const;
const SPELL = { min: 3, max: 6 } as const;

/**
 * An example as word tiles. Only one sentence of three to seven words, and only one whose voice
 * clip exists: Arabic often allows another order, so the task is to rebuild the sentence that was
 * heard, never to guess the one order the app had in mind.
 */
export function buildFrom(waypointId: string, examples: readonly ArEn[]): PutBack[] {
  return examples.flatMap((e, n) => {
    const line = e.ar.normalize('NFC').trim();
    const close = CLOSE.exec(line)?.[0] ?? '';
    const body = line.slice(0, line.length - close.length);
    const parts = body.split(/\s+/);
    if (INSIDE.test(body) || parts.length < BUILD.min || parts.length > BUILD.max) return [];
    if (new Set(parts).size < 2 || clipFor(e.ar) === null) return [];
    return [{ id: `${waypointId}.build.${n}`, kind: 'build' as const, ar: e.ar, en: e.en, parts, close }];
  });
}

/** A rung's words as letter tiles: single words of three to six letters. */
export function spellFrom(waypointId: string, words: readonly ArEn[]): PutBack[] {
  return words.flatMap((w, n) => {
    const word = w.ar.normalize('NFC').trim();
    if (/\s|ـ/.test(word) || INSIDE.test(word)) return [];
    const parts = letters(word);
    if (parts.length < SPELL.min || parts.length > SPELL.max || new Set(parts).size < 2) return [];
    return [{ id: `${waypointId}.spell.${n}`, kind: 'spell' as const, ar: w.ar, en: w.en, parts, close: '' }];
  });
}

/** True when the pieces laid so far are a start of the right line. Equal pieces may trade places. */
export const goesOn = (task: PutBack, laid: readonly string[]) => laid.every((p, i) => p === task.parts[i]);

/** What sets a wrong Arabic option apart from the right one, when a machine can see it for certain. */
export type Difference = 'alTanwin' | 'ending' | 'al' | 'feminine' | 'vowels' | null;

const TANWIN = /[ًٌٍ]/;
const strip = (word: string) => word.normalize('NFC').replace(/[ً-ْٰ]/g, '');
/** Everything but the last letter's marks. A silent alif after tanwin belongs to the ending. */
const stem = (word: string) => {
  const ls = letters(word);
  if (ls.length > 1 && ls[ls.length - 1] === 'ا' && /ً/.test(ls[ls.length - 2])) ls.pop();
  const last = ls.pop() ?? '';
  return ls.join('') + strip(last);
};
/** "The", alone or after a joined word: ال, وَال, بِال, and لِلْ, where the alif is dropped. */
const hasAl = (word: string) => /^(?:[وفبك][َُِ]?)?ال|^(?:[وف]َ?)?لِل/.test(word.normalize('NFC'));

export function difference(right: string, wrong: string): Difference {
  const r = arabicWords(right);
  const x = arabicWords(wrong);
  if (r.length !== 1 || x.length !== 1) return null;
  if (/^ال/.test(x[0]) && TANWIN.test(x[0])) return 'alTanwin';
  if (stem(r[0]) === stem(x[0])) return 'ending';
  if (hasAl(r[0]) !== hasAl(x[0]) && skeleton(r[0]) === skeleton(x[0])) return 'al';
  const bare = [skeleton(r[0]), skeleton(x[0])];
  if (bare[0] === `${bare[1]}ة` || bare[1] === `${bare[0]}ة`) return 'feminine';
  if (strip(r[0]) === strip(x[0])) return 'vowels';
  return null;
}
