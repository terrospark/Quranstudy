import { PixelRatio, StyleSheet, Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import type { Verse } from '../../../api/types';
import { usePlayer } from '../../../audio/player';
import { measureAndReport } from '../follow';
import { wordGeometry } from '../geometry';
import { VerseTile } from '../VerseTile';

jest.mock('../follow', () => ({ ...jest.requireActual('../follow'), measureAndReport: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../api/roots', () => ({
  useAyahRoots: jest.fn(() => ({ data: [{ location: '1:1:1', lemma: 'بِسْمِ' }] })),
  useWordRoot: () => ({ data: undefined }),
}));
jest.mock('../../../audio/player', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { create } = require('zustand');
  return { usePlayer: create(() => ({ verseKey: null, word: null, cursor: null, chapter: null })) };
});

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const word = (position: number) => ({
  position,
  charType: 'word',
  textUthmani: 'بِسْمِ',
  textIndopak: 'بِسۡمِ',
  translation: { text: 'In (the) name', languageName: 'english' },
  transliteration: { text: 'bismi', languageName: 'english' },
  audioUrl: null,
  location: `1:1:${position}`,
});
const verse = { verseKey: '1:1', verseNumber: 1, words: [word(1)], translations: [] } as unknown as Verse;
const noop = () => undefined;

