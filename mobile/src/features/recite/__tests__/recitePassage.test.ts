import type { AyahProgress, AyahStatus } from '../../../api/hifz';
import type { Verse, Word } from '../../../api/types';
import { MADANI_PAGE_STARTS } from '../../reader/mushafEditionData';
import { applyAmount, MAX_CHOSEN_AYAT, MAX_CHOSEN_PAGES, MAX_PASSAGE_AYAT, passageFromVerses, pickPassage } from '../recitePassage';

const ayah = (verseKey: string, status: AyahStatus): AyahProgress => ({
  verseKey,
  chapter: Number(verseKey.split(':')[0]),
  juz: 1,
  status,
  nextReviewOn: null,
});
const run = (chapter: number, from: number, to: number, status: AyahStatus) =>
  Array.from({ length: to - from + 1 }, (_, i) => ayah(`${chapter}:${from + i}`, status));

it("starts at the first due ayah, ahead of a Learning ayah elsewhere", () => {
  const progress = [ayah('2:1', 'learning'), ...run(67, 3, 5, 'memorized')];
  expect(pickPassage(progress, ['67:3', '2:1'])).toEqual({ chapter: 67, from: 3, to: 5 });
});

it('stops the run at the first ayah marked New', () => {
  const progress = [...run(67, 1, 3, 'memorized'), ayah('67:4', 'new'), ayah('67:5', 'memorized')];
  expect(pickPassage(progress, ['67:1'])).toEqual({ chapter: 67, from: 1, to: 3 });
});

it('stops the run at the first ayah that is not marked at all', () => {
  const progress = [...run(67, 1, 2, 'learning'), ayah('67:4', 'learning')];
  expect(pickPassage(progress, ['67:1'])).toEqual({ chapter: 67, from: 1, to: 2 });
});

it(`never asks for more than ${MAX_PASSAGE_AYAT} ayat`, () => {
  expect(MAX_PASSAGE_AYAT).toBe(10);
  expect(pickPassage(run(2, 1, 40, 'memorized'), ['2:5'])).toEqual({ chapter: 2, from: 5, to: 14 });
});

it('starts at the first Learning ayah when nothing is due', () => {
  const progress = [...run(1, 1, 7, 'memorized'), ...run(78, 2, 4, 'learning')];
  expect(pickPassage(progress, [])).toEqual({ chapter: 78, from: 2, to: 4 });
});

it('takes a due ayah on its own when the list of statuses does not have it', () => {
  expect(pickPassage([], ['36:9'])).toEqual({ chapter: 36, from: 9, to: 9 });
});

it('offers Al-Fatihah when nothing is marked', () => {
  expect(pickPassage([], [])).toEqual({ chapter: 1, from: 1, to: 7 });
  expect(pickPassage([ayah('2:1', 'new')], [])).toEqual({ chapter: 1, from: 1, to: 7 });
});

it('ignores a malformed due key', () => {
  expect(pickPassage(run(78, 1, 2, 'learning'), ['', 'x:y'])).toEqual({ chapter: 78, from: 1, to: 2 });
});

const w = (position: number, textUthmani: string, audioUrl: string | null, charType = 'word') =>
  ({ position, charType, textUthmani, audioUrl }) as Word;
const v = (verseKey: string, words: Word[]) =>
  ({ verseKey, verseNumber: Number(verseKey.split(':')[1]), words }) as Verse;

describe('passageFromVerses', () => {
  it('keeps only words, in order, with their audio', () => {
    const verses = [
      v('1:1', [w(1, 'a', 'https://x/001_001_001.mp3'), w(2, 'b', null), w(3, '١', 'https://x/end.mp3', 'end')]),
      v('1:2', [w(1, 'c', 'https://x/001_002_001.mp3'), w(2, '٢', null, 'end')]),
      v('1:3', [w(1, 'd', null)]),
    ];
    expect(passageFromVerses({ chapter: 1, from: 1, to: 2 }, verses, 'Al-Fatihah')).toEqual({
      chapter: 1,
      surahName: 'Al-Fatihah',
      from: 1,
      to: 2,
      ayat: [
        {
          verseKey: '1:1',
          number: 1,
          words: [
            { text: 'a', key: '1:1:1', audioUrl: 'https://x/001_001_001.mp3' },
            { text: 'b', key: '1:1:2', audioUrl: null },
          ],
        },
        { verseKey: '1:2', number: 2, words: [{ text: 'c', key: '1:2:1', audioUrl: 'https://x/001_002_001.mp3' }] },
      ],
    });
  });

  it('returns null when an ayah in the range is missing', () => {
    const verses = [v('1:1', [w(1, 'a', null)]), v('1:3', [w(1, 'c', null)])];
    expect(passageFromVerses({ chapter: 1, from: 1, to: 3 }, verses, 'Al-Fatihah')).toBeNull();
  });

  it("text is the API's textUthmani byte for byte", () => {
    const marked = 'ٱلۡحَمۡدُ'; // sukun-style marks (U+06E1)
    expect(marked).toContain('\u06E1');
    const out = passageFromVerses({ chapter: 1, from: 2, to: 2 }, [v('1:2', [w(1, marked, null)])], 'Al-Fatihah');
    expect(out?.ayat[0].words[0].text === marked).toBe(true);
  });
});

