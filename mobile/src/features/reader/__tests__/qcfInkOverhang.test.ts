import { MUSHAF_INK_PAD_EM, mushafInkPad } from '../mushafLayout';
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
