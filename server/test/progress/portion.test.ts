import { describe, expect, it } from 'vitest';
import {
  ayahPortion,
  nextPosition,
  normalizePosition,
  pagePortion,
  groupsDone,
  wrapRange,
  firstCompleted,
  juzOfKeys,
} from '../../src/progress/portion.js';

const counts: number[] = Array.from({ length: 114 }, () => 10);
counts[0] = 7;
counts[1] = 286;
counts[113] = 6;

describe('portion', () => {
  it('takes a whole surah', () => {
    expect(ayahPortion('1:1', 7, counts)).toEqual({
      from: '1:1',
      to: '1:7',
      keys: ['1:1', '1:2', '1:3', '1:4', '1:5', '1:6', '1:7'],
    });
  });

  it('crosses surahs', () => {
    expect(ayahPortion('1:5', 5, counts).keys).toEqual(['1:5', '1:6', '1:7', '2:1', '2:2']);
  });

  it('wraps after the last ayah', () => {
    expect(ayahPortion('114:5', 3, counts).keys).toEqual(['114:5', '114:6', '1:1']);
  });

  it('computes the next position', () => {
    expect(nextPosition('1:7', counts)).toBe('2:1');
    expect(nextPosition('114:6', counts)).toBe('1:1');
  });

  it('normalizes positions', () => {
    expect(normalizePosition('2:300', counts)).toBe('1:1');
    expect(normalizePosition('x', counts)).toBe('1:1');
    expect(normalizePosition(null, counts)).toBe('1:1');
    expect(normalizePosition('2:255', counts)).toBe('2:255');
  });

  it('builds a page portion', () => {
    expect(pagePortion([['1:1', '1:2'], ['1:3']])).toEqual({
      from: '1:1',
      to: '1:3',
      keys: ['1:1', '1:2', '1:3'],
    });
  });

  it('wraps a run of units from the last back to the first', () => {
    expect(wrapRange(5, 3, 30)).toEqual([5, 6, 7]);
    expect(wrapRange(30, 1, 30)).toEqual([30]);
    expect(wrapRange(29, 4, 30)).toEqual([29, 30, 1, 2]);
    expect(wrapRange(604, 2, 604)).toEqual([604, 1]);
  });

  it('counts the groups (pages, juz) whose every ayah is ticked', () => {
    const groups = [['1:1', '1:2'], ['1:3'], ['1:4', '1:5']];
    expect(groupsDone(groups, new Set(['1:1', '1:2', '1:4']))).toBe(1);
    expect(groupsDone(groups, new Set(['1:1', '1:2', '1:3', '1:4', '1:5']))).toBe(3);
    expect(groupsDone(groups, new Set())).toBe(0);
  });

  it('names the way that finished the day first, and never changes it', () => {
    expect(firstCompleted(null, { read: true, memorize: false })).toBe('read');
    expect(firstCompleted(null, { read: false, memorize: true })).toBe('memorize');
    expect(firstCompleted(null, { read: false, memorize: false })).toBeNull();
    // Both finish in one request: reading is named, since it is the default way.
    expect(firstCompleted(null, { read: true, memorize: true })).toBe('read');
    expect(firstCompleted('memorize', { read: true, memorize: true })).toBe('memorize');
    expect(firstCompleted('read', { read: false, memorize: true })).toBe('read');
  });

  it('finds the juz of a run of ayat by looking up as few of them as it can', async () => {
    const juz = (k: string) => (Number(k.split(':')[1]) <= 4 ? 1 : 2);
    const looked: string[] = [];
    const keys = ['2:1', '2:2', '2:3', '2:4', '2:5', '2:6'];
    const map = await juzOfKeys(keys, async (k) => {
      looked.push(k);
      return juz(k);
    });
    expect(keys.map((k) => map.get(k))).toEqual([1, 1, 1, 1, 2, 2]);
    expect(looked.length).toBeLessThan(keys.length);
    const same = await juzOfKeys(['2:1', '2:2', '2:3'], async () => 5);
    expect([...same.values()]).toEqual([5, 5, 5]);
    expect((await juzOfKeys([], async () => 1)).size).toBe(0);
    // Keys in any order, even repeated, still get their own juz.
    const shuffled = await juzOfKeys(['2:6', '2:1', '2:5', '2:2', '2:6', '2:3', '2:4'], async (k) =>
      juz(k),
    );
    expect([...shuffled.entries()].sort()).toEqual(
      [
        ['2:1', 1],
        ['2:2', 1],
        ['2:3', 1],
        ['2:4', 1],
        ['2:5', 2],
        ['2:6', 2],
      ].sort(),
    );
  });
});
