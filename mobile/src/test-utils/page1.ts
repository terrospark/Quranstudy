import type { Verse, Word } from '../api/types';
import page1 from '../features/lessons/__tests__/fixtures/page1.json';

/**
 * Page 1 of the Madinah mushaf (Al-Fātiḥah), as /v1/content/pages/1/verses returns it:
 * [position, 'w' | 'e', QCF V2 glyph, text, line, English word gloss].
 */
export const page1Verses: Verse[] = (page1 as { k: string; w: [number, string, string, string, number, string][] }[]).map((v, i) => ({
  id: i + 1,
  verseKey: v.k,
  verseNumber: Number(v.k.split(':')[1]),
  textUthmani: '',
  pageNumber: 1,
  juzNumber: 1,
  translations: [],
  words: v.w.map(
    ([position, type, glyph, text, line, gloss]): Word => ({
      position,
      charType: type === 'e' ? 'end' : 'word',
      textUthmani: text,
      textImlaei: text,
      textIndopak: text,
      codeV2: glyph,
      v2Page: 1,
      translation: { text: gloss, languageName: 'english' },
      transliteration: { text: '', languageName: 'english' },
      audioUrl: null,
      pageNumber: 1,
      lineNumber: line,
      location: `${v.k}:${position}`,
    }),
  ),
}));
