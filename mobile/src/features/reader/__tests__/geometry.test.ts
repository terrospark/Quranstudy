import { FONT_SCALE_MAX, FONT_SCALE_MIN, FONT_SCALE_STEP } from '../readerSettings';
import { MAX_FONT_SCALE } from '../../../theme/type';
import { SYSTEM_SCALE_CAP, MUSHAF_TYPE_STEP, snapMushafTypeScale, wordGeometry } from '../geometry';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('wordGeometry', () => {
  it('a cell is the Arabic line, two gloss lines and 8 pt of padding', () => {
    expect(wordGeometry(1).cellHeight).toBeCloseTo(27 * 2.1 + 32 + 8);
    expect(wordGeometry(1).glossMaxWidth).toBe(110);
  });

  it('does not reserve gloss lines when word meanings are hidden', () => {
    const withGloss = wordGeometry(1);
    const withoutGloss = wordGeometry(1, 1, 'uthmani', false);
    expect(withoutGloss.cellHeight).toBeCloseTo(withoutGloss.arabicLine + 8);
    expect(withGloss.cellHeight - withoutGloss.cellHeight).toBeCloseTo(withGloss.glossLine * 2);
  });

  it('the Arabic line is 2.1 times the scaled font', () => {
    expect(wordGeometry(1.6).arabicFont).toBeCloseTo(27 * 1.6);
    expect(wordGeometry(1.6).arabicLine).toBeCloseTo(27 * 1.6 * 2.1);
  });

  it('follows the system text size, capped at the shared 200% maximum', () => {
    expect(SYSTEM_SCALE_CAP).toBe(MAX_FONT_SCALE);
    expect(MAX_FONT_SCALE).toBe(2);
    expect(wordGeometry(1, MAX_FONT_SCALE).glossFont).toBeCloseTo(12.5 * MAX_FONT_SCALE);
    expect(wordGeometry(1, MAX_FONT_SCALE).arabicFont).toBeCloseTo(27 * MAX_FONT_SCALE);
    expect(wordGeometry(1, MAX_FONT_SCALE).cellHeight).toBeGreaterThan(wordGeometry(1).cellHeight);
    expect(wordGeometry(1, 3)).toEqual(wordGeometry(1, MAX_FONT_SCALE));
    expect(wordGeometry(1, 0.8).glossFont).toBeCloseTo(12.5 * 0.8);
  });

  it('grows with every step of the text-size control', () => {
    let last = 0;
    for (let s = FONT_SCALE_MIN; s <= FONT_SCALE_MAX + 1e-9; s += FONT_SCALE_STEP) {
      const h = wordGeometry(s).cellHeight;
      expect(h).toBeGreaterThan(last);
      last = h;
    }
  });
});

describe('wordGeometry per script', () => {
  it('IndoPak (Nastaliq) glyphs are taller: a bigger line and cell than Uthmani at the same size', () => {
    const u = wordGeometry(1, 1, 'uthmani');
    const i = wordGeometry(1, 1, 'indopak');
    expect(i.arabicLine).toBeGreaterThan(u.arabicLine);
    expect(i.cellHeight).toBeGreaterThan(u.cellHeight);
    expect(i.cellHeight).toBeCloseTo(i.arabicLine + 32 + 8);
  });

  it('the default script is Uthmani, unchanged', () => {
    expect(wordGeometry(1.2, 1.1)).toEqual(wordGeometry(1.2, 1.1, 'uthmani'));
  });

  it('every script grows with every text-size step', () => {
    for (const script of ['uthmani', 'naskh', 'imlaei', 'indopak'] as const) {
      let last = 0;
      for (let s = FONT_SCALE_MIN; s <= FONT_SCALE_MAX + 1e-9; s += FONT_SCALE_STEP) {
        const h = wordGeometry(s, 1, script).cellHeight;
        expect(h).toBeGreaterThan(last);
        last = h;
      }
    }
  });
});

describe('snapMushafTypeScale', () => {
  it('rounds down to the ladder, so a page never overflows to gain a hair of size', () => {
    expect(snapMushafTypeScale(0.987)).toBeCloseTo(0.975);
    expect(snapMushafTypeScale(1)).toBeCloseTo(1);
    expect(snapMushafTypeScale(0.999)).toBeCloseTo(0.975);
  });

  it('leaves values already on the ladder alone, and never grows a scale', () => {
    for (const scale of [0.7, 0.8, 0.925, 1.15, 1.6]) {
      expect(snapMushafTypeScale(scale)).toBeCloseTo(scale);
      expect(snapMushafTypeScale(scale + 0.01)).toBeLessThanOrEqual(scale + 0.01);
    }
  });

  it('falls back to one step for values that cannot be laid out', () => {
    expect(snapMushafTypeScale(0)).toBe(MUSHAF_TYPE_STEP);
    expect(snapMushafTypeScale(Number.NaN)).toBe(MUSHAF_TYPE_STEP);
    expect(snapMushafTypeScale(-1)).toBe(MUSHAF_TYPE_STEP);
  });
});
