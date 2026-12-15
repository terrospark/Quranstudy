import { mayGoOn, matchSurah, nameSound, parseHeard, parseVoiceCommand, voiceVocabulary, type VoiceCommand } from '../voiceCommands';

const chapter = (id: number, nameSimple: string, translatedName: string, versesCount: number) => ({
  id,
  nameSimple,
  translatedName,
  versesCount,
});

const CHAPTERS = [
  chapter(1, 'Al-Fatihah', 'The Opener', 7),
  chapter(2, 'Al-Baqarah', 'The Cow', 286),
  chapter(3, "Ali 'Imran", 'Family of Imran', 200),
  chapter(4, 'An-Nisa', 'The Women', 176),
  chapter(6, "Al-An'am", 'The Cattle', 165),
  chapter(18, 'Al-Kahf', 'The Cave', 110),
  chapter(36, 'Ya-Sin', 'Ya Sin', 83),
  chapter(55, 'Ar-Rahman', 'The Beneficent', 78),
  chapter(56, "Al-Waqi'ah", 'The Inevitable', 96),
  chapter(67, 'Al-Mulk', 'The Sovereignty', 30),
  chapter(112, 'Al-Ikhlas', 'The Sincerity', 4),
  chapter(113, 'Al-Falaq', 'The Daybreak', 5),
  chapter(114, 'An-Nas', 'Mankind', 6),
];

const ctx = { chapters: CHAPTERS, currentChapter: 18 };
const parse = (said: string) => parseVoiceCommand(said, ctx);