describe('word cell geometry (the iPhone overlap fix)', () => {
  it('puts every word in its own outlined box, with a green outline on known words', async () => {
    await render(
      <VerseTile verse={{ ...verse, words: [word(1), { ...word(2), textUthmani: 'ٱللَّهِ', location: '1:1:2' }] } as unknown as Verse} fontScale={1} showTranslation={false} dailyPortion="none" fadeMs={0} onMarkDone={noop} knownLemmas={new Set(['بِسْمِ'])} />,
    );
    const known = StyleSheet.flatten(screen.getByTestId('word-1:1:1').props.style);
    const plain = StyleSheet.flatten(screen.getByTestId('word-1:1:2').props.style);
    expect(plain.borderWidth).toBeGreaterThan(0);
    expect(plain.borderColor).toBeTruthy();
    expect(known.borderWidth).toBeGreaterThan(0);
    expect(known.borderColor).toBe('rgba(16, 163, 107, 0.32)');
  });

  it('marks known words accessibly without changing word-cell geometry', async () => {
    await render(
      <VerseTile
        verse={verse}
        fontScale={1}
        showTranslation={false}
        dailyPortion="none"
        fadeMs={0}
        onMarkDone={noop}
        knownLemmas={new Set(['بِسْمِ'])}
      />,
    );
    const arabic = screen.getByText('بِسْمِ');
    expect(screen.getByLabelText('bismi: In (the) name, Known word')).toBeTruthy();
    expect(StyleSheet.flatten(screen.getByTestId('word-1:1:1').props.style).height).toBeCloseTo(
      wordGeometry(1, PixelRatio.getFontScale()).cellHeight,
    );
  });

  it('a larger system text size enlarges the cell by the same explicit numbers', async () => {
    const spy = jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(1.3);
    try {
      await render(<VerseTile verse={verse} fontScale={1} showTranslation={false} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
      expect(screen.getByText('بِسْمِ').props.accessibilityLanguage).toBe('ar');
      const g = wordGeometry(1, 1.3);
      expect(StyleSheet.flatten(screen.getByTestId('word-1:1:1').props.style).height).toBeCloseTo(g.cellHeight);
      expect(StyleSheet.flatten(screen.getByText('In (the) name').props.style).fontSize).toBeCloseTo(14 * 1.3);
    } finally {
      spy.mockRestore();
    }
  });

  it.each([0.85, 1, 1.6])('has an explicit height at text size %s', async (scale) => {
    await render(<VerseTile verse={verse} fontScale={scale} showTranslation={false} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    const g = wordGeometry(scale, PixelRatio.getFontScale());
    expect(StyleSheet.flatten(screen.getByTestId('word-1:1:1').props.style).height).toBeCloseTo(g.cellHeight);
    const arabic = StyleSheet.flatten(screen.getByText('بِسْمِ').props.style);
    expect(arabic.height).toBeCloseTo(g.arabicLine);
    expect(screen.getByText('بِسْمِ').props.allowFontScaling).toBe(false);
    expect(screen.getByText('بِسْمِ').props.numberOfLines).toBe(1);
  });

  it('the gloss holds three lines and does not follow Dynamic Type', async () => {
    await render(<VerseTile verse={verse} fontScale={1} showTranslation={false} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    const gloss = screen.getByText('In (the) name');
    expect(gloss.props.numberOfLines).toBe(3);
    expect(gloss.props.maxFontSizeMultiplier).toBe(1);
    const g = wordGeometry(1, PixelRatio.getFontScale());
    expect(StyleSheet.flatten(gloss.props.style).height).toBeCloseTo(g.glossLine * 3);
  });

  it('hides the gloss and removes its reserved height when word meanings are off', async () => {
    await render(<VerseTile verse={verse} fontScale={1} showTranslation={false} showWordMeanings={false} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    expect(screen.queryByText('In (the) name')).toBeNull();
    const cell = StyleSheet.flatten(screen.getByTestId('word-1:1:1').props.style);
    expect(cell.height).toBeCloseTo(wordGeometry(1, PixelRatio.getFontScale(), 'uthmani', false).cellHeight);
  });
});

describe('the recited word reports where it is', () => {
  const two = { ...verse, words: [word(1), { ...word(2), textUthmani: 'ٱللَّهِ', translation: { text: '(of) Allah', languageName: 'english' } }] } as unknown as Verse;
  const setPlayer = (state: object) => act(async () => (usePlayer as unknown as { setState: (s: object) => void }).setState(state));

  beforeEach(() => jest.mocked(measureAndReport).mockClear());
  afterEach(() => setPlayer({ verseKey: null, word: null }));

  it('each time the recitation reaches a word, that word is measured once', async () => {
    await render(<VerseTile verse={two} fontScale={1} showTranslation={false} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    expect(measureAndReport).not.toHaveBeenCalled();
    await setPlayer({ verseKey: '1:1', word: 1 });
    expect(measureAndReport).toHaveBeenCalledTimes(1);
    await setPlayer({ verseKey: '1:1', word: 2 });
    expect(measureAndReport).toHaveBeenCalledTimes(2);
  });

  it('words of an ayah that is not playing are never measured', async () => {
    await render(<VerseTile verse={two} fontScale={1} showTranslation={false} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    await setPlayer({ verseKey: '1:2', word: 1 });
    expect(measureAndReport).not.toHaveBeenCalled();
  });
});

describe('the Arabic script a word cell draws', () => {
  it('Uthmani by default, in Amiri Quran', async () => {
    await render(<VerseTile verse={verse} fontScale={1} showTranslation={false} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    const style = StyleSheet.flatten(screen.getByText('بِسْمِ').props.style);
    expect(style.fontFamily).toBe('AmiriQuran');
  });

  it('IndoPak shows the IndoPak spelling in the Nastaliq face, with its own cell height', async () => {
    await render(<VerseTile verse={verse} fontScale={1} script="indopak" showTranslation={false} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    expect(screen.queryByText('بِسْمِ')).toBeNull();
    const style = StyleSheet.flatten(screen.getByText('بِسۡمِ').props.style);
    expect(style.fontFamily).toBe('NotoNastaliqUrdu');
    const g = wordGeometry(1, PixelRatio.getFontScale(), 'indopak');
    expect(style.height).toBeCloseTo(g.arabicLine);
    expect(StyleSheet.flatten(screen.getByTestId('word-1:1:1').props.style).height).toBeCloseTo(g.cellHeight);
  });

  it('renders Tajweed runs as coloured nested Text only when enabled', async () => {
    const tajweedVerse = {
      ...verse,
      words: [{ ...word(1), textTajweed: '<rule class=ham_wasl>ٱ</rule>للَّهِ' }],
    } as unknown as Verse;
    await render(<VerseTile verse={tajweedVerse} fontScale={1} tajweed showTranslation={false} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    const marked = screen.getByText('ٱ');
    expect(marked.parent?.type).toBe('Text');
    expect(StyleSheet.flatten(marked.props.style).color).toBeTruthy();
    expect(screen.getByText('للَّهِ')).toBeTruthy();
  });

  it.each([
    { tajweed: false, script: 'uthmani' as const },
    { tajweed: true, script: 'indopak' as const },
  ])('keeps plain script text when Tajweed is off or script is unsupported', async ({ tajweed, script }) => {
    const tajweedVerse = {
      ...verse,
      words: [{ ...word(1), textIndopak: 'بِسۡمِ', textTajweed: '<rule class=ham_wasl>ٱ</rule>للَّهِ' }],
    } as unknown as Verse;
    await render(<VerseTile verse={tajweedVerse} fontScale={1} tajweed={tajweed} script={script} showTranslation={false} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    expect(screen.getByText(script === 'indopak' ? 'بِسۡمِ' : 'بِسْمِ')).toBeTruthy();
    expect(screen.queryByText('ٱ')).toBeNull();
  });
});
