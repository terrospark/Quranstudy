/**
 * Features that exist in the code but are left out of the MVP. Their routes stay, so links and
 * saved state keep working; only the ways in are hidden. Bring one back by removing it here.
 */
export type MvpFeature = 'journey' | 'search' | 'family' | 'quranLock' | 'algorithmLab' | 'playground' | 'recite' | 'hifzTest' | 'memorizationMethods';

export const HIDDEN: ReadonlySet<MvpFeature> = new Set<MvpFeature>([
  'journey',
  'search',
  'family',
  'quranLock',
  'algorithmLab',
  'playground',
]);

export function inMvp(feature: MvpFeature): boolean {
  return !HIDDEN.has(feature);
}
