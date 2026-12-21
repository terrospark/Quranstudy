import type { Chapter, DailyPortionState, PortionWay } from '../../api/types';
import { copy } from '../../copy';
import { continuePath, rangeLabel } from '../river/portionCard';
import { isPortionDone } from '../river/fill';
import { enabledWays, nearerWay, sliceFor, wayProgress } from './ways';

/** What one way (read or memorize) shows for today: used by the chooser page and the Today heroes. */
export interface WayCard {
  way: PortionWay;
  /** "Al-Baqarah 1 to 4", or null when the server has no slice for this way. */
  range: string | null;
  /** "1 of 4 ayat read today" / "1 of 3 ayat memorized today". */
  progress: string;
  done: number;
  total: number;
  fraction: number;
  finished: boolean;
  started: boolean;
  /** Button label: Start/Continue reading or memorizing. */
  action: string;
  /** Where the read button goes; memorizing goes through openMemorizePortion. */
  path: string | null;
}

export function wayCard(state: DailyPortionState, way: PortionWay, chapters: Chapter[]): WayCard {
  const slice = sliceFor(state, way);
  const p = wayProgress(slice);
  const started = p.done > 0;
  const hasKeys = !!slice && slice.keys.length > 0;
  return {
    way,
    range: slice && hasKeys ? rangeLabel(slice, chapters) : null,
    progress: way === 'read' ? copy.portionReadProgress(p.done, p.total) : copy.memorizeTodayRowDetail(p.done, p.total),
    ...p,
    started,
    action:
      way === 'read'
        ? started ? copy.continueReading : copy.startReading
        : started ? copy.continueMemorizing : copy.startMemorizing,
    path: way === 'read' ? (slice && hasKeys ? continuePath(slice) : '/reader/1') : null,
  };
}

/** Whether today's Daily Portion is complete: the server says so, or an enabled way is finished locally. */
export function dayDone(state: DailyPortionState | undefined): boolean {
  if (!state?.settings) return false;
  if (state.today.completed) return true;
  if (state.settings.ways === 'read') return isPortionDone(state);
  return enabledWays(state.settings.ways).some((w) => wayProgress(sliceFor(state, w)).finished);
}

/** "Done by reading" / "Done by memorizing", or null when the server did not say (or nothing is done). */
export function doneByLabel(state: DailyPortionState | undefined): string | null {
  const by = state?.today.completedBy ?? null;
  if (!by) return null;
  return by === 'read' ? copy.doneByReading : copy.doneByMemorizing;
}

export type EitherMain =
  | { kind: 'choose'; label: string }
  | { kind: 'read'; label: string; path: string }
  | { kind: 'memorize'; label: string };

export interface EitherPlan {
  main: EitherMain;
  /** A quiet "Choose how" link beside a main button that already continues one way. */
  quietChooser: boolean;
}

/** The hero's one main button when the Learner may finish by either way. */
export function eitherPlan(state: DailyPortionState, chapters: Chapter[]): EitherPlan {
  const read = wayCard(state, 'read', chapters);
  const memorize = wayCard(state, 'memorize', chapters);
  if (!read.started && !memorize.started) {
    return { main: { kind: 'choose', label: copy.portionChooseHow }, quietChooser: false };
  }
  const way: PortionWay = read.started && memorize.started ? (nearerWay(state) ?? 'read') : read.started ? 'read' : 'memorize';
  const main: EitherMain =
    way === 'read'
      ? { kind: 'read', label: read.action, path: read.path ?? '/reader/1' }
      : { kind: 'memorize', label: memorize.action };
  return { main, quietChooser: true };
}

/** The way to mark "Closest to done": the one further along, once either is started and the day is not done. */
export function closestWay(state: DailyPortionState): PortionWay | null {
  if (!state.settings || state.settings.ways !== 'either' || dayDone(state)) return null;
  const way = nearerWay(state);
  return way && wayProgress(sliceFor(state, way)).fraction > 0 ? way : null;
}

/** The Memorize tab's "Today's Daily Portion" row. */
export interface MemorizeRow {
  title: string;
  /** "1 of 3 ayat memorized today". */
  detail: string;
  /** Today's memorize slice is finished. */
  done: boolean;
}

/** Null (no row) unless the Learner's ways include memorize and the server sent a memorize slice. */
export function memorizeRow(state: DailyPortionState | undefined | null): MemorizeRow | null {
  if (!state?.settings || !enabledWays(state.settings.ways).includes('memorize')) return null;
  if (!state.memorize || state.memorize.total <= 0) return null;
  const p = wayProgress(state.memorize);
  return { title: copy.memorizeTodayRowTitle, detail: copy.memorizeTodayRowDetail(p.done, p.total), done: p.finished };
}
