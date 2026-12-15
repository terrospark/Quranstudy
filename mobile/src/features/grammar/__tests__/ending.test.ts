import { ENDING_BEFORE, endingFor, endingFallFor } from '../ending';

const FATHA = 'َ', DAMMA = 'ُ', KASRA = 'ِ', DAMMATAN = 'ٌ', KASRATAN = 'ٍ';
const last = (s: string) => s[s.length - 1];

describe('watch the ending fall', () => {
  it('ends the bare word in -u, with two marks for the -n', () => {
    const e = endingFor({ before: 'none', known: false });
    expect(e.word).toBe('بَيْتٌ');
    expect(last(e.word)).toBe(DAMMATAN);
    expect(e).toMatchObject({ place: 'above', marks: 2, sound: 'un', english: 'A house' });
  });

  it('takes the -n away when al- makes the word known', () => {
    const e = endingFor({ before: 'none', known: true });
    expect(e.word).toBe('الْبَيْتُ');
    expect(last(e.word)).toBe(DAMMA);
    expect(e).toMatchObject({ place: 'above', marks: 1, sound: 'u', english: 'The house' });
  });

  it.each(ENDING_BEFORE.filter((b) => b.id !== 'none'))('drops the ending below the line after $en', (b) => {
    const known = endingFor({ before: b.id, known: true });
    expect(known.word).toBe('الْبَيْتِ');
    expect(last(known.word)).toBe(KASRA);
    expect(known).toMatchObject({ place: 'below', marks: 1, sound: 'i', before: b.ar });
    expect(known.english).toBe(`${b.en} the house`);
    const bare = endingFor({ before: b.id, known: false });
    expect(last(bare.word)).toBe(KASRATAN);
    expect(bare).toMatchObject({ place: 'below', marks: 2, sound: 'in' });
  });

  it('explains every state in English only, and never uses a fatha ending', () => {
    for (const b of ENDING_BEFORE)
      for (const known of [true, false]) {
        const e = endingFor({ before: b.id, known });
        expect(e.why.trim()).not.toBe('');
        expect(/[؀-ۿ]/.test(e.why + e.english)).toBe(false);
        expect(last(e.word)).not.toBe(FATHA);
      }
  });

  it('appears only in the chapters that teach al- and “in”', () => {
    expect(endingFallFor('b1-03')).toBe(true);
    expect(endingFallFor('b1-04a')).toBe(true);
    expect(endingFallFor('b1-04b')).toBe(true);
    expect(endingFallFor('b1-01')).toBe(false);
    expect(endingFallFor('b1-19')).toBe(false);
  });
});
