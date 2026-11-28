import { LOOKAHEAD, advance, heardWords, matchKey, normaliseArabic } from '../arabicMatch';

const BASMALAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
const keys = (text: string) => text.split(' ').map(matchKey);
// Al-Fatihah 1:1–1:3 as the reader receives it.
const OPENING = keys(`${BASMALAH} ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ`);

describe('normaliseArabic', () => {
  it('strips Quranic marks and unifies the alif', () => {
    expect(normaliseArabic(BASMALAH)).toBe('بسم الله الرحمن الرحيم');
  });

  it('unifies alif, ya, ta marbuta and hamza seats, and collapses spaces', () => {
    expect(normaliseArabic('أَحَدٌ  إِلَىٰ   رَحْمَة')).toBe('احد الي رحمه');
    expect(normaliseArabic('مُؤْمِن شَيْء بِئْسَ')).toBe('مومن شي بيس');
  });
});

describe('matchKey', () => {
  it('lets the Quranic spelling meet the everyday spelling a recogniser writes', () => {
    expect(matchKey('ٱلْعَـٰلَمِينَ')).toBe(matchKey('العالمين'));
    expect(matchKey('مَـٰلِكِ')).toBe(matchKey('مالك'));
    expect(matchKey('ٱلصِّرَٰطَ')).toBe(matchKey('الصراط'));
    expect(matchKey('ٱللَّهِ')).not.toBe(matchKey('لِلَّهِ'));
  });
});

describe('heardWords', () => {
  it('splits a transcript into comparable words', () => {
    expect(heardWords(' بسم  الله الرحمن ')).toEqual(keys('بسم الله الرحمن'));
    expect(heardWords('')).toEqual([]);
  });
});

describe('advance', () => {
  it('looks two words ahead', () => expect(LOOKAHEAD).toBe(2));

  it('moves one word for each expected word heard', () => {
    expect(advance(OPENING, 0, heardWords('بسم'))).toBe(1);
    expect(advance(OPENING, 0, heardWords('بسم الله الرحمن الرحيم'))).toBe(4);
    expect(advance(OPENING, 4, heardWords('الحمد لله رب العالمين'))).toBe(8);
  });

  it('ignores a word that is not expected', () => {
    expect(advance(OPENING, 0, heardWords('كتاب'))).toBe(0);
    expect(advance(OPENING, 0, heardWords('بسم كتاب الله'))).toBe(2);
  });

  it('reveals up to a word heard two ahead, so a dropped word does not stall', () => {
    expect(advance(OPENING, 0, heardWords('الرحمن'))).toBe(3);
  });

  it('does not jump three ahead', () => {
    expect(advance(OPENING, 0, heardWords('الرحيم'))).toBe(0);
  });

  it('does not jump to a later occurrence of a repeated word', () => {
    expect(advance(OPENING, 4, heardWords('الرحمن الرحيم'))).toBe(4);
  });

  it('never passes the end or falls below where it started', () => {
    expect(advance(OPENING, 8, heardWords('الرحمن الرحيم الرحيم بسم'))).toBe(10);
    expect(advance(OPENING, 10, heardWords('بسم'))).toBe(10);
    expect(advance(OPENING, 3, [])).toBe(3);
  });
});
