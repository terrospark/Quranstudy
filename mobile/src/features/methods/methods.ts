/**
 * The memorization methods as plain data: each method is a list of steps over
 * a Daily Portion's ayat. Screens walk the list; nothing here touches audio,
 * storage or the network.
 */
export type MethodId = 'threeByThree' | 'kuttab' | 'counter';
export type StepKind = 'listen' | 'repeat' | 'test';

export interface MethodStep {
  kind: StepKind;
  /** Mushaf order, contiguous. */
  verseKeys: string[];
  /** listen: plays of the range; repeat: taps to count; test: 1. */
  repeats: number;
  /** Repeat steps: true = reading with the text shown, false = from memory (text hidden). */
  look: boolean;
  /**
   * Stable id for resume and tests, e.g. 'single:2:1', 'pair:1-2', 'chain:1-4', 'test'.
   * The steps of one stage (an ayah's listen and repeat steps) share it.
   */
  stage: string;
}

/** How many ayat of a Daily Portion one run of each method takes. */
export const METHOD_SIZE: Record<MethodId, number> = { threeByThree: 3, kuttab: 5, counter: 1 };

/** Ayah number of "surah:ayah". */
const ayahNumber = (key: string): number => Number(key.split(':')[1]);

const range = (keys: readonly string[], from: number, to: number): string[] =>
  keys.slice(from, to + 1);

const rangeStage = (kind: string, keys: readonly string[]): string =>
  `${kind}:${ayahNumber(keys[0])}-${ayahNumber(keys[keys.length - 1])}`;

function single(key: string, kind: StepKind, repeats: number, look: boolean): MethodStep {
  return { kind, verseKeys: [key], repeats, look, stage: `single:${key}` };
}

function group(kind: string, keys: string[], repeats: number): MethodStep {
  return { kind: 'repeat', verseKeys: keys, repeats, look: false, stage: rangeStage(kind, keys) };
}

export function buildSteps(method: MethodId, verseKeys: readonly string[]): MethodStep[] {
  if (verseKeys.length === 0) return [];
  const all = [...verseKeys];
  const steps: MethodStep[] = [];

  if (method === 'counter') {
    for (const key of all) {
      // 6 looking, 4 from memory, 4 looking, 6 from memory.
      steps.push(single(key, 'repeat', 6, true));
      steps.push(single(key, 'repeat', 4, false));
      steps.push(single(key, 'repeat', 4, true));
      steps.push(single(key, 'repeat', 6, false));
    }
  } else {
    for (const key of all) {
      steps.push(single(key, 'listen', 3, true));
      steps.push(single(key, 'repeat', 3, true));
    }
    if (method === 'threeByThree') {
      for (let i = 0; i + 1 < all.length; i++) {
        steps.push(group('pair', range(all, i, i + 1), 3));
      }
      // With two ayat the one pair already is the whole portion.
      if (all.length > 2) steps.push(group('all', all, 3));
    } else {
      for (let end = 1; end < all.length; end++) {
        steps.push(group('chain', range(all, 0, end), 1));
      }
    }
  }

  steps.push({ kind: 'test', verseKeys: all, repeats: 1, look: false, stage: 'test' });
  return steps;
}
