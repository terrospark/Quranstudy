import { copy } from '../../copy';
import type { TodayStats } from './useTodayCards';

export type StatTile = { key: 'streak' | 'ayat' | 'week'; label: string; value: string };

/** The tiles Today shows, in order. A streak of zero and a week not yet known are left out rather than shown. */
export function statTiles(stats: TodayStats): StatTile[] {
  const n = stats.week;
  const week = n === null ? null : stats.unit === 'ayahs' ? String(n) : `${n} ${copy.unitLabel(n, stats.unit)}`;
  return [
    ...(stats.streak > 0 ? [{ key: 'streak' as const, label: copy.statStreak, value: copy.daysCount(stats.streak) }] : []),
    { key: 'ayat' as const, label: copy.statAyat, value: String(stats.ayatRead) },
    ...(week !== null ? [{ key: 'week' as const, label: copy.statThisWeek, value: week }] : []),
  ];
}
