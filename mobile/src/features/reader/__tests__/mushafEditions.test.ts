import {
  INDOPAK_16_EDITION,
  MADANI_EDITION,
  chapterForEditionPage,
  clampPage,
  convertPage,
  juzForEditionPage,
  mushafEdition,
  pageForLocation,
  pageForVerseKey,
} from '../mushafEditions';

describe('mushaf editions', () => {
  it('maps each script to the print it is read from', () => {
    expect(mushafEdition('uthmani')).toBe(MADANI_EDITION);
    expect(mushafEdition('naskh')).toBe(MADANI_EDITION);
    expect(mushafEdition('imlaei')).toBe(MADANI_EDITION);
    expect(mushafEdition('indopak')).toBe(INDOPAK_16_EDITION);
  });

  it('describes the two prints', () => {
    expect(MADANI_EDITION).toMatchObject({ pageCount: 604, gridLines: 15, apiMushaf: null, centresPrintedShortLines: true });
    expect(INDOPAK_16_EDITION).toMatchObject({ pageCount: 548, gridLines: 16, apiMushaf: 7, centresPrintedShortLines: false });
    for (const e of [MADANI_EDITION, INDOPAK_16_EDITION]) {
      expect(e.pageStarts).toHaveLength(e.pageCount);
      expect(e.juzStartPages).toHaveLength(30);
      expect(e.chapterStartPages).toHaveLength(114);
      expect([...e.pageStarts]).toEqual([...e.pageStarts].sort((a, b) => a - b));
    }
  });

  it('finds the Madani page of well-known ayahs', () => {
    expect(pageForVerseKey(MADANI_EDITION, '1:1')).toBe(1);
    expect(pageForVerseKey(MADANI_EDITION, '2:255')).toBe(42);
    expect(pageForVerseKey(MADANI_EDITION, '114:6')).toBe(604);
  });

  it('finds the IndoPak 16-line page of well-known ayahs', () => {
    expect(pageForVerseKey(INDOPAK_16_EDITION, '1:1')).toBe(1);
    expect(pageForVerseKey(INDOPAK_16_EDITION, '2:1')).toBe(2);
    expect(pageForVerseKey(INDOPAK_16_EDITION, '2:5')).toBe(3);
    expect(pageForVerseKey(INDOPAK_16_EDITION, '114:6')).toBe(548);
  });

  it('knows where each juz and surah starts', () => {
    expect(MADANI_EDITION.juzStartPages[1]).toBe(22);
    expect(INDOPAK_16_EDITION.juzStartPages[1]).toBe(20);
    expect(juzForEditionPage(INDOPAK_16_EDITION, 19)).toBe(1);
    expect(juzForEditionPage(INDOPAK_16_EDITION, 20)).toBe(2);
    expect(juzForEditionPage(INDOPAK_16_EDITION, 548)).toBe(30);
    expect(chapterForEditionPage(INDOPAK_16_EDITION, 1)).toBe(1);
    expect(chapterForEditionPage(INDOPAK_16_EDITION, 2)).toBe(2);
    expect(chapterForEditionPage(MADANI_EDITION, 604)).toBe(114);
  });

  it('page lookups agree with chapter start pages', () => {
    for (const e of [MADANI_EDITION, INDOPAK_16_EDITION]) {
      e.chapterStartPages.forEach((page, index) => {
        expect(pageForLocation(e, index + 1, 1, 1)).toBe(page);
      });
    }
  });

  it('converts a page between prints by the words it opens with', () => {
    expect(convertPage(MADANI_EDITION, MADANI_EDITION, 77)).toBe(77);
    expect(convertPage(MADANI_EDITION, INDOPAK_16_EDITION, 1)).toBe(1);
    expect(convertPage(MADANI_EDITION, INDOPAK_16_EDITION, 604)).toBeGreaterThanOrEqual(547);
    const madaniPage = 300;
    const indo = convertPage(MADANI_EDITION, INDOPAK_16_EDITION, madaniPage);
    expect(indo).toBeGreaterThan(0);
    expect(indo).toBeLessThanOrEqual(548);
    // The IndoPak page it lands on must hold the Madani page's first word.
    const start = MADANI_EDITION.pageStarts[madaniPage - 1]!;
    expect(INDOPAK_16_EDITION.pageStarts[indo - 1]!).toBeLessThanOrEqual(start);
  });

  it('clamps pages into the print', () => {
    expect(clampPage(INDOPAK_16_EDITION, 0)).toBe(1);
    expect(clampPage(INDOPAK_16_EDITION, 604)).toBe(548);
    expect(clampPage(MADANI_EDITION, 604)).toBe(604);
  });
});