const cases: [string, VoiceCommand | null][] = [
  // play / pause
  ['play', { type: 'play' }],
  ['Play.', { type: 'play' }],
  ['play please', { type: 'play' }],
  ['can you play', { type: 'play' }],
  ['resume', { type: 'play' }],
  ['continue', { type: 'play' }],
  ['start reciting', { type: 'play' }],
  ['start the recitation', { type: 'play' }],
  ['OK play it', { type: 'play' }],
  ['unpause', { type: 'play' }],
  ['pause', { type: 'pause' }],
  ['Pause!', { type: 'pause' }],
  ['stop', { type: 'pause' }],
  ['stop it', { type: 'pause' }],
  ['please stop the audio', { type: 'pause' }],
  ['hold on', { type: 'pause' }],
  ['wait', { type: 'pause' }],
  ['pause playback', { type: 'pause' }],
  // next / previous ayah
  ['next', { type: 'nextAyah' }],
  ['next ayah', { type: 'nextAyah' }],
  ['next aya', { type: 'nextAyah' }],
  ['next verse', { type: 'nextAyah' }],
  ['skip', { type: 'nextAyah' }],
  ['skip ahead', { type: 'nextAyah' }],
  ['go forward', { type: 'nextAyah' }],
  ['the next one', { type: 'nextAyah' }],
  ['next ayah please', { type: 'nextAyah' }],
  ['previous', { type: 'previousAyah' }],
  ['previous ayah', { type: 'previousAyah' }],
  ['go back', { type: 'previousAyah' }],
  ['back', { type: 'previousAyah' }],
  ['go back one ayah', { type: 'previousAyah' }],
  ['last verse', { type: 'previousAyah' }],
  ['rewind', { type: 'previousAyah' }],
  ['the ayah before', { type: 'previousAyah' }],
  // repeat
  ['repeat each ayah three times', { type: 'repeat', times: 3 }],
  ['repeat three times', { type: 'repeat', times: 3 }],
  ['repeat 3 times', { type: 'repeat', times: 3 }],
  ['repeat twice', { type: 'repeat', times: 2 }],
  ['repeat each ayah five times', { type: 'repeat', times: 5 }],
  ['repeat it ten times', { type: 'repeat', times: 10 }],
  ['repeat once', { type: 'repeat', times: 1 }],
  ['repeat one time', { type: 'repeat', times: 1 }],
  ['stop repeating', { type: 'repeat', times: 1 }],
  ['no repeat', { type: 'repeat', times: 1 }],
  ['repeat off', { type: 'repeat', times: 1 }],
  ['repeat', null],
  // speed
  ['slower', { type: 'slower' }],
  ['slow down', { type: 'slower' }],
  ['go slower please', { type: 'slower' }],
  ['speed down', { type: 'slower' }],
  ['read slowly', { type: 'slower' }],
  ['faster', { type: 'faster' }],
  ['speed up', { type: 'faster' }],
  ['a bit quicker', { type: 'faster' }],
  ['normal speed', { type: 'normalSpeed' }],
  ['normal', { type: 'normalSpeed' }],
  ['regular speed', { type: 'normalSpeed' }],
  ['reset speed', { type: 'normalSpeed' }],
  ['default speed', { type: 'normalSpeed' }],
  // surah by name
  ['surah al baqarah', { type: 'jumpChapter', chapter: 2 }],
  ['go to surah al-baqarah', { type: 'jumpChapter', chapter: 2 }],
  ['open surah baqarah', { type: 'jumpChapter', chapter: 2 }],
  ['surah bakara', { type: 'jumpChapter', chapter: 2 }],
  ['sura baqara', { type: 'jumpChapter', chapter: 2 }],
  ['Sarah Baqarah', { type: 'jumpChapter', chapter: 2 }],
  ['surat al kahf', { type: 'jumpChapter', chapter: 18 }],
  ['surah kahf', { type: 'jumpChapter', chapter: 18 }],
  ['surah yaseen', { type: 'jumpChapter', chapter: 36 }],
  ['surah ya sin', { type: 'jumpChapter', chapter: 36 }],
  ['surah yasin', { type: 'jumpChapter', chapter: 36 }],
  ['surah rahman', { type: 'jumpChapter', chapter: 55 }],
  ['surah ar rahman', { type: 'jumpChapter', chapter: 55 }],
  ['surah al rahman', { type: 'jumpChapter', chapter: 55 }],
  ['surah waqiah', { type: 'jumpChapter', chapter: 56 }],
  ['surah al waqia', { type: 'jumpChapter', chapter: 56 }],
  ['surah mulk', { type: 'jumpChapter', chapter: 67 }],
  ['surah al ikhlas', { type: 'jumpChapter', chapter: 112 }],
  ['surah iklas', { type: 'jumpChapter', chapter: 112 }],
  ['surah fatiha', { type: 'jumpChapter', chapter: 1 }],
  ['surah al fatihah', { type: 'jumpChapter', chapter: 1 }],
  ['surah falaq', { type: 'jumpChapter', chapter: 113 }],
  ['surah an nas', { type: 'jumpChapter', chapter: 114 }],
  ['surah nisa', { type: 'jumpChapter', chapter: 4 }],
  ['surah al imran', { type: 'jumpChapter', chapter: 3 }],
  ['surah ali imran', { type: 'jumpChapter', chapter: 3 }],
  ['surah anam', { type: 'jumpChapter', chapter: 6 }],
  ['surah The Cow', { type: 'jumpChapter', chapter: 2 }],
  ['surah the cave', { type: 'jumpChapter', chapter: 18 }],
  ['surah the opener', { type: 'jumpChapter', chapter: 1 }],
  ['surah mankind', { type: 'jumpChapter', chapter: 114 }],
  ['chapter the cattle', { type: 'jumpChapter', chapter: 6 }],
  // surah name alone
  ['yaseen', { type: 'jumpChapter', chapter: 36 }],
  ['al kahf', { type: 'jumpChapter', chapter: 18 }],
  ['baqarah', { type: 'jumpChapter', chapter: 2 }],
  ['open al mulk', { type: 'jumpChapter', chapter: 67 }],
  // surah by number
  ['surah 2', { type: 'jumpChapter', chapter: 2 }],
  ['surah two', { type: 'jumpChapter', chapter: 2 }],
  ['surah number thirty six', { type: 'jumpChapter', chapter: 36 }],
  ['chapter 18', { type: 'jumpChapter', chapter: 18 }],
  ['surah one hundred and twelve', { type: 'jumpChapter', chapter: 112 }],
  ['surah one twelve', { type: 'jumpChapter', chapter: 112 }],
  ['surah 115', null],
  // ayah in a surah
  ['ayah 255 of surah al baqarah', { type: 'jumpAyah', chapter: 2, verse: 255 }],
  ['surah al baqarah ayah 255', { type: 'jumpAyah', chapter: 2, verse: 255 }],
  ['surah baqarah verse two fifty five', { type: 'jumpAyah', chapter: 2, verse: 255 }],
  ['surah baqarah ayah two hundred and fifty five', { type: 'jumpAyah', chapter: 2, verse: 255 }],
  ['baqarah 255', { type: 'jumpAyah', chapter: 2, verse: 255 }],
  ['baqarah ayah 255', { type: 'jumpAyah', chapter: 2, verse: 255 }],
  ['ayah 255 baqarah', { type: 'jumpAyah', chapter: 2, verse: 255 }],
  ['surah 2 ayah 255', { type: 'jumpAyah', chapter: 2, verse: 255 }],
  ['surah two verse two hundred fifty five', { type: 'jumpAyah', chapter: 2, verse: 255 }],
  ['2:255', { type: 'jumpAyah', chapter: 2, verse: 255 }],
  ['2 : 255', { type: 'jumpAyah', chapter: 2, verse: 255 }],
  ['surah kahf ayah ten', { type: 'jumpAyah', chapter: 18, verse: 10 }],
  ['surah yaseen 1', { type: 'jumpAyah', chapter: 36, verse: 1 }],
  ['the fifth ayah of surah mulk', { type: 'jumpAyah', chapter: 67, verse: 5 }],
  ['surah baqarah ayah 287', null],
  ['2:287', null],
  // ayah in the surah on screen
  ['ayah 12', { type: 'jumpAyah', chapter: 18, verse: 12 }],
  ['go to ayah twelve', { type: 'jumpAyah', chapter: 18, verse: 12 }],
  ['verse 100', { type: 'jumpAyah', chapter: 18, verse: 100 }],
  ['iya twenty', { type: 'jumpAyah', chapter: 18, verse: 20 }],
  ['ayah 111', null],
  // juz
  ['juz 30', { type: 'jumpJuz', juz: 30 }],
  ['juz thirty', { type: 'jumpJuz', juz: 30 }],
  ['go to juz amma', { type: 'jumpJuz', juz: 30 }],
  ['juice 5', { type: 'jumpJuz', juz: 5 }],
  ['jews ten', { type: 'jumpJuz', juz: 10 }],
  ['open juz 1', { type: 'jumpJuz', juz: 1 }],
  ['para 15', { type: 'jumpJuz', juz: 15 }],
  ['the 3rd juz', null],
  ['third juz', { type: 'jumpJuz', juz: 3 }],
  ['juz two', { type: 'jumpJuz', juz: 2 }],
  ['juz to', { type: 'jumpJuz', juz: 2 }],
  ['juz 31', null],
  ['juz', null],
  // page
  ['page 50', { type: 'jumpPage', page: 50 }],
  ['go to page fifty', { type: 'jumpPage', page: 50 }],
  ['page six hundred and four', { type: 'jumpPage', page: 604 }],
  ['page one', { type: 'jumpPage', page: 1 }],
  ['page 605', null],
  ['next page', null],
  // search
  ['search for mercy', { type: 'search', query: 'mercy' }],
  ['search patience', { type: 'search', query: 'patience' }],
  ['find the word light', { type: 'search', query: 'light' }],
  ['look up paradise', { type: 'search', query: 'paradise' }],
  ['can you search for Musa please', { type: 'search', query: 'musa' }],
  ['find', null],
  // nothing understood
  ['', null],
  ['   ', null],
  ['hello there', null],
  ['what time is it', null],
  ['surah unknownname', null],
  ['ayah 8 of surah xyz', null],
  ['please', null],
];

