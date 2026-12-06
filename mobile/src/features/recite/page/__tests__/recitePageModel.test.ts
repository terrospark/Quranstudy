import type { Verse, Word } from '../../../../api/types';
import type { RecitePassage } from '../../useRecitePassage';
import { passagePages, recitePageModel } from '../recitePageModel';
import page3 from './fixtures/page3.json';

/** Page 3 of the Madinah mushaf (2:6 to 2:16): [position, 'w' | 'e', QCF V2 glyph, text, line]. */
const verses: Verse[] = (page3 as { k: string; w: [number, string, string, string, number][] }[]).map((v, i) => ({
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

const passageOf = (from: number, to: number): RecitePassage => ({
  chapter: 2,
  surahName: 'Al-Baqarah',
  from,
  to,
  ayat: verses
    .filter((v) => v.verseNumber >= from && v.verseNumber <= to)
    .map((v) => ({
      verseKey: v.verseKey,
      number: v.verseNumber,
      words: v.words
        .filter((w) => w.charType === 'word')
        .map((w) => ({ text: w.textUthmani, key: `${v.verseKey}:${w.position}`, audioUrl: null, page: 3 })),
    })),
});

describe('recitePageModel', () => {
  const passage = passageOf(8, 12);
  const model = recitePageModel(verses, 3, passage);
  const cells = model.lines.flatMap((l) => l.cells);

  it('lays the page out in its fifteen printed lines', () => {
    expect(model.page).toBe(3);
    expect(model.lines.map((l) => l.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    expect(model.lines.every((l) => !l.centered)).toBe(true);
    expect(cells).toHaveLength(138);
  });

  it('numbers the passage words in reading order, and only those', () => {
    const inPassage = cells.filter((c) => c.passageIndex !== null);
    const total = passage.ayat.reduce((n, a) => n + a.words.length, 0);
    expect(inPassage.map((c) => c.passageIndex)).toEqual([...Array(total).keys()]);
    expect(new Set(inPassage.map((c) => c.verseKey))).toEqual(new Set(['2:8', '2:9', '2:10', '2:11', '2:12']));
  });

  it('keeps ayah-end medallions out of the passage, marked with their ayah', () => {
    const ends = cells.filter((c) => c.end);
    expect(ends).toHaveLength(11);
    expect(ends.every((c) => c.passageIndex === null)).toBe(true);
    expect(ends.filter((c) => c.inPassage).map((c) => c.verseKey)).toEqual(['2:8', '2:9', '2:10', '2:11', '2:12']);
  });

  it('draws with the page font glyphs', () => {
    expect(cells[0]).toMatchObject({ glyph: 'ﱁ', verseKey: '2:6', end: false, passageIndex: null, inPassage: false });
  });
});

describe('passagePages', () => {
  it('lists the pages a passage touches, in order', () => {
    expect(passagePages(passageOf(8, 12))).toEqual([3]);
    const across = passageOf(15, 16);
    across.ayat[1]!.words.forEach((w) => (w.page = 4));
    expect(passagePages(across)).toEqual([3, 4]);
  });
});
