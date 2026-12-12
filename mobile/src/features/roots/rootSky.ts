import { starLayout } from '../memorize/sky';

export interface RootStar {
  chapter: number;
  /** Position in a unit square, the same place the surah has in the Quran sky. */
  x: number;
  y: number;
  /** 0-1: how often the root appears in this surah, against the surah where it appears most. */
  size: number;
  count: number;
  /** The Learner has read in this surah. */
  lit: boolean;
}

export interface RootSkyView {
  stars: RootStar[];
  /** The lit stars joined in mushaf order. */
  path: [number, number][];
  lit: number;
}

/** A root as a constellation (ADR 0017): its surahs on the Quran sky, lit where the Learner has read. */
export function rootSky(perSurah: number[], readChapters: ReadonlySet<number>): RootSkyView {
  const layout = starLayout();
  const max = Math.max(0, ...perSurah);
  const stars: RootStar[] = [];
  perSurah.forEach((count, i) => {
    const point = layout[i];
    if (count <= 0 || !point) return;
    stars.push({ chapter: i + 1, x: point.x, y: point.y, size: count / max, count, lit: readChapters.has(i + 1) });
  });
  const litStars = stars.filter((s) => s.lit);
  return { stars, path: litStars.map((s) => [s.x, s.y]), lit: litStars.length };
}
