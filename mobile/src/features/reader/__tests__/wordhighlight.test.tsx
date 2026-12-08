import { StyleSheet } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import type { Verse } from '../../../api/types';
import { usePlayer } from '../../../audio/player';
import { wordAt } from '../../../audio/wordTiming';
import { HIGHLIGHT_MS } from '../../../theme/motion';
import { wordText } from '../script';
import { wordFadeMs } from '../highlight';
import { VerseTile } from '../VerseTile';
import { READER_VISUAL_DEFAULTS, useReaderSettings } from '../readerSettings';

jest.mock('../follow', () => ({ ...jest.requireActual('../follow'), measureAndReport: jest.fn() }));
// Each word cell draws its Arabic through `wordText` once per render, so its calls count cell renders.
jest.mock('../script', () => {
  const actual = jest.requireActual('../script');
  return { ...actual, wordText: jest.fn(actual.wordText) };
});
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../api/roots', () => ({ useAyahRoots: () => ({ data: [] }), useWordRoot: () => ({ data: undefined }) }));
jest.mock('../../../audio/player', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { create } = require('zustand');
  return { usePlayer: create(() => ({ verseKey: null, word: null, cursor: null, chapter: null })) };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

/**
 * Real data from the QF Content API (via /v1/content), fetched 2026-11-15.
 * Words of 2:2: positions 1-7, with the waqf sign ۛ attached to words 4 (رَيْبَ ۛ) and 5 (فِيهِ ۛ).
 * Mishari Alafasy (recitation 7) timings for 2:2: [position, startMs, endMs].
 */
const ALAFASY_2_2: [number, number, number][] = [
  [1, 150, 860],
  [2, 870, 1820],
  [3, 1830, 2130],
  [4, 2140, 2680],
  [5, 2690, 4980],
  [6, 4990, 5180],
  [7, 5190, 8610],
];
/** 2:5, waqf ۖ on word 5 (رَّبِّهِمْ ۖ), 8 words. */
const ALAFASY_2_5: [number, number, number][] = [
  [1, 70, 2490],
  [2, 2500, 3030],
  [3, 3040, 3480],
  [4, 3490, 4240],
  [5, 4250, 5490],
  [6, 5500, 7970],
  [7, 7980, 8380],
  [8, 8390, 10970],
];
const TEXT_2_2 = ['ذَٰلِكَ', 'ٱلْكِتَـٰبُ', 'لَا', 'رَيْبَ ۛ', 'فِيهِ ۛ', 'هُدًۭى', 'لِّلْمُتَّقِينَ'];

const segs = (raw: [number, number, number][]) => raw.map(([position, startMs, endMs]) => ({ position, startMs, endMs }));

const word = (verseKey: string, position: number, text: string) => ({
  position,
  charType: 'word',
  textUthmani: text,
  textIndopak: text,
  translation: { text: `gloss ${position}`, languageName: 'english' },
  transliteration: { text: `t${position}`, languageName: 'english' },
  audioUrl: null,
  location: `${verseKey}:${position}`,
});
const verse2_2 = {
  verseKey: '2:2',
  verseNumber: 2,
  words: [...TEXT_2_2.map((t, i) => word('2:2', i + 1, t)), { ...word('2:2', 8, '٢'), charType: 'end' }],
  translations: [],
} as unknown as Verse;
const noop = () => undefined;
const setPlayer = (state: object) => act(async () => (usePlayer as unknown as { setState: (s: object) => void }).setState(state));
const bg = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

afterEach(() => setPlayer({ verseKey: null, word: null }));

beforeEach(() => useReaderSettings.setState({ ...READER_VISUAL_DEFAULTS, showTranslation: false, highlightStyle: 'box' }));

describe('recitation timings line up with word positions across waqf signs (real data)', () => {
  it.each([
    ['2:2', ALAFASY_2_2, 7],
    ['2:5', ALAFASY_2_5, 8],
  ])('%s: the middle of every segment highlights the word at that position', (_k, raw, words) => {
    // Unlike the word audio_url file numbering, timing positions are word positions: no skip after a waqf.
    expect(raw.map(([p]) => p)).toEqual(Array.from({ length: words }, (_, i) => i + 1));
    for (const [p, start, end] of raw) expect(wordAt(segs(raw), Math.floor((start + end) / 2))).toBe(p);
  });

  it('2:2: after the waqf on رَيْبَ, the tile highlights فِيهِ then هُدًۭى, never a neighbour', async () => {
    await render(<VerseTile verse={verse2_2} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    const s = segs(ALAFASY_2_2);
    const hl = bg('word-2:2:1').backgroundColor; // resting colour
    await setPlayer({ verseKey: '2:2', word: wordAt(s, 3000) });
    expect(bg('word-2:2:5').backgroundColor).not.toBe(hl);
    expect(bg('word-2:2:4').backgroundColor).toBe(hl);
    expect(bg('word-2:2:6').backgroundColor).toBe(hl);
    await setPlayer({ verseKey: '2:2', word: wordAt(s, 5050) });
    expect(bg('word-2:2:6').backgroundColor).not.toBe(hl);
    expect(bg('word-2:2:5').backgroundColor).toBe(hl);
  });
});

describe('the word pill keeps up with the recitation', () => {
  it('fades in well within the shortest real words (2:2 word 6 lasts 190 ms)', () => {
    const shortest = Math.min(...ALAFASY_2_2.map(([, a, b]) => b - a));
    expect(wordFadeMs(HIGHLIGHT_MS)).toBeGreaterThan(0);
    expect(wordFadeMs(HIGHLIGHT_MS)).toBeLessThanOrEqual(shortest / 1.5);
  });

  it('under Reduce Motion the pill does not fade at all', () => {
    expect(wordFadeMs(0)).toBe(0);
  });
});

describe('re-render cost of a word change', () => {
  it('moving from one word to the next re-renders those two word cells only', async () => {
    await render(<VerseTile verse={verse2_2} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    await setPlayer({ verseKey: '2:2', word: 1 });
    jest.mocked(wordText).mockClear();
    await setPlayer({ verseKey: '2:2', word: 2 });
    expect(wordText).toHaveBeenCalledTimes(2);
  });
});
