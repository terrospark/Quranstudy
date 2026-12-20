import { config } from '../config';

/**
 * Features that exist in the code but are left out of the MVP. Their routes stay, so links and
 * saved state keep working; only the ways in are hidden. Bring one back by removing it here.
 */
export type MvpFeature = 'journey' | 'search' | 'family' | 'quranLock' | 'algorithmLab' | 'recite' | 'hifzTest' | 'memorizationMethods';

export const HIDDEN: ReadonlySet<MvpFeature> = new Set<MvpFeature>([
  'journey',
  'search',
  'family',
  'quranLock',
  'algorithmLab',
]);

/** The child-lock test build brings back the Family area and Quran Lock, nothing else. */
const CHILD_LOCK_FEATURES: ReadonlySet<MvpFeature> = new Set<MvpFeature>(['family', 'quranLock']);

export function inMvp(feature: MvpFeature): boolean {
  if (config.quranLockChildEnabled && CHILD_LOCK_FEATURES.has(feature)) return true;
  return !HIDDEN.has(feature);
}
