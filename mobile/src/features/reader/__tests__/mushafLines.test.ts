import type { Verse, Word } from '../../../api/types';
import type { Jariya } from '../../../theme/palettes';
import { markStyle } from '../highlight';
import { MUSHAF_HIGHLIGHT_COLOURS } from '../mushafHighlights';
import { groupMushafLines, isMushafLineCentered, uthmanicHafsText } from '../MushafLines';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const word = (verseKey: string, position: number, text: string, pageNumber: number, lineNumber: number, charType = 'word'): Word => ({
  position,
  charType,
  textUthmani: text,
  textImlaei: text,
  textIndopak: text,
  translation: { text: `gloss-${position}`, languageName: 'english' },
  transliteration: { text: `tr-${position}`, languageName: 'english' },
  audioUrl: null,
  pageNumber,
  lineNumber,
  location: `${verseKey}:${position}`,
});

const verse = (verseNumber: number, words: Word[], pageNumber = 1): Verse => ({
  id: verseNumber,
  verseKey: `2:${verseNumber}`,
  verseNumber,
  textUthmani: '',
  pageNumber,
  juzNumber: 1,
  words,
  translations: [],
});

describe('Mushaf line grouping', () => {
  it('groups words by page and line and keeps supplied ayah-end glyphs at the end', () => {
    const items = groupMushafLines([
      verse(1, [
        word('2:1', 1, 'الٓمّٓ', 1, 1),
        word('2:1', 2, '۝١', 1, 1, 'end'),
      ]),
      verse(2, [
        word('2:2', 1, 'ذَٰلِكَ', 1, 2),
        word('2:2', 2, 'ٱلْكِتَٰبُ', 1, 2),
      ]),
      verse(3, [
        word('2:3', 1, 'هُدًى', 2, 1),
        word('2:3', 2, 'لِّلْمُتَّقِينَ', 2, 1),
      ], 2),
    ]);

    expect(items.map((item) => item.type === 'line' ? item.key : item.key)).toEqual([
      'line-1:1',
      'line-1:2',
      'footer-1',
      'line-2:1',
      'footer-2',
    ]);
    const firstLine = items[0];
    expect(firstLine?.type).toBe('line');
    if (firstLine?.type === 'line') {
      expect(firstLine.tokens.map((token) => token.text)).toEqual(['الٓمّٓ', '۝١']);
      expect(firstLine.tokens[1]?.marker).toBe(true);
    }
  });

  it('synthesizes an ornamental Arabic-Indic ayah marker when the source omits it', () => {
    const items = groupMushafLines([
      verse(12, [word('2:12', 1, 'صَٰبِرِينَ', 3, 4)], 3),
    ]);
    const line = items[0];
    expect(line?.type).toBe('line');
    if (line?.type === 'line') {
      expect(line.tokens.map((token) => token.text)).toEqual(['صَٰبِرِينَ', '۝١٢']);
      expect(line.tokens[1]?.marker).toBe(true);
      expect(isMushafLineCentered(line.pageNumber, line.lineNumber)).toBe(false);
    }
  });
});

describe('Mushaf page layout', () => {
  it('gives each selectable marker colour a distinct tint', () => {
    // A hand mark must show the colour chosen in the Mushaf toolbar. If the style ever collapses
    // back to the follow-along accent, every colour would share one tint — this guards against it.
    const theme = { highContrast: false } as Jariya;
    const tints = MUSHAF_HIGHLIGHT_COLOURS.map((colour) => markStyle(theme, 'paper', colour).word.backgroundColor);
    expect(new Set(tints).size).toBe(MUSHAF_HIGHLIGHT_COLOURS.length);
  });

  it('normalizes Tanzil Uthmani text and ayah markers for UthmanicHafs font', () => {
    // Strips U+06DD from ayah markers so UthmanicHafs does not draw two medallions.
    expect(uthmanicHafsText('۝١', true)).toBe('١');
    expect(uthmanicHafsText('۝١٢', true)).toBe('١٢');
    // Maps Tanzil U+0652 sukun to U+06E1 and Tanzil U+06DF silent zero to U+0652.
    expect(uthmanicHafsText('كَفَرُوا۟')).toBe('كَفَرُواْ');
    expect(uthmanicHafsText('عَلَيْهِمْ')).toBe('عَلَيۡهِمۡ');
    expect(uthmanicHafsText('ٱلْـَٔاخِرِ')).toBe('ٱلۡأٓخِرِ');
  });
});
