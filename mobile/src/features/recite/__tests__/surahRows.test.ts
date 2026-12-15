import type { AyahProgress } from '../../../api/hifz';
import type { Chapter } from '../../../api/types';
import { surahMatches, surahRows } from '../surahRows';

const ch = (id: number, nameSimple: string, translatedName: string, versesCount: number): Chapter => ({
  id,
  nameSimple,
  translatedName,
  versesCount,
  nameArabic: '',
  revelationPlace: 'makkah',
  firstPage: 1,
  bismillahPre: true,
});
const chapters = [ch(1, 'Al-Fatihah', 'The Opener', 7), ch(67, 'Al-Mulk', 'The Sovereignty', 30), ch(112, 'Al-Ikhlas', 'Sincerity', 4)];
const prog = (chapter: number, n: number, status: AyahProgress['status'] = 'memorized'): AyahProgress =>
  ({ verseKey: `${chapter}:${n}`, chapter, juz: 1, status, nextReviewOn: null }) as AyahProgress;

describe('surahMatches', () => {
  it('matches a number by its start, and a name or meaning ignoring case, hyphens and accents', () => {
    expect(surahMatches(chapters[1]!, '6')).toBe(true);
    expect(surahMatches(chapters[1]!, '7')).toBe(false);
    expect(surahMatches(chapters[1]!, 'al mulk')).toBe(true);
    expect(surahMatches(chapters[1]!, 'MULK')).toBe(true);
    expect(surahMatches(chapters[0]!, 'fātiḥah')).toBe(true);
    expect(surahMatches(chapters[2]!, 'sincer')).toBe(true);
    expect(surahMatches(chapters[2]!, 'mulk')).toBe(false);
    expect(surahMatches(chapters[2]!, '  ')).toBe(true);
  });
});

describe('surahRows', () => {
  it('puts the surahs the learner knows first, counting Learning and Memorized ayat, not New ones', () => {
    const rows = surahRows(chapters, [prog(112, 1), prog(112, 2, 'learning'), prog(112, 3, 'new'), prog(67, 1)], '');
    expect(rows.known.map((r) => [r.id, r.known])).toEqual([
      [67, 1],
      [112, 2],
    ]);
    expect(rows.rest.map((r) => r.id)).toEqual([1]);
  });

  it('never counts more known ayat than the surah has', () => {
    const many = Array.from({ length: 6 }, (_, i) => prog(112, i + 1));
    expect(surahRows(chapters, many, '').known[0]!.known).toBe(4);
  });

  it('a query narrows both lists', () => {
    const rows = surahRows(chapters, [prog(112, 1)], 'fat');
    expect(rows.known).toEqual([]);
    expect(rows.rest.map((r) => r.name)).toEqual(['Al-Fatihah']);
  });
});
