import { studyGlyphWanted } from '../studyGlyph';

const word = { codeV2: 'ﭑ', v2Page: 1 };
const on = { script: 'uthmani' as const, tajweed: false, mushafGlyphs: true };

describe('Study words in the printed Mushaf face', () => {
  it('draws a word in its page font for Uthmani without Tajweed', () => {
    expect(studyGlyphWanted(word, on)).toBe(true);
  });

  it('keeps the text face when the setting is off, Tajweed is on, or the script is not Uthmani', () => {
    expect(studyGlyphWanted(word, { ...on, mushafGlyphs: false })).toBe(false);
    expect(studyGlyphWanted(word, { ...on, tajweed: true })).toBe(false);
    expect(studyGlyphWanted(word, { ...on, script: 'indopak' })).toBe(false);
    expect(studyGlyphWanted(word, { ...on, script: 'naskh' })).toBe(false);
  });

  it('keeps the text face for a word with no glyph code', () => {
    expect(studyGlyphWanted({}, on)).toBe(false);
    expect(studyGlyphWanted(undefined, on)).toBe(false);
  });
});
