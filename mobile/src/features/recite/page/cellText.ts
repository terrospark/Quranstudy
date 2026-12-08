/**
 * What a word cell draws: the page-font glyph when the page font is loaded, else the Uthmani text. Every cell
 * calls this once per render, so tests count calls to count cell renders (the work the phone does per word).
 */
export function cellText(glyph: string | null, text: string, pageFont: boolean): string {
  return pageFont && glyph ? glyph : text;
}
