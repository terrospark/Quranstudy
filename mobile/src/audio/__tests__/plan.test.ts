import { nextCursor, type Cursor } from '../plan';
import type { PlaybackPrefs } from '../../state/playback';

const prefs = (p: Partial<PlaybackPrefs>): PlaybackPrefs => ({ repeatAyah: 1, repeatRange: 1, rate: 1, translationAudio: false, ...p });

/** Walks the plan from the range start, listing each index played, until 'end'. */
function walk(range: { first: number; last: number }, p: PlaybackPrefs): number[] {
  const out: number[] = [];
  let c: Cursor | 'end' = { index: range.first, ayahRep: 1, rangeRep: 1 };
  while (c !== 'end' && out.length < 50) {
    out.push(c.index);
    c = nextCursor(c, range, p);
  }
  return out;
}

describe('nextCursor', () => {
  it('repeats each ayah then advances', () => {
    const range = { first: 0, last: 1 };
    const p = prefs({ repeatAyah: 3 });
    expect(walk(range, p)).toEqual([0, 0, 0, 1, 1, 1]);
    expect(nextCursor({ index: 0, ayahRep: 1, rangeRep: 1 }, range, p)).toEqual({ index: 0, ayahRep: 2, rangeRep: 1 });
    expect(nextCursor({ index: 0, ayahRep: 3, rangeRep: 1 }, range, p)).toEqual({ index: 1, ayahRep: 1, rangeRep: 1 });
    expect(nextCursor({ index: 1, ayahRep: 3, rangeRep: 1 }, range, p)).toBe('end');
  });

  it('repeats the range', () => {
    const range = { first: 0, last: 1 };
    const p = prefs({ repeatRange: 2 });
    expect(walk(range, p)).toEqual([0, 1, 0, 1]);
    expect(nextCursor({ index: 1, ayahRep: 1, rangeRep: 1 }, range, p)).toEqual({ index: 0, ayahRep: 1, rangeRep: 2 });
    expect(nextCursor({ index: 1, ayahRep: 1, rangeRep: 2 }, range, p)).toBe('end');
  });

  it('single ayah range', () => {
    const range = { first: 4, last: 4 };
    expect(walk(range, prefs({}))).toEqual([4]);
    expect(walk(range, prefs({ repeatAyah: 2, repeatRange: 3 }))).toEqual([4, 4, 4, 4, 4, 4]);
  });

  it('a range that does not start at 0 restarts at its first ayah', () => {
    expect(walk({ first: 2, last: 3 }, prefs({ repeatRange: 2 }))).toEqual([2, 3, 2, 3]);
  });
});
