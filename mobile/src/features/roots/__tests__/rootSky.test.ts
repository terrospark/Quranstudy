import { starLayout } from '../../memorize/sky';
import { rootSky } from '../rootSky';

const per = (entries: Record<number, number>) => {
  const a = new Array<number>(114).fill(0);
  for (const [k, v] of Object.entries(entries)) a[Number(k) - 1] = v;
  return a;
};

describe('rootSky', () => {
  it('has one star per surah the root appears in, on the Quran sky', () => {
    const sky = rootSky(per({ 1: 2, 2: 10, 114: 1 }), new Set());
    expect(sky.stars.map((s) => s.chapter)).toEqual([1, 2, 114]);
    const layout = starLayout();
    expect(sky.stars[1].x).toBe(layout[1].x);
    expect(sky.stars[1].y).toBe(layout[1].y);
  });

  it('lights the surahs the Learner has read in', () => {
    const sky = rootSky(per({ 1: 2, 2: 10, 7: 3 }), new Set([2, 7, 50]));
    expect(sky.stars.filter((s) => s.lit).map((s) => s.chapter)).toEqual([2, 7]);
    expect(sky.lit).toBe(2);
    expect(sky.path).toEqual(sky.stars.filter((s) => s.lit).map((s) => [s.x, s.y]));
  });

  it('sizes a star by how often the root appears there', () => {
    const sky = rootSky(per({ 1: 1, 2: 40 }), new Set());
    expect(sky.stars[1].size).toBe(1);
    expect(sky.stars[0].size).toBeGreaterThan(0);
    expect(sky.stars[0].size).toBeLessThan(sky.stars[1].size);
  });

  it('is empty for a root with no occurrences', () => {
    expect(rootSky(per({}), new Set([1]))).toEqual({ stars: [], path: [], lit: 0 });
  });
});