describe('parseVoiceCommand', () => {
  it.each(cases)('“%s”', (said, expected) => {
    expect(parse(said)).toEqual(expected);
  });

  it('takes "next surah" from the surah on screen, and nothing past the last surah', () => {
    expect(parseVoiceCommand('next surah', { chapters: CHAPTERS, currentChapter: 2 })).toEqual({ type: 'jumpChapter', chapter: 3 });
    expect(parseVoiceCommand('previous sura', { chapters: CHAPTERS, currentChapter: 2 })).toEqual({ type: 'jumpChapter', chapter: 1 });
    expect(parseVoiceCommand('next surah', { chapters: CHAPTERS, currentChapter: 114 })).toBeNull();
    expect(parseVoiceCommand('previous surah', { chapters: CHAPTERS, currentChapter: 1 })).toBeNull();
  });

  it('does not take a long sentence as a plain command', () => {
    expect(parse('i will stop by the shop later and then play football')).toBeNull();
  });
});

describe('parseHeard', () => {
  it('uses the first guess that is a command, and says which one it was', () => {
    expect(parseHeard(['hello there', 'surah baqarah', 'play'], ctx)).toEqual({
      command: { type: 'jumpChapter', chapter: 2 },
      heard: 'surah baqarah',
    });
  });

  it('returns null when no guess is a command', () => {
    expect(parseHeard(['hello', 'yellow'], ctx)).toBeNull();
    expect(parseHeard([], ctx)).toBeNull();
  });
});

describe('matchSurah', () => {
  it('refuses two surahs that sound alike unless the name is exact', () => {
    expect(matchSurah(['nas'], CHAPTERS)).toBe(114);
    expect(matchSurah(['nisa'], CHAPTERS)).toBe(4);
  });

  it('asks for a closer match when no "surah" was said', () => {
    expect(matchSurah(['backer'], CHAPTERS, true)).toBeNull();
  });

  it('agrees on the spellings people use', () => {
    expect(nameSound('Yaseen')).toBe(nameSound('Ya-Sin'));
    expect(nameSound('Al-Baqara')).toBe(nameSound('Baqarah'));
  });
});

describe('mayGoOn', () => {
  it('waits for the rest of a place or query, not for a plain command', () => {
    expect(mayGoOn({ type: 'jumpChapter', chapter: 2 })).toBe(true);
    expect(mayGoOn({ type: 'search', query: 'x' })).toBe(true);
    expect(mayGoOn({ type: 'play' })).toBe(false);
  });
});

describe('voiceVocabulary', () => {
  it('lists the place words and the surah names, without hyphens', () => {
    const words = voiceVocabulary(CHAPTERS);
    expect(words).toEqual(expect.arrayContaining(['ayah', 'surah', 'juz', 'Al Baqarah', 'Ya Sin']));
  });
});
