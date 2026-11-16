import type { Verse } from '../../../api/types';
import { pageRangeOf } from '../pageRange';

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
