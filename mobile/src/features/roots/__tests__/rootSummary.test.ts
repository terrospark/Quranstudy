import type { RootDetail, RootForm } from '../../../api/roots';
import { rootSummary } from '../rootSummary';

const form = (keys: string[], lemma = 'كِتَٰب'): RootForm => ({
  lemma,
  formLabel: 'noun',
  gloss: null,
  count: keys.length,
  occurrences: keys.map((verseKey, i) => ({ location: `${verseKey}:${i + 1}`, verseKey })),
});
const detail = (forms: RootForm[]): RootDetail => ({
  letters: 'كتب',
  occurrences: forms.reduce((n, f) => n + f.count, 0),
  meaning: [],
  forms,
});

describe('rootSummary', () => {
  it('one occurrence is one word in one ayah in one surah', () => {
    const s = rootSummary(detail([form(['2:2'])]));
    expect(s).toMatchObject({ words: 1, ayat: 1, surahs: 1, max: 1, top: [[2, 1]] });
    expect(s.perSurah).toHaveLength(114);
    expect(s.perSurah[1]).toBe(1);
  });

  it('two occurrences in one ayah count as one ayah, across forms too', () => {
    const s = rootSummary(detail([form(['2:2', '2:2']), form(['2:2'], 'كَتَبَ')]));
    expect(s).toMatchObject({ words: 3, ayat: 1, surahs: 1, max: 3 });
  });

  it('a verse key outside surahs 1 to 114 is left off the map but still counted as a word', () => {
    const s = rootSummary(detail([form(['2:2', '115:1', '0:3', 'x:1'])]));
    expect(s.words).toBe(4);
    expect(s.surahs).toBe(1);
    expect(s.perSurah.reduce((a, b) => a + b, 0)).toBe(1);
  });

  it('top is the five largest surahs, ties by surah number', () => {
    const s = rootSummary(detail([form(['9:1', '3:1', '3:2', '7:1', '5:1', '4:1', '2:1', '2:2', '2:3'])]));
    expect(s.top).toEqual([
      [2, 3],
      [3, 2],
      [4, 1],
      [5, 1],
      [7, 1],
    ]);
    expect(s.max).toBe(3);
  });

  it('a root with no forms is all zeros', () => {
    const s = rootSummary({ letters: 'كتب', occurrences: 0, meaning: [], forms: [] });
    expect(s).toMatchObject({ words: 0, ayat: 0, surahs: 0, max: 0, top: [] });
    expect(s.perSurah).toHaveLength(114);
  });

  it('5,000 occurrences are counted correctly', () => {
    const keys = Array.from({ length: 5000 }, (_, i) => `${(i % 114) + 1}:${(i % 50) + 1}`);
    const s = rootSummary(detail([form(keys.slice(0, 2500)), form(keys.slice(2500), 'كَتَبَ')]));
    expect(s.words).toBe(5000);
    expect(s.surahs).toBe(114);
    expect(s.ayat).toBe(new Set(keys).size);
    expect(s.perSurah.reduce((a, b) => a + b, 0)).toBe(5000);
    expect(s.top).toHaveLength(5);
  });
});
