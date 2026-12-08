import type { Verse, Word } from '../api/types';
import type { RecitePassage } from '../features/recite/useRecitePassage';
import page3 from '../features/recite/page/__tests__/fixtures/page3.json';

/** Page 3 of the Madinah mushaf (2:6 to 2:16): [position, 'w' | 'e', QCF V2 glyph, text, line]. */
export const page3Verses: Verse[] = (page3 as { k: string; w: [number, string, string, string, number][] }[]).map((v, i) => ({
  id: i,
  verseKey: v.k,
  verseNumber: Number(v.k.split(':')[1]),
  textUthmani: '',
  pageNumber: 3,
  juzNumber: 1,
  translations: [],
  words: v.w.map(
    ([position, type, glyph, text, line]): Word => ({
      position,
      charType: type === 'e' ? 'end' : 'word',
      textUthmani: text,
      textImlaei: text,
      textIndopak: text,
      codeV2: glyph,
      v2Page: 3,
      translation: { text: '', languageName: 'english' },
      transliteration: { text: '', languageName: 'english' },
      audioUrl: null,
      pageNumber: 3,
      lineNumber: line,
      location: `${v.k}:${position}`,
    }),
  ),
}));

/** Ayat `from` to `to` of page 3 as a recite passage. */
export const page3Passage = (from: number, to: number): RecitePassage => ({
  chapter: 2,
  surahName: 'Al-Baqarah',
  from,
  to,
  ayat: page3Verses
    .filter((v) => v.verseNumber >= from && v.verseNumber <= to)
    .map((v) => ({
      verseKey: v.verseKey,
      number: v.verseNumber,
      words: v.words
        .filter((w) => w.charType === 'word')
        .map((w) => ({ text: w.textUthmani, key: `${v.verseKey}:${w.position}`, audioUrl: null, page: 3 })),
    })),
});

