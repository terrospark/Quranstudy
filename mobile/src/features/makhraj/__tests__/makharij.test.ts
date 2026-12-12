import { LETTERS, PLACES, placeOf } from '../makharij';

const ALPHABET = 'ءابتثجحخدذرزسشصضطظعغفقكلمنهوي'.split('');

describe('makharij', () => {
  it('gives every letter of the alphabet, and hamza, exactly one place', () => {
    expect(LETTERS.map((l) => l.letter).sort()).toEqual([...ALPHABET].sort());
    for (const ch of ALPHABET) expect(placeOf(ch)).toBeDefined();
  });

  it('uses every place, and only known places', () => {
    const used = new Set(LETTERS.map((l) => l.place));
    expect([...used].sort()).toEqual(PLACES.map((p) => p.id).sort());
  });

  it('puts the classical groups together', () => {
    const group = (id: string) => LETTERS.filter((l) => l.place === id).map((l) => l.letter).sort();
    expect(group(placeOf('ء')!.id)).toEqual(['ء', 'ه'].sort());
    expect(group(placeOf('ع')!.id)).toEqual(['ح', 'ع'].sort());
    expect(group(placeOf('غ')!.id)).toEqual(['خ', 'غ'].sort());
    expect(group(placeOf('ج')!.id)).toEqual(['ج', 'ش', 'ي'].sort());
    expect(group(placeOf('ت')!.id)).toEqual(['ت', 'د', 'ط'].sort());
    expect(group(placeOf('ص')!.id)).toEqual(['ز', 'س', 'ص'].sort());
    expect(group(placeOf('ث')!.id)).toEqual(['ث', 'ذ', 'ظ'].sort());
    expect(group(placeOf('ب')!.id)).toEqual(['ب', 'م', 'و'].sort());
    expect(group(placeOf('ض')!.id)).toEqual(['ض']);
    expect(placeOf('ق')!.id).not.toBe(placeOf('ك')!.id);
  });

  it('draws the throat behind the tongue and the lips in front', () => {
    expect(placeOf('ء')!.x).toBeGreaterThan(placeOf('ق')!.x);
    expect(placeOf('ق')!.x).toBeGreaterThan(placeOf('ت')!.x);
    expect(placeOf('ت')!.x).toBeGreaterThan(placeOf('ب')!.x);
    expect(placeOf('ء')!.y).toBeGreaterThan(placeOf('ع')!.y);
    expect(placeOf('ع')!.y).toBeGreaterThan(placeOf('غ')!.y);
  });
});
