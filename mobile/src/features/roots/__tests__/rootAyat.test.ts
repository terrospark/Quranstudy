import type { RootDetail } from '../../../api/roots';
import { firstPlace, nearestSurah, rootAyat, stepSurah } from '../rootAyat';

const detail: RootDetail = {
  letters: 'عون',
  occurrences: 4,
  meaning: [],
  forms: [
    { lemma: 'a', formLabel: 'verb', gloss: null, count: 3, occurrences: [
      { location: '5:2:20', verseKey: '5:2' },
      { location: '2:45:1', verseKey: '2:45' },
      { location: '0:1:1', verseKey: 'bad' },
    ] },
    { lemma: 'b', formLabel: 'noun', gloss: null, count: 1, occurrences: [{ location: '5:2:24', verseKey: '5:2' }] },
  ],
};

it('lists each ayah once in the order of the Quran, with every word of the root in it', () => {
  expect(rootAyat(detail)).toEqual([
    { verseKey: '2:45', chapter: 2, verse: 45, locations: ['2:45:1'] },
    { verseKey: '5:2', chapter: 5, verse: 2, locations: ['5:2:20', '5:2:24'] },
  ]);
});

it('a form\'s first place is its earliest ayah', () => {
  expect(firstPlace(detail.forms[0])).toEqual({ chapter: 2, verseKey: '2:45' });
  expect(firstPlace({ ...detail.forms[0], occurrences: [] })).toBeNull();
});

it('a touch lands on the nearest surah with the root, the earlier one on a tie', () => {
  const perSurah = new Array<number>(114).fill(0);
  perSurah[1] = 2; // surah 2: row 0, column 1
  perSurah[97] = 1; // surah 98: row 5, column 2
  expect(nearestSurah(perSurah, 0, 0)).toBe(2);
  expect(nearestSurah(perSurah, 5, 18)).toBe(98);
  expect(nearestSurah(new Array<number>(114).fill(0), 0, 0)).toBeNull();
  perSurah[3] = 1; // surah 4: column 3; column 2 is as far from 2 as from 4
  expect(nearestSurah(perSurah, 0, 2)).toBe(2);
});

it('steps to the next or previous surah with the root and stops at the ends', () => {
  const perSurah = new Array<number>(114).fill(0);
  perSurah[1] = 1;
  perSurah[97] = 1;
  expect(stepSurah(perSurah, 2, 1)).toBe(98);
  expect(stepSurah(perSurah, 98, 1)).toBe(98);
  expect(stepSurah(perSurah, 98, -1)).toBe(2);
  expect(stepSurah(perSurah, 2, -1)).toBe(2);
});
