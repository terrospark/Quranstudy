import { wordAt } from '../wordTiming';

const segs = [
  { position: 1, startMs: 0, endMs: 400 },
  { position: 2, startMs: 400, endMs: 900 },
  { position: 3, startMs: 1000, endMs: 1500 },
];

describe('wordAt', () => {
  it('returns the word whose segment contains the position', () => {
    expect(wordAt(segs, 0)).toBe(1);
    expect(wordAt(segs, 399)).toBe(1);
    expect(wordAt(segs, 400)).toBe(2);
  });
  it('keeps the earlier word through a gap', () => {
    expect(wordAt(segs, 950)).toBe(2);
  });
  it('keeps the last word after the end', () => {
    expect(wordAt(segs, 1600)).toBe(3);
  });
  it('returns null before the first segment', () => {
    expect(wordAt([{ position: 1, startMs: 200, endMs: 500 }], 100)).toBeNull();
  });
  it('returns null with no segments', () => {
    expect(wordAt([], 500)).toBeNull();
  });
});
