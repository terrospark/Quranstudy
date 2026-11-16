import type { ProgressCount } from '../../api/types';

/** Port of app/lib/features/hifz/domain/sky.dart. */

/** How a surah shows in the Quran sky. */
export type StarState = 'none' | 'learning' | 'memorized';

/** Memorized when every ayah is memorized, learning when any ayah is in progress. */
export function starStateFor(c: ProgressCount | undefined, versesCount: number): StarState {
  if (!c) return 'none';
  if (versesCount > 0 && c.memorized === versesCount) return 'memorized';
  if (c.learning + c.memorized > 0) return 'learning';
  return 'none';
}

/** Star counts per ring, outermost first (sums to 114 surahs). */
export const SKY_RING_SIZES = [36, 30, 24, 16, 8] as const;
/** Ring radii as a fraction of the sky's side, outermost first. */
export const SKY_RING_RADII = [0.46, 0.37, 0.28, 0.19, 0.1] as const;

export interface StarPoint {
  /** Surah number, 1-114. */
  chapter: number;
  /** Position in a unit square (0-1), centre at 0.5, 0.5. */
  x: number;
  y: number;
  /** Distance from the centre, as a fraction of the side (the ring's radius). */
  r: number;
}

let cached: StarPoint[] | null = null;

/**
 * One point per surah on concentric rings, outer to inner. Surah 1 is at the top of
 * the outer ring; each ring runs clockwise. Scale by the sky's side to draw.
 */
export function starLayout(): StarPoint[] {
  if (cached) return cached;
  const points: StarPoint[] = [];
  SKY_RING_SIZES.forEach((n, ring) => {
    const r = SKY_RING_RADII[ring];
    for (let i = 0; i < n; i++) {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
      points.push({
        chapter: points.length + 1,
        x: 0.5 + Math.cos(angle) * r,
        y: 0.5 + Math.sin(angle) * r,
        r,
      });
    }
  });
  cached = points;
  return points;
}

/** Surah number of the star nearest to (x, y) within `hitRadius` points, or null. */
export function starAt(
  x: number,
  y: number,
  size: number,
  stars: StarPoint[] = starLayout(),
  hitRadius = 22,
): number | null {
  let best: number | null = null;
  let bestDistance = hitRadius;
  for (const s of stars) {
    const d = Math.hypot(s.x * size - x, s.y * size - y);
    if (d <= bestDistance) {
      bestDistance = d;
      best = s.chapter;
    }
  }
  return best;
}

const MIN_BRIGHTNESS = 0.15;

/** Star opacity from the memorized share of a surah: 0.15 for none, 1 for all. */
export function starBrightness(memorized: number, total: number): number {
  if (!(total > 0)) return MIN_BRIGHTNESS;
  const share = Math.min(1, Math.max(0, memorized / total));
  return MIN_BRIGHTNESS + (1 - MIN_BRIGHTNESS) * share;
}
