import type { Verse } from '../../../api/types';
import { pageRangeOf, stopAtOf } from '../pageRange';

const on = (pages: number[]) => pages.map((pageNumber, i) => ({ verseNumber: i + 1, pageNumber }) as Verse);

describe('pageRangeOf', () => {
  it('is the ayahs that share the page of the one given', () => {
    expect(pageRangeOf(on([1, 1, 2, 2, 2, 3]), 3)).toEqual({ first: 2, last: 4 });
    expect(pageRangeOf(on([1, 1, 2, 2, 2, 3]), 0)).toEqual({ first: 0, last: 1 });
    expect(pageRangeOf(on([1, 1, 2, 2, 2, 3]), 5)).toEqual({ first: 5, last: 5 });
  });

  it('is null for an index outside the surah', () => {
    expect(pageRangeOf(on([1, 1]), 9)).toBeNull();
    expect(pageRangeOf(on([1, 1]), -1)).toBeNull();
    expect(pageRangeOf([], 0)).toBeNull();
  });
});

describe('stopAtOf', () => {
  const parts = (juz: number[], hizb?: number[]) =>
    juz.map((juzNumber, i) => ({ verseNumber: i + 1, juzNumber, hizbNumber: hizb?.[i] }) as Verse);

  it('is the last ayah still in the same juz, counted from the ayah given', () => {
    expect(stopAtOf(parts([1, 1, 1, 2, 2]), 1, 'juz')).toBe(2);
    expect(stopAtOf(parts([1, 1, 1, 2, 2]), 3, 'juz')).toBe(4);
  });

  it('is the last ayah still in the same hizb', () => {
    expect(stopAtOf(parts([1, 1, 1, 1], [1, 1, 2, 2]), 0, 'hizb')).toBe(1);
  });

  it('is undefined for other ranges, and when the ayah does not say its hizb', () => {
    expect(stopAtOf(parts([1, 1]), 0, 'page')).toBeUndefined();
    expect(stopAtOf(parts([1, 1]), 0, 'hizb')).toBeUndefined();
    expect(stopAtOf(parts([1, 1]), 9, 'juz')).toBeUndefined();
  });
});
