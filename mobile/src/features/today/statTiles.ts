import { copy } from '../../copy';
import type { TodayStats } from './useTodayCards';

export type StatTile = { key: 'streak'; label: string; value: string };

/**
 * The tiles Today shows. Only the streak, and only while there is one: the "Ayat read" and "This week"
 * tiles were taken off Today (owner's call, 2026-12-08); reading totals stay on the Read tab.
 */
export function statTiles(stats: TodayStats): StatTile[] {
  return stats.streak > 0 ? [{ key: 'streak', label: copy.statStreak, value: copy.daysCount(stats.streak) }] : [];
}
