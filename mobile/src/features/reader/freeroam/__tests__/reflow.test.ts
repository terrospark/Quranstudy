import type { MushafToken } from '../../MushafLines';
import { MUSHAF_MEASURE_SIZE, MUSHAF_WORD_GAP_RATIO } from '../../mushafLayout';
import { reflowTokens } from '../reflow';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

function token(n: number, marker = false): MushafToken {
  return {
    key: `1:1:${n}`,
    word: { id: n } as unknown as MushafToken['word'],
    verseKey: '1:1',
    verseNumber: 1,
    marker,
    text: `w${n}`,
    sequence: n,
  };
}

const tokens = Array.from({ length: 10 }, (_, i) => token(i + 1));
/** Every token is MUSHAF_MEASURE_SIZE wide, so at fontSize F a word is F wide. */
const widthOf = () => MUSHAF_MEASURE_SIZE;
const FONT = 20;
const gap = FONT * MUSHAF_WORD_GAP_RATIO;
const lineWidth = (n: number) => n * FONT + (n - 1) * gap;

describe('reflowTokens', () => {
  it('returns the same token objects in the same order', () => {
    const lines = reflowTokens(tokens, { family: 'f', fontSize: FONT, columnWidth: lineWidth(3), widthOf });
    expect(lines.flat()).toEqual(tokens);
    lines.flat().forEach((t, i) => expect(t).toBe(tokens[i]));
  });

  it('never makes a line wider than the column', () => {
    const column = lineWidth(3) + 1;
    const lines = reflowTokens(tokens, { family: 'f', fontSize: FONT, columnWidth: column, widthOf });
    expect(lines.map((l) => l.length)).toEqual([3, 3, 3, 1]);
  });

  it('makes more lines in a narrower column', () => {
    const wide = reflowTokens(tokens, { family: 'f', fontSize: FONT, columnWidth: lineWidth(5), widthOf });
    const narrow = reflowTokens(tokens, { family: 'f', fontSize: FONT, columnWidth: lineWidth(2), widthOf });
    expect(narrow.length).toBeGreaterThan(wide.length);
  });

  it('lets an ayah-end marker start a line', () => {
    const withMarker = [...tokens.slice(0, 3), token(4, true), token(5)];
    const lines = reflowTokens(withMarker, { family: 'f', fontSize: FONT, columnWidth: lineWidth(3), widthOf });
    expect(lines[1][0].marker).toBe(true);
  });

  it('keeps a word wider than the column on a line of its own', () => {
    const lines = reflowTokens(tokens.slice(0, 2), { family: 'f', fontSize: FONT, columnWidth: 5, widthOf });
    expect(lines.map((l) => l.length)).toEqual([1, 1]);
  });

  it('returns no lines for no tokens', () => {
    expect(reflowTokens([], { family: 'f', fontSize: FONT, columnWidth: 100, widthOf })).toEqual([]);
  });
});
