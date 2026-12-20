import type { DailyPortionState } from '../../api/types';
import { METHOD_SIZE, type MethodId } from '../methods/methods';
import { nextKeys, sliceFor } from './ways';

/** One method run inside today's memorize slice: ayat `from`..`to` of one surah. */
export interface MemorizeRun {
  chapter: number;
  from: number;
  to: number;
  /** The verse keys of the run, in order. */
  keys: string[];
}

export const DEFAULT_METHOD: MethodId = 'threeByThree';
export const METHOD_ROUTE = '/memorize/method';

const parts = (key: string): [number, number] => {
  const [c, v] = key.split(':');
  return [Number(c), Number(v)];
};

/**
 * The next run of today's memorize slice for a method: the first unticked ayat, at most
 * `METHOD_SIZE[method]` of them, within one surah and without a gap (a run is `from`..`to`
 * of one surah). Null when the slice is missing or finished.
 */
export function memorizeRun(state: DailyPortionState | null | undefined, method: MethodId): MemorizeRun | null {
  if (!state) return null;
  const open = nextKeys(sliceFor(state, 'memorize'), METHOD_SIZE[method]);
  if (open.length === 0) return null;
  const [chapter, first] = parts(open[0]);
  const keys = [open[0]];
  for (let i = 1; i < open.length; i++) {
    const [, verse] = parts(open[i]);
    if (verse !== first + i) break;
    keys.push(open[i]);
  }
  return { chapter, from: first, to: first + keys.length - 1, keys };
}

/** The `/memorize/method` URL for a Daily Portion run (`daily=1` marks it). */
export function memorizeRunPath(run: MemorizeRun, method: MethodId): string {
  return `${METHOD_ROUTE}?chapter=${run.chapter}&from=${run.from}&to=${run.to}&method=${method}&daily=1`;
}
