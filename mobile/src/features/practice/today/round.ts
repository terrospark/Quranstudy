import type { Word } from '../../../api/types';
import type { VocabDueItem, WordPathItem } from '../../../api/vocab';

/** Today's words: six words, three games. References only; the Quran's words come from the verse itself. */
export const ROUND_SIZE = 6;
export const NEW_IN_ROUND = 3;
/** An ayah longer than this is asked with a few of its words first (2:282 has 128). */
export const LONG_AYAH = 20;
const SHORT_WINDOW = 4;
/** Without new words, this many due words are heard as well, so a round still has all three games. */
const HEARD_WHEN_NONE_NEW = 2;

export interface RoundWord {
  lemma: string;
  /** "2:255:3" */
  location: string;
  isNew: boolean;
}

export interface RoundAnswer {
  correct: boolean;
  /** Made once and saved before sending, so sending again is never a second answer. */
  requestId: string;
  sent: boolean;
}

export type RoundStep = { game: 'catch' | 'find'; lemma: string; again?: true } | { game: 'pairs' };

const LOCATION = /^\d{1,3}:\d{1,3}:\d{1,3}$/;
export const verseKeyOf = (location: string) => location.split(':').slice(0, 2).join(':');

/** Due words first, oldest first; new ones only fill what is left. */
export function pickWords(
  due: readonly Pick<VocabDueItem, 'lemma' | 'example'>[],
  path: readonly Pick<WordPathItem, 'lemma' | 'example' | 'state'>[],
  remainingToday: number,
  done: readonly string[] = [],
): RoundWord[] {
  const seen = new Set(done);
  const examples = new Map(path.map((p) => [p.lemma, p.example]));
  const out: RoundWord[] = [];
  const take = (lemma: string, location: string, isNew: boolean) => {
    if (seen.has(lemma) || !LOCATION.test(location)) return;
    seen.add(lemma);
    out.push({ lemma, location, isNew });
  };
  for (const d of due) {
    if (out.length >= ROUND_SIZE) break;
    take(d.lemma, LOCATION.test(d.example) ? d.example : (examples.get(d.lemma) ?? ''), false);
  }
  const limit = Math.min(ROUND_SIZE, out.length + Math.min(NEW_IN_ROUND, Math.max(0, remainingToday)));
  for (const p of path) {
    if (out.length >= limit) break;
    if (p.state === 'new') take(p.lemma, p.example, true);
  }
  return out;
}

/**
 * The round in order. A new word is heard and shown first, and asked only after something else has
 * come between. Missed words return once, unmarked; Pairs is last because it shows every meaning.
 * Earlier steps never depend on later answers, so a saved place stays right.
 */
export function stepsOf(words: readonly RoundWord[], answers: Readonly<Record<string, RoundAnswer>>): RoundStep[] {
  const fresh = words.filter((w) => w.isNew);
  const due = words.filter((w) => !w.isNew);
  const steps: RoundStep[] = [];
  for (let k = 0; k < Math.max(fresh.length, due.length); k++) {
    if (fresh[k]) steps.push({ game: 'catch', lemma: fresh[k].lemma });
    if (due[k]) steps.push({ game: 'find', lemma: due[k].lemma });
    if (k > 0 && fresh[k - 1]) steps.push({ game: 'find', lemma: fresh[k - 1].lemma });
  }
  const last = fresh[fresh.length - 1];
  if (last && !steps.some((s) => s.game === 'find' && s.lemma === last.lemma)) steps.push({ game: 'find', lemma: last.lemma });
  if (!fresh.length && words.length > 1) for (const w of due.slice(0, HEARD_WHEN_NONE_NEW)) steps.push({ game: 'catch', lemma: w.lemma });
  for (const w of words) if (answers[w.lemma]?.correct === false) steps.push({ game: 'find', lemma: w.lemma, again: true });
  if (words.length > 1) steps.push({ game: 'pairs' });
  return steps;
}

export const meaningOf = (word: Pick<Word, 'translation'> | undefined): string => word?.translation?.text?.trim() ?? '';
/**
 * Small words English puts in front: "and He", "(is) He" and "He" are one answer. "From", "to" and
 * the like stay, because "from Him" and "to Him" are different words in Arabic.
 */
const IN_FRONT = /^(?:and|so|then|but|the|a|an|is|are|of) (?=.)/;
const same = (meaning: string) => {
  let m = meaning.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  while (IN_FRONT.test(m)) m = m.replace(IN_FRONT, '');
  return m;
};
export const sameMeaning = (a: string, b: string) => same(a) !== '' && same(a) === same(b);

export const wordAt = (words: readonly Word[] | undefined, location: string): Word | undefined =>
  words?.find((w) => w.charType === 'word' && w.location === location);

/** Every place in the ayah that answers the question: the word, and any other that reads or means the same. */
export function rightPlaces(words: readonly Word[], location: string): string[] {
  const target = wordAt(words, location);
  if (!target) return [];
  return words
    .filter((w) => w.charType === 'word' && (w.location === location || w.textUthmani === target.textUthmani || sameMeaning(meaningOf(w), meaningOf(target))))
    .map((w) => w.location);
}

export const isLong = (words: readonly Word[]) => words.filter((w) => w.charType === 'word').length > LONG_AYAH;

/** A few neighbouring words of a long ayah around the one asked for, in the Mushaf's order. */
export function windowAround(words: readonly Word[], location: string): Word[] {
  const list = words.filter((w) => w.charType === 'word');
  const at = list.findIndex((w) => w.location === location);
  if (at < 0) return [];
  // The place inside the window follows the word's position, so the answer is not always first.
  const start = Math.min(Math.max(0, at - (list[at].position % SHORT_WINDOW)), Math.max(0, list.length - SHORT_WINDOW));
  return list.slice(start, start + SHORT_WINDOW);
}

/** The words to choose from in Catch it: the heard one and others that neither read nor mean the same. */
export function catchOptions(target: Word, others: readonly Word[], count = 4): Word[] {
  const out = [target];
  for (const w of others) {
    if (out.length >= count) break;
    if (w.charType !== 'word' || !meaningOf(w)) continue;
    if (out.some((o) => o.textUthmani === w.textUthmani || sameMeaning(meaningOf(o), meaningOf(w)))) continue;
    out.push(w);
  }
  // The same order every time this word is asked, and not always with the answer first.
  return out.sort((a, b) => spread(a.location) - spread(b.location));
}

/** Words for Pairs: at most `max`, no two that read or mean the same (either would fit). */
export function pairWords(words: readonly Word[], max = 5): Word[] {
  const out: Word[] = [];
  for (const w of words) {
    if (out.length >= max) break;
    if (!meaningOf(w) || out.some((o) => o.textUthmani === w.textUthmani || sameMeaning(meaningOf(o), meaningOf(w)))) continue;
    out.push(w);
  }
  return out;
}

export const spread = (key: string): number => {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return h >>> 0;
};
