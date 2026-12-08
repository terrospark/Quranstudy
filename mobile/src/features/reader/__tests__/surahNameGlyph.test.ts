import { surahNameGlyph } from '../surahNameGlyph';

describe('surahNameGlyph', () => {
  it('maps surah n to U+E000 + n', () => {
    expect(surahNameGlyph(1).codePointAt(0)).toBe(0xe001);
    expect(surahNameGlyph(114).codePointAt(0)).toBe(0xe072);
  });
  it('uses the font’s own slot for surah 102', () => expect(surahNameGlyph(102).codePointAt(0)).toBe(0xe102));
  it('returns nothing for numbers that are not surahs', () => {
    expect(surahNameGlyph(0)).toBe('');
    expect(surahNameGlyph(115)).toBe('');
  });
});
