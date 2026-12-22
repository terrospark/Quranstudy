import type { Verse } from '../../../api/types';
import { grewAround, pageEndRuns, startCovers } from '../studyStart';

const ayat = (from: number, to: number, pageOf: (n: number) => number = () => 1) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ verseKey: `2:${from + i}`, verseNumber: from + i, pageNumber: pageOf(from + i) })) as unknown as Verse[];

describe('startCovers', () => {
  const start = ayat(1, 50);
  it('shows the first ayat when the reader opens at the top or at one of them', () => {
    expect(startCovers(start, undefined, null)).toBe(true);
    expect(startCovers(start, 50, null)).toBe(true);
    expect(startCovers(start, undefined, '2:7')).toBe(true);
  });
  it('waits for the whole surah when it opens at, or is playing, a later ayah', () => {
    expect(startCovers(start, 255, null)).toBe(false);
    expect(startCovers(start, undefined, '2:255')).toBe(false);
  });
  it('is not held up by another surah playing', () => {
    expect(startCovers(start, undefined, '3:190')).toBe(true);
  });
});

describe('pageEndRuns', () => {
  const byTen = (n: number) => Math.ceil(n / 10);
  it('gives the last ayah of each printed page its page of ayat', () => {
    const ends = pageEndRuns(ayat(1, 20, byTen), true);
    expect([...ends.keys()]).toEqual(['2:10', '2:20']);
    expect(ends.get('2:20')).toHaveLength(10);
  });
  it('leaves out the last page while more ayat are coming: it may go on', () => {
    expect([...pageEndRuns(ayat(1, 15, byTen), false).keys()]).toEqual(['2:10']);
  });
});

describe('grewAround', () => {
  const some = ['2:1', '2:2'];
  const all = ['2:1', '2:2', '2:3'];
  it('is true when the rest arrive below an ayah already listed', () => expect(grewAround(some, all, '2:2')).toBe(true));
  it('is false when that ayah was not listed before', () => expect(grewAround(some, all, '2:3')).toBe(false));
  it('is false for the first list and for another surah', () => {
    expect(grewAround(undefined, all, '2:1')).toBe(false);
    expect(grewAround(['3:1'], all, '2:1')).toBe(false);
  });
});
