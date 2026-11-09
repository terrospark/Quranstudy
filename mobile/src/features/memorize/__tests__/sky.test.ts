import { SKY_RING_SIZES, starAt, starBrightness, starLayout, starStateFor } from '../sky';

describe('starLayout', () => {
  it('places one star per surah, numbered 1 to 114', () => {
    const stars = starLayout();
    expect(stars).toHaveLength(114);
    expect(stars.map((s) => s.chapter)).toEqual(Array.from({ length: 114 }, (_, i) => i + 1));
    expect(SKY_RING_SIZES.reduce((a, b) => a + b, 0)).toBe(114);
  });

  it('is deterministic', () => {
    expect(starLayout()).toEqual(starLayout());
  });

  it('keeps the Flutter geometry: surah 1 at the top of the outer ring, rings clockwise', () => {
    const stars = starLayout();
    expect(stars[0].x).toBeCloseTo(0.5);
    expect(stars[0].y).toBeCloseTo(0.5 - 0.46);
    expect(stars[0].r).toBeCloseTo(0.46);
    // A quarter of the way round the 36-star outer ring is due right (clockwise on screen).
    expect(stars[9].x).toBeCloseTo(0.96);
    expect(stars[9].y).toBeCloseTo(0.5);
    // Surah 37 opens the second ring; the 8 innermost are surahs 107-114.
    expect(stars[36].r).toBeCloseTo(0.37);
    expect(stars[36].y).toBeCloseTo(0.5 - 0.37);
    expect(stars[106].r).toBeCloseTo(0.1);
    expect(stars[113].r).toBeCloseTo(0.1);
  });
});

describe('starAt', () => {
  const stars = starLayout();
  it('finds the nearest star within the hit radius', () => {
    const size = 300;
    const s = stars[66];
    expect(starAt(s.x * size + 3, s.y * size - 2, size, stars)).toBe(67);
  });
  it('returns null away from every star', () => {
    expect(starAt(0, 0, 300, stars)).toBeNull();
  });
});

describe('starBrightness', () => {
  it('runs from 0.15 with nothing memorized to 1 when the surah is memorized', () => {
    expect(starBrightness(0, 7)).toBe(0.15);
    expect(starBrightness(7, 7)).toBe(1);
    expect(starBrightness(3, 6)).toBeCloseTo(0.575);
  });
  it('stays in range for unknown totals or bad counts', () => {
    expect(starBrightness(3, 0)).toBe(0.15);
    expect(starBrightness(9, 7)).toBe(1);
    expect(starBrightness(-1, 7)).toBe(0.15);
  });
});

describe('starStateFor', () => {
  it('ports the Flutter states', () => {
    expect(starStateFor(undefined, 7)).toBe('none');
    expect(starStateFor({ key: 1, learning: 0, memorized: 0, lastReviewedAt: null }, 7)).toBe('none');
    expect(starStateFor({ key: 1, learning: 1, memorized: 2, lastReviewedAt: null }, 7)).toBe('learning');
    expect(starStateFor({ key: 1, learning: 0, memorized: 7, lastReviewedAt: null }, 7)).toBe('memorized');
  });
});
