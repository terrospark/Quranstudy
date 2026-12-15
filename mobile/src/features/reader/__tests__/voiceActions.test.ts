import { describeCommand, rateFor, repeatFor, voicePath } from '../voiceActions';

const chapters = [
  { id: 1, nameSimple: 'Al-Fatihah', firstPage: 1 },
  { id: 2, nameSimple: 'Al-Baqarah', firstPage: 2 },
  { id: 18, nameSimple: 'Al-Kahf', firstPage: 293 },
  { id: 19, nameSimple: 'Maryam', firstPage: 305 },
] as never;

describe('voicePath', () => {
  it('opens the reader at a surah, an ayah, a juz and a page', () => {
    expect(voicePath({ type: 'jumpChapter', chapter: 18 }, chapters)).toBe('/reader/18');
    expect(voicePath({ type: 'jumpAyah', chapter: 2, verse: 255 }, chapters)).toBe('/reader/2?verse=255');
    expect(voicePath({ type: 'jumpJuz', juz: 1 }, chapters)).toBe('/reader/1?verse=1');
    expect(voicePath({ type: 'jumpJuz', juz: 3 }, chapters)).toBe('/reader/2?verse=253');
    expect(voicePath({ type: 'jumpJuz', juz: 30 }, chapters)).toBe('/reader/78?verse=1');
    expect(voicePath({ type: 'jumpPage', page: 300 }, chapters)).toBe('/reader/18?page=300');
  });

  it('searches with the words said', () => {
    expect(voicePath({ type: 'search', query: 'day of judgement' }, chapters)).toBe('/search?q=day%20of%20judgement');
  });

  it('has no place for a playing command', () => {
    expect(voicePath({ type: 'play' }, chapters)).toBeNull();
  });
});

describe('describeCommand', () => {
  it('names the place back to the Learner', () => {
    expect(describeCommand({ type: 'jumpChapter', chapter: 18 }, chapters)).toBe('Surah Al-Kahf');
    expect(describeCommand({ type: 'jumpAyah', chapter: 2, verse: 255 }, chapters)).toBe('Surah Al-Baqarah · Ayah 2:255');
    expect(describeCommand({ type: 'jumpJuz', juz: 30 }, chapters)).toBe('Juz 30');
    expect(describeCommand({ type: 'jumpPage', page: 50 }, chapters)).toBe('Page 50');
    expect(describeCommand({ type: 'search', query: 'mercy' }, chapters)).toBe('Search for “mercy”');
    expect(describeCommand({ type: 'repeat', times: 3 }, chapters)).toBe('Repeat each ayah 3 times');
    expect(describeCommand({ type: 'nextAyah' }, chapters)).toBe('Next ayah');
  });
});

describe('rateFor', () => {
  const rates = [0.5, 0.75, 1, 1.25, 1.5, 2];
  it('steps one speed at a time and stops at the ends', () => {
    expect(rateFor('slower', rates, 1)).toBe(0.75);
    expect(rateFor('faster', rates, 1)).toBe(1.25);
    expect(rateFor('slower', rates, 0.5)).toBeNull();
    expect(rateFor('faster', rates, 2)).toBeNull();
    expect(rateFor('normalSpeed', rates, 1.5)).toBe(1);
  });
});

describe('repeatFor', () => {
  const options = [1, 2, 3, 5];
  it('picks the nearest repeat on offer', () => {
    expect(repeatFor(3, options)).toBe(3);
    expect(repeatFor(4, options)).toBe(5);
    expect(repeatFor(10, options)).toBe(5);
    expect(repeatFor(1, options)).toBe(1);
    expect(repeatFor(0, options)).toBeNull();
  });
});
