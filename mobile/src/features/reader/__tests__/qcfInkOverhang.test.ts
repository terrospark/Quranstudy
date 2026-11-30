import { MUSHAF_INK_PAD_EM, MUSHAF_INK_PAD_Y_EM, mushafInkPad, mushafInkPadY } from '../mushafLayout';
import { QCF_INK_OVERHANG_EM } from '../qcfInkOverhang';

describe('ink pad', () => {
  it('covers the ayah medallions and all but a handful of QCF words by default', () => {
    // Measured over every QCF V2 word: markers overhang by at most 0.26em, 99.8% of words by <= 0.38em.
    expect(MUSHAF_INK_PAD_EM).toBeGreaterThanOrEqual(0.4);
  });

  it('widens only for the rare words whose ink reaches further, and never narrows', () => {
    expect(mushafInkPad(30)).toBeCloseTo(30 * MUSHAF_INK_PAD_EM, 1);
    expect(mushafInkPad(30, 1.62)).toBeCloseTo(30 * 1.62, 1);
    expect(mushafInkPad(30, 0.1)).toBeCloseTo(30 * MUSHAF_INK_PAD_EM, 1);
  });

  it('lists each wide word once, with a pad above the default', () => {
    const entries = Object.entries(QCF_INK_OVERHANG_EM);
    expect(entries.length).toBeGreaterThan(50);
    for (const [key, em] of entries) {
      expect(key).toMatch(/^\d+\|.+$/);
      expect(em).toBeGreaterThan(MUSHAF_INK_PAD_EM);
      expect(em).toBeLessThan(2);
    }
  });
});

describe('vertical ink pad', () => {
  it('covers the measured ink above and below the line box for every face', () => {
    // Worst measured overshoot beyond the line box, per face (see MUSHAF_INK_PAD_Y_EM).
    const worst: Record<string, [number, number]> = {
      qcf: [0.87, 0.42], UthmanicHafs: [0.46, 0.25], ScheherazadeNew: [1.06, 0.8], NotoNastaliqUrdu: [1.81, 0.59],
    };
    for (const [face, [top, bottom]] of Object.entries(worst)) {
      expect(MUSHAF_INK_PAD_Y_EM[face]!.top).toBeGreaterThanOrEqual(top);
      expect(MUSHAF_INK_PAD_Y_EM[face]!.bottom).toBeGreaterThanOrEqual(bottom);
    }
  });

  it('scales with the font and falls back to the tallest face', () => {
    expect(mushafInkPadY(20, 'UthmanicHafs')).toEqual({ top: 9.8, bottom: 5.6 });
    expect(mushafInkPadY(20, 'Unknown')).toEqual(mushafInkPadY(20, 'NotoNastaliqUrdu'));
  });
});