it('keeps to a surah the learner chose, starting at what is due there', () => {
  const progress = [...run(67, 1, 5, 'memorized'), ...run(78, 1, 3, 'learning')];
  expect(pickPassage(progress, ['67:3'], { id: 78, versesCount: 40 })).toEqual({ chapter: 78, from: 1, to: 3 });
  expect(pickPassage(progress, ['67:3', '78:2'], { id: 78, versesCount: 40 })).toEqual({ chapter: 78, from: 2, to: 3 });
});

it('in a chosen surah with nothing due or Learning, starts at the first memorized ayah', () => {
  // Only Al-Mulk 20-30 memorized, none due: not 67:1-10, which the learner does not know.
  expect(pickPassage(run(67, 20, 30, 'memorized'), [], { id: 67, versesCount: 30 })).toEqual({ chapter: 67, from: 20, to: 29 });
  expect(pickPassage([...run(67, 25, 26, 'memorized'), ...run(67, 4, 5, 'memorized')], [], { id: 67, versesCount: 30 })).toEqual({
    chapter: 67,
    from: 4,
    to: 5,
  });
});

it('opens a chosen surah the learner knows none of at its first ayat', () => {
  expect(pickPassage([], ['67:3'], { id: 2, versesCount: 286 })).toEqual({ chapter: 2, from: 1, to: MAX_PASSAGE_AYAT });
  expect(pickPassage([], [], { id: 112, versesCount: 4 })).toEqual({ chapter: 112, from: 1, to: 4 });
});

describe('the amount the learner asked for', () => {
  const at = (chapter: number, from: number) => ({ chapter, from, to: from });

  it('counts ayat from where the suggestion starts, known or not', () => {
    expect(applyAmount(at(2, 5), { unit: 'ayat', count: 12 }, 286)).toEqual({ range: { chapter: 2, from: 5, to: 16 }, count: 12, max: MAX_CHOSEN_AYAT });
  });

  it('stops at the end of the surah, and says how many there really are', () => {
    expect(applyAmount(at(112, 2), { unit: 'ayat', count: 20 }, 4)).toEqual({ range: { chapter: 112, from: 2, to: 4 }, count: 3, max: 3 });
    expect(applyAmount(at(112, 1), { unit: 'pages', count: 5 }, 4)).toEqual({ range: { chapter: 112, from: 1, to: 4 }, count: 1, max: 1 });
  });

  it('gives whole printed pages, from the first ayah of the page the suggestion starts on', () => {
    // Al-Baqarah: page 3 opens at 2:6 and page 4 at 2:17.
    expect(applyAmount(at(2, 10), { unit: 'pages', count: 1 }, 286).range).toEqual({ chapter: 2, from: 6, to: 16 });
    expect(applyAmount(at(2, 10), { unit: 'pages', count: 2 }, 286).range).toEqual({ chapter: 2, from: 6, to: 24 });
  });

  it('on a page shared with another surah, takes only the ayat of its own', () => {
    // Page 50 opens Ali 'Imran; Al-Baqarah ends on page 49.
    expect(applyAmount(at(2, 286), { unit: 'pages', count: 3 }, 286)).toMatchObject({ range: { from: 283, to: 286 }, count: 1, max: 1 });
    // Al-Falaq starts part way down page 604, which opens with Al-Ikhlas.
    expect(applyAmount(at(113, 3), { unit: 'pages', count: 1 }, 5).range).toEqual({ chapter: 113, from: 1, to: 5 });
  });

  it('is never more than the most allowed, nor less than one', () => {
    expect(applyAmount(at(2, 1), { unit: 'ayat', count: 999 }, 286).count).toBe(MAX_CHOSEN_AYAT);
    expect(applyAmount(at(2, 1), { unit: 'pages', count: 999 }, 286).count).toBe(MAX_CHOSEN_PAGES);
    expect(applyAmount(at(2, 1), { unit: 'ayat', count: 0 }, 286).range).toEqual({ chapter: 2, from: 1, to: 1 });
    expect(applyAmount(at(2, 1), { unit: 'pages', count: NaN }, 286).count).toBe(1);
  });

  it('keeps the start the learner pointed from, in its own surah only', () => {
    expect(applyAmount(at(2, 10), { unit: 'ayat', count: 3, from: { chapter: 2, verse: 6 } }, 286).range).toEqual({ chapter: 2, from: 6, to: 8 });
    expect(applyAmount(at(3, 10), { unit: 'ayat', count: 3, from: { chapter: 2, verse: 6 } }, 200).range).toEqual({ chapter: 3, from: 10, to: 12 });
  });

  it('can count on every printed page opening with a new ayah', () => {
    expect(MADANI_PAGE_STARTS).toHaveLength(604);
    expect(MADANI_PAGE_STARTS.every((s) => s % 1000 === 1)).toBe(true);
  });
});
