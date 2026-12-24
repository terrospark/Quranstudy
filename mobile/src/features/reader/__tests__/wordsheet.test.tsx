import type { ReactElement } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useLemma, useRoot, useWordGrammar, useWordRoot } from '../../../api/roots';
import { useRootThread } from '../rootThread';
import { useKnownWords, useStartWord, useVocabWord } from '../../../api/vocab';
import { copy } from '../../../copy';
import { WordSheet } from '../WordSheet';
import { useReaderSettings } from '../readerSettings';

// What Quran Foundation sends for the printed page: a private glyph code and its page number.
let mockGlyph: { codeV2?: string; v2Page?: number } = {};
let mockFontLoaded = true;
jest.mock('../qcfFont', () => ({
  ...jest.requireActual('../qcfFont'),
  getQcfFontStatus: () => (mockFontLoaded ? 'loaded' : 'loading'),
  ensureQcfFont: async () => undefined,
}));

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../audio/player', () => ({
  usePlayer: { getState: () => ({ playWord: jest.fn() }) },
}));
jest.mock('../useVerse', () => {
  const lookup = () => ({
    verse: {
      words: [
        {
          location: '1:2:1',
          position: 1,
          textUthmani: 'ٱلْحَمْدُ',
          textTajweed: '<rule class=ham_wasl>ٱ</rule>لْحَمْ<rule class=qalaqah>دُ</rule>',
          audioUrl: null,
          transliteration: { text: 'al-ḥamdu' },
          translation: { text: 'All praises' },
          ...mockGlyph,
        },
      ],
    },
    settled: true,
    error: null,
    refetch: jest.fn(),
  });
  return { useVerse: lookup, useVerseAlone: lookup };
});
jest.mock('../../../api/roots', () => ({
  useRoot: jest.fn(() => ({ data: undefined })),
  useWordRoot: jest.fn(),
  useWordGrammar: jest.fn(),
  useLemma: jest.fn(),
  isRootsUnavailable: (e: { code?: string } | null) => e?.code === 'roots_unavailable',
}));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: () => 'L1' }));
jest.mock('../../../api/vocab', () => ({
  useKnownWords: jest.fn(() => ({ data: { lemmas: [] } })),
  useVocabWord: jest.fn(),
  useStartWord: jest.fn(),
}));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const wrap = (el: ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    {el}
  </SafeAreaProvider>
);
const mockRoot = (value: object) => (useWordRoot as jest.Mock).mockReturnValue(value);
const ROOT = {
  location: '1:2:1',
  root: {
    letters: 'حمد',
    occurrences: 68,
    forms: 16,
    meaning: ['praise', 'praised'],
  },
  lemma: 'حَمْد',
  formLabel: 'noun',
  gloss: 'All praises',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockGlyph = {};
  mockFontLoaded = true;
  useReaderSettings.setState({ script: 'uthmani', tajweed: false, mushafGlyphs: true });
  (useKnownWords as jest.Mock).mockReturnValue({ data: { lemmas: [] } });
  (useWordGrammar as jest.Mock).mockReturnValue({
    data: { location: '1:2:1', lemma: 'حَمْد', pos: 'noun', line: 'Noun · masculine singular · nominative' },
    error: null,
    isPending: false,
    refetch: jest.fn(),
  });
  (useLemma as jest.Mock).mockReturnValue({
    data: { lemma: 'حَمْد', count: 1, occurrences: [{ location: '1:2:1', verseKey: '1:2' }], paradigm: null },
    error: null,
    isPending: false,
    refetch: jest.fn(),
  });
  (useVocabWord as jest.Mock).mockReturnValue({ data: { lemma: 'حَمْد', state: 'new', streak: 0, dueOn: null, example: null } });
  (useStartWord as jest.Mock).mockReturnValue({ mutate: jest.fn(), isPending: false, isSuccess: false });
});

describe('the word itself', () => {
  const ready = () => mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
  const hero = () => screen.getByTestId('word-sheet-word');
  const flatStyle = () => Object.assign({}, ...[hero().props.style].flat(Infinity));

  it('is drawn as the printed Mushaf glyph, in its page font, so its marks sit where the page puts them', async () => {
    mockGlyph = { codeV2: '\uFC52', v2Page: 562 };
    ready();
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(hero().props.children).toBe('\uFC52');
    expect(flatStyle().fontFamily).toBe('QCF2P562');
    // A glyph code says nothing to a screen reader: it is given the word's own letters.
    expect(hero().props.accessibilityLabel).toBe('ٱلْحَمْدُ');
  });

  it('keeps its place while the page font loads, then stays in the text face', async () => {
    mockGlyph = { codeV2: '\uFC52', v2Page: 562 };
    mockFontLoaded = false;
    ready();
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(flatStyle().color).toBe('transparent');
    await waitFor(() => expect(flatStyle().color).not.toBe('transparent'));
    expect(hero().props.children).toBe('ٱلْحَمْدُ');
    expect(flatStyle().fontFamily).not.toBe('QCF2P562');
  });

  it('keeps the coloured text when Tajweed colours are on (the page fonts are one colour)', async () => {
    mockGlyph = { codeV2: '\uFC52', v2Page: 562 };
    useReaderSettings.setState({ tajweed: true });
    ready();
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(flatStyle().fontFamily).not.toBe('QCF2P562');
    expect(JSON.stringify(screen.toJSON())).not.toContain('\uFC52');
  });
});

