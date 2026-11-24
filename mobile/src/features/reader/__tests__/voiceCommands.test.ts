import type { Chapter } from '../../../api/types';
import { parseVoiceCommand } from '../voiceCommands';

const chapters = [
  { id: 1, nameSimple: 'Al-Faatiha', translatedName: 'The Opening', versesCount: 7 },
  { id: 2, nameSimple: 'Al-Baqarah', translatedName: 'The Cow', versesCount: 286 },
  { id: 6, nameSimple: "Al-An'am", translatedName: 'The Cattle', versesCount: 165 },
] as Chapter[];

describe('parseVoiceCommand', () => {
  it.each([
    ['next ayah', { type: 'nextAyah' }],
    ['go to previous verse', { type: 'previousAyah' }],
    ['next word', { type: 'nextWord' }],
    ['previous word', { type: 'previousWord' }],
    ['pause playback', { type: 'pause' }],
    ['stop', { type: 'stop' }],
    ['resume', { type: 'play' }],
    ['go to juz 30', { type: 'jumpJuz', juz: 30 }],
    ['page 604', { type: 'jumpPage', page: 604 }],
    ['go to 2:255', { type: 'jumpAyah', chapter: 2, verse: 255 }],
    ['ayah 255 of surah Al-Baqarah', { type: 'jumpAyah', chapter: 2, verse: 255 }],
    ['go to surah The Opening', { type: 'jumpChapter', chapter: 1 }],
    ['find mercy and compassion', { type: 'search', query: 'mercy and compassion' }],
  ] as const)('parses "%s"', (input, expected) => {
    expect(parseVoiceCommand(input, chapters, 1)).toEqual(expected);
  });

  it.each([
    'gibberish',
    'juz 31',
    'page 605',
    '2:287',
    'ayah 8',
    'go to surah unknown',
    'find',
  ])('rejects unsupported or invalid command "%s"', (input) => {
    expect(parseVoiceCommand(input, chapters, 1)).toBeNull();
  });

  it('uses the current chapter for an unqualified ayah jump', () => {
    expect(parseVoiceCommand('go to verse 12', chapters, 2)).toEqual({
      type: 'jumpAyah',
      chapter: 2,
      verse: 12,
    });
  });

  it('matches spoken surah names despite common transliteration differences', () => {
    expect(parseVoiceCommand('go to surah Al-Fatiha', chapters, 2)).toEqual({
      type: 'jumpChapter',
      chapter: 1,
    });
    expect(parseVoiceCommand('go to surah Baqarah', chapters, 1)).toEqual({
      type: 'jumpChapter',
      chapter: 2,
    });
    expect(parseVoiceCommand('go to surah Anam', chapters, 1)).toEqual({
      type: 'jumpChapter',
      chapter: 6,
    });
  });
});
