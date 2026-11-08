import { describe, expect, it } from 'vitest';
import {
  ayahPortion,
  nextPosition,
  normalizePosition,
  pagePortion,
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
});
