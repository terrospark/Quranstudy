import { describe, expect, it } from 'vitest';
import { countLetters } from '../../src/progress/letters.js';

describe('countLetters', () => {
  it('counts the Arabic letters of the basmala as 19', () => {
    expect(countLetters('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ')).toBe(19);
  });
  it('ignores tatweel, marks and spaces', () => {
    expect(countLetters('ـــ')).toBe(0);
    expect(countLetters('')).toBe(0);
    expect(countLetters('  ً ٌ ٍ ')).toBe(0);
  });
});
