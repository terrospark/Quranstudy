import type { DailyPortionState } from '../../api/types';
import { enabledWays, pageTickKeys } from './ways';

/** What the reader offers on a page: tick the page's ayat, or show it is already ticked. */
export type PageTickView = { kind: 'mark'; keys: string[] } | { kind: 'done' };

/** True when the Learner reads by pages or juz, so the reader may offer "Mark this page read". */
export function wantsPageTick(state: DailyPortionState | undefined | null): boolean {
  const settings = state?.settings;
  if (!state || !settings || !state.portion) return false;
  if (!enabledWays(settings.ways).includes('read')) return false;
  return settings.unit === 'pages' || settings.unit === 'juz';
}

/**
 * The button for one page, from the keys of the ayat on it. Null when the page holds none of
 * today's read slice (or the Learner does not read by pages or juz). `keys` only ever holds
 * slice ayat, which is what the server accepts (it refuses a request with any other key).
 */
export function pageTickView(state: DailyPortionState | undefined | null, pageKeys: string[]): PageTickView | null {
  if (!state || !wantsPageTick(state) || pageKeys.length === 0) return null;
  const slice = state.portion;
  const inSlice = new Set(slice?.keys);
  if (!pageKeys.some((k) => inSlice.has(k))) return null;
  const keys = pageTickKeys(slice, pageKeys);
  return keys.length > 0 ? { kind: 'mark', keys } : { kind: 'done' };
}
