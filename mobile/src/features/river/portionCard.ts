import type { Chapter, DailyPortionSlice, DailyPortionState, DailyPortionUnit } from '../../api/types';
import { copy } from '../../copy';
import { chapterOf } from '../reader/useVerse';
import { streamFill } from './fill';

/** A rough reading pace, with the translation: half a minute an ayah. */
const SECONDS_PER_AYAH = 30;

/** What the Daily Portion card on Today shows; both renderers draw from this. */
export type PortionCard =
  | { kind: 'unset' }
  | {
      kind: 'open';
      title: string;
      detail: string | null;
      done: number;
      goal: number;
      unit: DailyPortionUnit;
      /** "Start reading" before the first ayah, "Continue reading" after. */
      action: string;
      path: string;
    }
  | { kind: 'done'; detail: string | null; path: string };

/** The first unread ayah of today's portion, or its surah once all are read. */
export function continuePath(portion: DailyPortionSlice): string {
  const next = portion.keys.find((k) => !portion.done.includes(k));
  if (next) return `/reader/${chapterOf(next)}?verse=${Number(next.split(':')[1])}`;
  return `/reader/${chapterOf(portion.keys[0] ?? portion.from)}`;
}

/** "Al-Mulk, from ayah 5" for a reader path, or null when it is not one. */
export function whereLabel(path: string, chapters: Chapter[]): string | null {
  const m = /^\/reader\/(\d+)(?:\?verse=(\d+))?/.exec(path);
  if (!m) return null;
  const chapter = Number(m[1]);
  const name = chapters.find((c) => c.id === chapter)?.nameSimple ?? `Surah ${chapter}`;
  return copy.continueFrom(name, m[2] ? Number(m[2]) : null);
}

const parts = (key: string) => key.split(':').map(Number) as [number, number];

/** "Saba 18 to 22", or "Saba 53 – Fatir 2" when the portion crosses into the next surah. */
export function rangeLabel(portion: DailyPortionSlice, chapters: Chapter[]): string {
  const name = (id: number) => chapters.find((c) => c.id === id)?.nameSimple ?? `Surah ${id}`;
  const [fromC, fromV] = parts(portion.from);
  const [toC, toV] = parts(portion.to);
  return fromC === toC
    ? copy.readRange(name(fromC), fromV, toV)
    : copy.portionRangeAcross(name(fromC), fromV, name(toC), toV);
}

export function portionCard(
  state: DailyPortionState,
  chapters: Chapter[],
  lastReaderPath: string | null,
): PortionCard {
  const fill = streamFill(state);
  if (!fill || !state.settings) return { kind: 'unset' };
  const { portion } = state;
  const range = portion && portion.keys.length > 0 ? rangeLabel(portion, chapters) : null;

  if (state.today.completed || fill.fraction >= 1) {
    return { kind: 'done', detail: range, path: lastReaderPath ?? (portion ? continuePath(portion) : '/reader/1') };
  }

  const { amount, unit } = state.settings;
  const amountLabel = `${amount} ${copy.unitLabel(amount, unit)}`;
  const base = { kind: 'open' as const, done: Math.min(fill.done, fill.goal), goal: fill.goal, unit };
  const action = fill.done > 0 ? copy.continueReading : copy.startReading;
  if (!portion || !range) {
    // Minutes (or a portion the server could not work out): no range, so read on from here.
    return {
      ...base,
      title: copy.portionReadFor(amountLabel),
      detail: lastReaderPath ? whereLabel(lastReaderPath, chapters) : null,
      action,
      path: lastReaderPath ?? '/reader/1',
    };
  }
  const minutes = Math.max(1, Math.ceil((portion.keys.length * SECONDS_PER_AYAH) / 60));
  return { ...base, title: range, detail: copy.portionSummary(amountLabel, minutes), action, path: continuePath(portion) };
}

/** The verse key a reader path points at: '/reader/34?verse=18' is '34:18', '/reader/34' is '34:1'. */
export function startKey(path: string | null): string | null {
  const m = path ? /^\/reader\/(\d{1,3})(?:\?verse=(\d{1,3}))?/.exec(path) : null;
  return m ? `${m[1]}:${m[2] ?? '1'}` : null;
}
