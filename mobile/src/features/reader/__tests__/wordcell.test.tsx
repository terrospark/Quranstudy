import { PixelRatio, StyleSheet, Text } from 'react-native';
import { act, render, renderHook, screen, within } from '@testing-library/react-native';
import { copy } from '../../../copy';
import type { Verse } from '../../../api/types';
import { usePlayer } from '../../../audio/player';
import { measureAndReport } from '../follow';
import { wordGeometry } from '../geometry';
import { VerseTile } from '../VerseTile';
import { READER_VISUAL_DEFAULTS, useReaderSettings } from '../readerSettings';
import { blend, contrast, withAlpha } from '../../../theme/contrast';
import { statusInk } from '../../../theme/status';
import { useJariya } from '../../../theme/theme';
import { useBookmarks } from '../../../state/bookmarks';
import { TAFSIR_READING_STYLES, readingStyleColors } from '../../../theme/readingStyles';
import { palette } from '../../../theme/palettes';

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

// The fill wordPaint.ts gives a known word's cell.
const KNOWN_TINT = 'rgba(16, 163, 107, 0.08)';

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

beforeEach(() => useReaderSettings.setState({ ...READER_VISUAL_DEFAULTS, showTranslation: false }));

describe('word cell geometry (the iPhone overlap fix)', () => {
  it('puts every word in its own outlined box, with a green outline on known words', async () => {
    await render(
      <VerseTile verse={{ ...verse, words: [word(1), { ...word(2), textUthmani: 'ٱللَّهِ', location: '1:1:2' }] } as unknown as Verse} dailyPortion="none" fadeMs={0} onMarkDone={noop} knownLemmas={new Set(['بِسْمِ'])} />,
    );
    const known = StyleSheet.flatten(screen.getByTestId('word-1:1:1').props.style);
    const plain = StyleSheet.flatten(screen.getByTestId('word-1:1:2').props.style);
    expect(plain.borderWidth).toBeGreaterThan(0);
    expect(plain.borderColor).toBeTruthy();
    expect(known.borderWidth).toBeGreaterThan(0);
    expect(known.borderColor).toMatch(/^rgba\(\d+,\d+,\d+,0\.32\)$/);
    expect(known.borderColor).not.toBe(plain.borderColor);
  });

  it.each(TAFSIR_READING_STYLES)('the known-word count reads on the %s page', async (readerStyle) => {
    useReaderSettings.setState({ readerStyle });
    await render(<VerseTile verse={verse} dailyPortion="none" fadeMs={0} onMarkDone={noop} knownLemmas={new Set(['بِسْمِ'])} />);
    const page = readingStyleColors(readerStyle, palette('paper' as never, false)).background;
    const count = screen.getByText(/known/i);
    expect(contrast(StyleSheet.flatten(count.props.style).color as string, page)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the words right to left whatever the interface direction', async () => {
    await render(<VerseTile verse={verse} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    let row = screen.getByTestId('word-1:1:1').parent;
    while (row && StyleSheet.flatten(row.props.style)?.flexDirection !== 'row-reverse') row = row.parent;
    expect(StyleSheet.flatten(row?.props.style)).toMatchObject({ direction: 'ltr', flexDirection: 'row-reverse' });
  });

  it('marks known words accessibly without changing word-cell geometry', async () => {
    await render(
      <VerseTile
        verse={verse}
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
      await render(<VerseTile verse={verse} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
      expect(screen.getByText('بِسْمِ').props.accessibilityLanguage).toBe('ar');
      const g = wordGeometry(1, 1.3);
      expect(StyleSheet.flatten(screen.getByTestId('word-1:1:1').props.style).height).toBeCloseTo(g.cellHeight);
      expect(StyleSheet.flatten(screen.getByText('In (the) name').props.style).fontSize).toBeCloseTo(14 * 1.3);
    } finally {
      spy.mockRestore();
    }
  });

  it.each([0.85, 1, 1.6])('has an explicit height at text size %s', async (scale) => {
    useReaderSettings.setState({ fontScale: scale });
    await render(<VerseTile verse={verse} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    const g = wordGeometry(scale, PixelRatio.getFontScale());
    expect(StyleSheet.flatten(screen.getByTestId('word-1:1:1').props.style).height).toBeCloseTo(g.cellHeight);
    const arabic = StyleSheet.flatten(screen.getByText('بِسْمِ').props.style);
    expect(arabic.height).toBeCloseTo(g.arabicLine);
    expect(screen.getByText('بِسْمِ').props.allowFontScaling).toBe(false);
    expect(screen.getByText('بِسْمِ').props.numberOfLines).toBe(1);
  });

  it('the gloss holds three lines and does not follow Dynamic Type', async () => {
    await render(<VerseTile verse={verse} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    const gloss = screen.getByText('In (the) name');
    expect(gloss.props.numberOfLines).toBe(3);
    expect(gloss.props.maxFontSizeMultiplier).toBe(1);
    const g = wordGeometry(1, PixelRatio.getFontScale());
    expect(StyleSheet.flatten(gloss.props.style).height).toBeCloseTo(g.glossLine * 3);
  });

  it('hides the gloss and removes its reserved height when word meanings are off', async () => {
    useReaderSettings.setState({ showWordMeanings: false });
    await render(<VerseTile verse={verse} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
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
    await render(<VerseTile verse={two} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    expect(measureAndReport).not.toHaveBeenCalled();
    await setPlayer({ verseKey: '1:1', word: 1 });
    expect(measureAndReport).toHaveBeenCalledTimes(1);
    await setPlayer({ verseKey: '1:1', word: 2 });
    expect(measureAndReport).toHaveBeenCalledTimes(2);
  });

  it('words of an ayah that is not playing are never measured', async () => {
    await render(<VerseTile verse={two} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    await setPlayer({ verseKey: '1:2', word: 1 });
    expect(measureAndReport).not.toHaveBeenCalled();
  });
});

describe('the Arabic script a word cell draws', () => {
  it('Uthmani by default, in Amiri Quran', async () => {
    await render(<VerseTile verse={verse} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    const style = StyleSheet.flatten(screen.getByText('بِسْمِ').props.style);
    expect(style.fontFamily).toBe('AmiriQuran');
  });

  it('IndoPak shows the IndoPak spelling in the Nastaliq face, with its own cell height', async () => {
    useReaderSettings.setState({ script: 'indopak' });
    await render(<VerseTile verse={verse} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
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
    useReaderSettings.setState({ tajweed: true });
    await render(<VerseTile verse={tajweedVerse} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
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
    useReaderSettings.setState({ tajweed, script });
    await render(<VerseTile verse={tajweedVerse} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
    expect(screen.getByText(script === 'indopak' ? 'بِسۡمِ' : 'بِسْمِ')).toBeTruthy();
    expect(screen.queryByText('ٱ')).toBeNull();
  });
});

describe('status colours as drawn', () => {
  afterEach(() => useBookmarks.getState().clear());

  it.each(TAFSIR_READING_STYLES.flatMap((s) => [[s, 'memorized'] as const, [s, 'learning'] as const]))(
    'on the %s page the %s badge is the fixed status ink, not a theme ink',
    async (readerStyle, status) => {
      useReaderSettings.setState({ readerStyle });
      useBookmarks.getState().setMemoStatus('1:1', status);
      const j = (await renderHook(() => useJariya())).result.current;
      const page = blend(readingStyleColors(readerStyle, j).background, j.bg);
      const want = statusInk(status, page, 4.5, 0.14);
      await render(<VerseTile verse={verse} dailyPortion="none" fadeMs={0} onMarkDone={noop} />);
      const badge = screen.getByTestId('hifz-badge-1:1');
      const drawn = StyleSheet.flatten(within(badge).getByText(copy.hifzStageChip(status)).props.style).color as string;
      expect(drawn).toBe(want);
      expect(StyleSheet.flatten(badge.props.style).backgroundColor).toBe(withAlpha(want, 0.14));
      // goldText is left out: on the default theme it is the same amber as the ladder step, which is not a collapse.
      expect([j.tealInk, j.accent, j.ink, j.muted]).not.toContain(drawn);
      expect(drawn).not.toBe(statusInk(status === 'memorized' ? 'learning' : 'memorized', page, 4.5, 0.14));
      expect(contrast(drawn, blend(withAlpha(drawn, 0.14), page))).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(TAFSIR_READING_STYLES)('on the %s page the known-word dot reads at 3:1 on its tinted cell', async (readerStyle) => {
    useReaderSettings.setState({ readerStyle });
    const j = (await renderHook(() => useJariya())).result.current;
    const cell = blend(KNOWN_TINT, blend(readingStyleColors(readerStyle, j).background, j.bg));
    await render(<VerseTile verse={verse} dailyPortion="none" fadeMs={0} onMarkDone={noop} knownLemmas={new Set(['بِسْمِ'])} />);
    const dot = StyleSheet.flatten(screen.getByTestId('known-dot-1:1:1').props.style).backgroundColor as string;
    expect(dot).toBe(statusInk('memorized', cell, 3));
    expect([j.tealInk, j.tealGraphic, j.accent]).not.toContain(dot);
    expect(contrast(dot, cell)).toBeGreaterThanOrEqual(3);
  });
});
