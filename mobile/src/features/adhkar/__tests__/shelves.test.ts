import { HISN } from '../hisn.generated';
import { SHELF_KEYS, SHELVES, shelfOf } from '../shelves';

describe('the shelves of the book', () => {
  it('has the twelve shelves, each with chapters', () => {
    expect(SHELVES.map((s) => s.key)).toEqual([...SHELF_KEYS]);
    for (const s of SHELVES) expect(s.chapters.length).toBeGreaterThan(0);
  });

  it('puts every chapter of the book on exactly one shelf, and no id that is not in it', () => {
    const all = SHELVES.flatMap((s) => s.chapters);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort((a, b) => a - b)).toEqual(HISN.map((c) => c.id).sort((a, b) => a - b));
  });

  it('keeps each shelf in the book’s order', () => {
    for (const s of SHELVES) expect(s.chapters).toEqual([...s.chapters].sort((a, b) => a - b));
  });

  it('finds the shelf of a chapter', () => {
    expect(shelfOf(27)).toBe('dayNight');
    expect(shelfOf(95)).toBe('travel');
    expect(shelfOf(0)).toBeNull();
    expect(shelfOf(null)).toBeNull();
  });
});
