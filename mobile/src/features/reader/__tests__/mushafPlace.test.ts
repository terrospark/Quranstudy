/** Where the lines stand on a sideways page, over every page of the Madani print. */
import qcfWidths from './fixtures/qcf-line-widths.json';
import type { MushafLineItem } from '../MushafLines';
import { SIDEWAYS_FIRST_LINE, lineOfAyah, lineSpans, openingLine, recitedLine } from '../mushafPlace';
import type { RecitationState } from '../recitation';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const token = (verseKey: string, position: number) => ({
  key: `${verseKey}:${position}`, verseKey, verseNumber: Number(verseKey.split(':')[1]), marker: false, text: '', sequence: 0, word: { position },
});
const line = (n: number, tokens: ReturnType<typeof token>[]) => ({
  type: 'line', key: `line-1:${n}`, pageNumber: 1, lineNumber: n, tokens,
  verseKeys: [...new Set(tokens.map((t) => t.verseKey))], firstVerseNumber: tokens[0]!.verseNumber,
}) as unknown as MushafLineItem;
const fit = { lineBox: 60, headerBox: 160, leading: 2 };

it('lines follow one another, and the first line stands under the page head', () => {
  for (const rows of Object.values(qcfWidths as unknown as Record<string, unknown[]>)) {
    const spans = lineSpans(rows.map((_, i) => line(i + 1, [token('2:5', i + 1)])), fit);
    expect(spans[0]).toEqual({ top: SIDEWAYS_FIRST_LINE, text: SIDEWAYS_FIRST_LINE, bottom: SIDEWAYS_FIRST_LINE + 60 });
    expect(spans.at(-1)!.bottom).toBe(SIDEWAYS_FIRST_LINE + rows.length * 62 - 2);
  }
});

it('a line that opens a surah starts at the surah panel', () => {
  const spans = lineSpans([line(1, [token('2:286', 3)]), line(2, [token('3:1', 1)]), line(3, [token('3:2', 1)])], fit);
  expect(spans[1]).toEqual({ top: SIDEWAYS_FIRST_LINE + 62, text: SIDEWAYS_FIRST_LINE + 62 + 162, bottom: SIDEWAYS_FIRST_LINE + 62 + 162 + 60 });
  expect(spans[2]!.top).toBe(spans[1]!.bottom + 2);
});

describe('which line', () => {
  const lines = [line(1, [token('2:5', 1), token('2:5', 2)]), line(2, [token('2:5', 3), token('2:6', 1)]), line(3, [token('2:6', 2)])];
  const at = (over: Partial<RecitationState>): RecitationState => ({ verseKey: '2:5', word: null, phase: 'recitation', playing: true, cursor: null, ...over });

  it('the word said decides on a long ayah; without word timing, its first line', () => {
    expect(recitedLine(lines, at({ word: 3 }), true)).toBe(1);
    expect(recitedLine(lines, at({}), true)).toBe(0);
    expect(recitedLine(lines, at({ word: 9 }), true)).toBe(-1);
  });
  it('the basmala leads to the ayah after it; paused or not following, there is none', () => {
    expect(recitedLine(lines, at({ verseKey: '2:6', phase: 'bismillah', word: 1 }), true)).toBe(1);
    expect(recitedLine(lines, at({ playing: false }), true)).toBe(-1);
    expect(recitedLine(lines, at({}), false)).toBe(-1);
  });
  it('selected, then recited, then opening, then the top', () => {
    const place = { selected: '2:6', recitation: at({}), follows: true, opening: '2:6' };
    expect(openingLine(lines, place)).toBe(1);
    expect(openingLine(lines, { ...place, selected: '9:9' })).toBe(0);
    expect(openingLine(lines, { ...place, selected: null, follows: false })).toBe(1);
    expect(openingLine(lines, { ...place, selected: null, follows: false, opening: null })).toBe(-1);
    expect(lineOfAyah(lines, null)).toBe(-1);
  });
});
