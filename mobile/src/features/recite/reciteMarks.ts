import type { ReciteWord } from './useReciteSession';

/** What the finished thread shows at a word: where the learner stopped, slipped, peeked or was given the word. */
export type MarkKind = 'pause' | 'slip' | 'peek' | 'saidForYou';

export interface ReciteMark {
  /** The word's index in the passage. */
  index: number;
  kind: MarkKind;
}

const done = (wd: ReciteWord) => wd.state === 'said' || wd.state === 'helped';

/** Marks of the words said so far, in passage order (a word can carry a pause and a slip). */
export function marksOf(words: readonly ReciteWord[]): ReciteMark[] {
  const marks: ReciteMark[] = [];
  words.forEach((wd, index) => {
    if (!done(wd)) return;
    if (wd.paused) marks.push({ index, kind: 'pause' });
    if (wd.slipped) marks.push({ index, kind: 'slip' });
    if (wd.state === 'helped') marks.push({ index, kind: wd.corrected ? 'saidForYou' : 'peek' });
  });
  return marks;
}

export function countMarks(marks: readonly ReciteMark[]): Record<MarkKind, number> {
  const counts: Record<MarkKind, number> = { pause: 0, slip: 0, peek: 0, saidForYou: 0 };
  for (const m of marks) counts[m.kind]++;
  return counts;
}

/**
 * Replay pace, per word: quick for a fluent word, slower where help came, slowest after a pause, so watching it
 * back shows where the recitation flowed and where it stopped. Why: the replay reads in about 15 s for a
 * five-ayah passage, short enough to watch whole.
 */
export const REPLAY_MS = { word: 230, helped: 800, paused: 1100 } as const;

export function replayDelays(words: readonly ReciteWord[]): number[] {
  return words.map((wd) => (wd.paused ? REPLAY_MS.paused : wd.state === 'helped' ? REPLAY_MS.helped : REPLAY_MS.word));
}
