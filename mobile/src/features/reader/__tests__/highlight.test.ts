import { blend, contrast } from '../../../theme/contrast';
import { palette, type Family } from '../../../theme/palettes';
import { verseHighlight } from '../highlight';

const variants: [Family, boolean][] = [
  ['noor', true],
  ['noor', false],
  ['nightGold', true],
  ['nightGold', false],
];

describe.each(variants)('verseHighlight(%s, dark=%s)', (family, dark) => {
  const t = palette(family, dark);
  const { word, band } = verseHighlight(t);

  it('is the accent at 26% and 9%', () => {
    expect(word).toMatch(/^rgba\(\d+,\d+,\d+,0\.26\)$/);
    expect(band).toMatch(/^rgba\(\d+,\d+,\d+,0\.09\)$/);
    expect(blend(word.replace('0.26', '1'), t.bg)).toBe(t.accent.toUpperCase());
  });
  it('word pill stands out from bg (>= 1.25)', () => {
    expect(contrast(blend(word, t.bg), t.bg)).toBeGreaterThanOrEqual(1.25);
  });
  it('ink stays readable on the word pill (>= 7)', () => {
    expect(contrast(t.ink, blend(word, t.bg))).toBeGreaterThanOrEqual(7);
  });
  it('ayah band is visible on bg (>= 1.08)', () => {
    expect(contrast(blend(band, t.bg), t.bg)).toBeGreaterThanOrEqual(1.08);
  });
});
