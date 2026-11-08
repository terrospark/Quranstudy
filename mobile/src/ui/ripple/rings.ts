export const MAX_RINGS = 7;
export const DOT_FRACTION = 0.09;
export const OUTER_FRACTION = 0.47;

export interface Ring {
  /** Radius as a fraction of the size. */
  r: number;
  opacity: number;
}

/** One ring per day (up to 7): 0.9 opacity on the innermost fading to 0.3, radii growing to 0.47. */
export function streakRings(days: number): Ring[] {
  const n = Math.max(0, Math.min(Math.floor(days), MAX_RINGS));
  return Array.from({ length: n }, (_, i) => ({
    r: (OUTER_FRACTION * (i + 1)) / n,
    opacity: n === 1 ? 0.9 : 0.9 + ((0.3 - 0.9) * i) / (n - 1),
  }));
}
