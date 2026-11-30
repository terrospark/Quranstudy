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
  it('follows a repeated phrase, whose word numbers go back', () => {
    const repeated = [
      { position: 1, startMs: 0, endMs: 400 },
      { position: 2, startMs: 400, endMs: 900 },
      { position: 1, startMs: 900, endMs: 1300 },
      { position: 2, startMs: 1300, endMs: 1800 },
      { position: 3, startMs: 1800, endMs: 2400 },
    ];
    expect(wordAt(repeated, 500)).toBe(2);
    expect(wordAt(repeated, 1000)).toBe(1);
    expect(wordAt(repeated, 1900)).toBe(3);
  });
  it('is not stopped by a word listed out of time order', () => {
    const jumbled = [
      { position: 1, startMs: 0, endMs: 400 },
      { position: 3, startMs: 1000, endMs: 1500 },
      { position: 2, startMs: 400, endMs: 900 },
      { position: 4, startMs: 1500, endMs: 2000 },
    ];
    expect(wordAt(jumbled, 500)).toBe(2);
    expect(wordAt(jumbled, 1100)).toBe(3);
    expect(wordAt(jumbled, 1600)).toBe(4);
  });
  it('ignores a word with no length', () => {
    const broken = [
      { position: 1, startMs: 0, endMs: 400 },
      { position: 2, startMs: 900, endMs: 300 },
      { position: 3, startMs: 1000, endMs: 1500 },
    ];
    expect(wordAt(broken, 950)).toBe(1);
    expect(wordAt(broken, 1100)).toBe(3);
  });
});