describe('word sheet layout', () => {
  it('order is meaning, transliteration, Arabic, grammar line, root row, actions', async () => {
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    const tree = JSON.stringify(screen.toJSON());
    const at = ['All praises', 'al-ḥamdu', 'ٱلْحَمْدُ', 'Noun · masculine singular · nominative', 'ح م د', copy.wordActionsTitle].map((s) => tree.indexOf(s));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it('names and explains each tajweed rule in the word, once', async () => {
    const { copy } = require('../../../copy');
    await render(<WordSheet loc="1:2:1" />);
    expect(screen.getByText(copy.wordTajweed)).toBeTruthy();
    expect(screen.getByTestId('word-tajweed-ham_wasl')).toBeTruthy();
    expect(screen.getByText(copy.tajweedRuleNames.qalaqah)).toBeTruthy();
    expect(screen.getByText(copy.tajweedRuleDescriptions.qalaqah)).toBeTruthy();
    expect(screen.queryByTestId('word-tajweed-ghunnah')).toBeNull();
  });

  it('the root row shows the spaced letters and how many times the root appears', async () => {
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.getByText('ح م د')).toBeTruthy();
    expect(screen.getByText(copy.countTimes(68))).toBeTruthy();
  });

  it('the button reads See all 11 words from this root and opens the root page', async () => {
    mockRoot({ data: { ...ROOT, root: { ...ROOT.root, occurrences: 11 } }, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(copy.seeRootWords(11)).toBe('See all 11 words from this root');
    await fireEvent.press(screen.getByRole('button', { name: copy.seeRootWords(11) }));
    expect(router.push).toHaveBeenCalledWith(`/root/${encodeURIComponent('حمد')}`);
  });

  it('the thread line counts the root\'s words in this surah, and says they are lit when the thread is', async () => {
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    (useRoot as jest.Mock).mockReturnValue({
      data: {
        letters: 'حمد',
        occurrences: 68,
        meaning: [],
        forms: [
          { lemma: 'حَمْد', formLabel: 'noun', gloss: null, count: 3, occurrences: [
            { location: '1:2:1', verseKey: '1:2' },
            { location: '2:30:12', verseKey: '2:30' },
          ] },
          { lemma: 'مَحْمُود', formLabel: 'noun', gloss: null, count: 1, occurrences: [{ location: '1:7:3', verseKey: '1:7' }] },
        ],
      },
    });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.getByTestId('word-root-thread')).toHaveTextContent(copy.rootInSurah(2, false));
    await screen.unmount();
    useRootThread.setState({ loc: '1:2:1' });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.getByTestId('word-root-thread')).toHaveTextContent('2 of them are in this surah, lit up above');
    useRootThread.setState({ loc: null });
    (useRoot as jest.Mock).mockReturnValue({ data: undefined });
  });

  it('a root that appears once says 1 word', () => {
    expect(copy.seeRootWords(1)).toBe('See all 1 word from this root');
  });

  it('a word with no root says so and offers no button', async () => {
    mockRoot({ data: { ...ROOT, root: null }, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.getByText(copy.noRoot)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /from this root/ })).toBeNull();
  });

  it('when roots are unavailable the root row is absent and the rest of the sheet is intact', async () => {
    mockRoot({ data: undefined, error: { code: 'roots_unavailable' }, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.queryByTestId('word-root-card')).toBeNull();
    expect(screen.getByText('All praises')).toBeTruthy();
    expect(screen.getByText('ٱلْحَمْدُ')).toBeTruthy();
    expect(screen.getByText(copy.wordActionsTitle)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.readerTafsir })).toBeTruthy();
  });

  it('offline or any other roots failure shows no error card, only a calm line, and the rest of the sheet', async () => {
    mockRoot({ data: undefined, error: new Error('Network request failed'), isPending: false, refetch: jest.fn() });
    (useWordGrammar as jest.Mock).mockReturnValue({
      data: undefined,
      error: new Error('Network request failed'),
      isPending: false,
      refetch: jest.fn(),
    });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.queryByText(copy.errorWord)).toBeNull();
    expect(screen.queryByRole('button', { name: copy.retry })).toBeNull();
    expect(screen.getByText(copy.rootsUnavailable)).toBeTruthy();
    expect(screen.getByText('All praises')).toBeTruthy();
    expect(screen.getByText(copy.wordActionsTitle)).toBeTruthy();
  });

  it('the Playground button is absent while Playground is out of the MVP', async () => {
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.queryByRole('button', { name: /Playground/ })).toBeNull();
  });
});
