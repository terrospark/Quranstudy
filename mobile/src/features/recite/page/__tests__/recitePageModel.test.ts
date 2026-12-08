import { page3Passage as passageOf, page3Verses as verses } from '../../../../test-utils/page3';
import { passagePages, recitePageModel } from '../recitePageModel';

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
