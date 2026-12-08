/**
 * Surah names in calligraphy, from the SurahNames font (QUL "Surah name font v2", subset to its 114 name
 * glyphs). Each name is one private-use character: surah n is U+E000 + n, except surah 102, which the font
 * keeps at U+E102. The character means nothing outside this font, so hide it from screen readers.
 */
export const SURAH_NAME_FONT = 'SurahNames';

export function surahNameGlyph(id: number): string {
  if (!Number.isInteger(id) || id < 1 || id > 114) return '';
  return String.fromCodePoint(id === 102 ? 0xe102 : 0xe000 + id);
}
