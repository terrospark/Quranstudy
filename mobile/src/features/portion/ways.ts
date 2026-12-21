import type {
  DailyPortionSettings,
  DailyPortionSlice,
  DailyPortionState,
  DailyPortionUnit,
  MemorizeUnit,
  PortionWay,
  PortionWays,
} from '../../api/types';

/** Largest amount a Learner can pick per day (the server enforces the same). */
export const READ_MAX = { ayahs: 300, pages: 40, juz: 30, minutes: 120 } as const;
export const MEMORIZE_MAX = { ayahs: 30, pages: 5 } as const;
export const READ_START = { ayahs: 5, pages: 1, juz: 1, minutes: 10 } as const;
export const MEMORIZE_START = { ayahs: 3, pages: 1 } as const;

const WHOLE_QURAN = { ayahs: 6236, pages: 604, juz: 30 } as const;

export function enabledWays(ways: PortionWays): PortionWay[] {
  return ways === 'either' ? ['read', 'memorize'] : [ways];
}

export function sliceFor(state: DailyPortionState, way: PortionWay): DailyPortionSlice | null {
  return way === 'read' ? state.portion : state.memorize;
}

export interface WayProgress {
  done: number;
  total: number;
  fraction: number;
  finished: boolean;
}

export function wayProgress(slice: DailyPortionSlice | null): WayProgress {
  if (!slice || slice.total <= 0) return { done: 0, total: 0, fraction: 0, finished: false };
  const done = slice.done.length;
  return { done, total: slice.total, fraction: Math.min(1, done / slice.total), finished: slice.remaining === 0 };
}

/** The way a one-tap "continue" should open: the only way, or the one further along (read on a tie). */
export function nearerWay(state: DailyPortionState): PortionWay | null {
  if (!state.settings) return null;
  const ways = enabledWays(state.settings.ways);
  if (ways.length === 1) return ways[0];
  const read = wayProgress(state.portion).fraction;
  const memorize = wayProgress(state.memorize).fraction;
  return memorize > read ? 'memorize' : 'read';
}

const surahOf = (key: string) => key.split(':')[0];

/** The first unticked keys of the slice, in slice order, within the first key's surah, at most `max`. */
export function nextKeys(slice: DailyPortionSlice | null, max: number): string[] {
  if (!slice) return [];
  const done = new Set(slice.done);
  const open = slice.keys.filter((k) => !done.has(k));
  if (open.length === 0) return [];
  const surah = surahOf(open[0]);
  const out: string[] = [];
  for (const k of open) {
    if (surahOf(k) !== surah || out.length >= max) break;
    out.push(k);
  }
  return out;
}

export interface Pace {
  value: number;
  period: 'days' | 'months' | 'years';
}

/** How long the whole Quran takes at this daily amount. Numbers only; callers format the words. */
export function pace(unit: 'ayahs' | 'pages' | 'juz', amount: number): Pace {
  const days = Math.ceil(WHOLE_QURAN[unit] / Math.max(1, amount));
  if (days < 60) return { value: days, period: 'days' };
  const months = Math.round(days / 30.4);
  if (months < 24) return { value: Math.max(2, months), period: 'months' };
  return { value: Math.round((days / 365) * 10) / 10, period: 'years' };
}

export interface SummaryParts {
  read: { unit: DailyPortionUnit; amount: number } | null;
  memorize: { unit: MemorizeUnit; amount: number } | null;
}

export function summaryParts(settings: DailyPortionSettings): SummaryParts {
  const on = enabledWays(settings.ways);
  return {
    read: on.includes('read') ? { unit: settings.unit, amount: settings.amount } : null,
    memorize:
      on.includes('memorize') && settings.memorizeUnit && settings.memorizeAmount
        ? { unit: settings.memorizeUnit, amount: settings.memorizeAmount }
        : null,
  };
}

/** Keys of the slice that sit on this page and are not ticked yet. */
export function pageTickKeys(slice: DailyPortionSlice | null, pageKeys: string[]): string[] {
  if (!slice) return [];
  const mine = new Set(slice.keys);
  const done = new Set(slice.done);
  return pageKeys.filter((k) => mine.has(k) && !done.has(k));
}

/**
 * The ayat of a finished memorize run that count toward today's memorize slice: inside it and not
 * ticked yet. `[]` when there is no slice or none of the run is inside it.
 */
export function memorizeCreditKeys(slice: DailyPortionSlice | null, runKeys: string[]): string[] {
  return pageTickKeys(slice, runKeys);
}

/**
 * Today's reading count after a tick, as the server will count it: ayat for an ayahs goal; for
 * pages or juz, the whole goal once the slice is finished (the client does not know where each
 * page or juz ends, so a part-read one waits for the server's answer).
 */
function readAmount(state: DailyPortionState, next: DailyPortionSlice): number {
  const unit = state.settings?.unit ?? 'ayahs';
  if (unit === 'ayahs') return Math.max(state.today.amountDone, next.done.length);
  if (next.remaining > 0) return state.today.amountDone;
  return Math.max(state.today.amountDone, state.settings?.amount ?? 0);
}

/**
 * Optimistic tick: adds the keys to the way's slice, lowers `remaining`, and when the
 * slice finishes a day that was not completed, marks it completed by this way.
 * Keys that are not in the slice, or are already done, are ignored. Returns the same
 * state object when nothing changed.
 */
export function applyTicks(
  state: DailyPortionState,
  keys: string[],
  way: PortionWay,
): { state: DailyPortionState; completedNow: boolean } {
  const slice = sliceFor(state, way);
  if (!slice) return { state, completedNow: false };
  const inSlice = new Set(slice.keys);
  const done = new Set(slice.done);
  const fresh = [...new Set(keys)].filter((k) => inSlice.has(k) && !done.has(k));
  if (fresh.length === 0) return { state, completedNow: false };
  const next: DailyPortionSlice = {
    ...slice,
    done: [...slice.done, ...fresh],
    remaining: Math.max(0, slice.remaining - fresh.length),
  };
  const completedNow = next.remaining === 0 && !state.today.completed;
  const today = {
    ...state.today,
    ...(way === 'memorize' ? { memorizeDone: state.today.memorizeDone + fresh.length } : {}),
    ...(way === 'read' ? { amountDone: readAmount(state, next) } : {}),
    ...(completedNow ? { completed: true, completedBy: way } : {}),
  };
  return {
    state: { ...state, today, ...(way === 'read' ? { portion: next } : { memorize: next }) },
    completedNow,
  };
}
