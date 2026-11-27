import { copy } from '../../copy';
import type { TodayStats } from './useTodayCards';

export type StatTile = { key: 'streak' | 'ayat' | 'week'; label: string; value: string };

/** The tiles Today shows, in order. A streak of zero is left out rather than shown. */
export function statTiles(stats: TodayStats): StatTile[] {
  const week = stats.unit === 'ayahs' ? String(stats.week) : `${stats.week} ${copy.unitLabel(stats.week, stats.unit)}`;
  return [
    ...(stats.streak > 0 ? [{ key: 'streak' as const, label: copy.statStreak, value: copy.daysCount(stats.streak) }] : []),
    { key: 'ayat' as const, label: copy.statAyat, value: String(stats.ayatRead) },
    { key: 'week' as const, label: copy.statThisWeek, value: week },
  ];
}
