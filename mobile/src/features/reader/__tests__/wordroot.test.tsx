import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ApiError } from '../../../api/errors';
import { useLemma, useWordGrammar, useWordRoot } from '../../../api/roots';
import { useKnownWords, useStartWord, useVocabWord } from '../../../api/vocab';
import { copy } from '../../../copy';
import { WordSheet } from '../WordSheet';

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
          audioUrl: null,
          transliteration: { text: 'al-ḥamdu' },
          translation: { text: 'All praises' },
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

describe('word sheet root section', () => {
  it('shows the root, its meaning, the form and how often it appears', async () => {
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(useWordRoot).toHaveBeenCalledWith('1:2:1');
    expect(screen.getByTestId('word-root-card')).toBeTruthy();
    expect(screen.getByText('ح م د')).toBeTruthy();
    expect(screen.getByText(copy.rootMeaning(['praise', 'praised']))).toBeTruthy();
    expect(screen.getByText(copy.thisWord('noun'))).toBeTruthy();
    expect(screen.getByText(copy.countTimes(68))).toBeTruthy();
  });

  it('offers no Playground quiz, which is left out of the MVP', async () => {
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.queryByRole('button', { name: 'Practice this Ayah in Playground' })).toBeNull();
  });

  it('shows grammar as one line and keeps ayah rows below the same-word section', async () => {
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.getByText('Noun · masculine singular · nominative')).toBeTruthy();
    expect(screen.queryByTestId('word-grammar-card')).toBeNull();
    expect(screen.getByTestId('word-lemma-section')).toBeTruthy();
    expect(screen.getByText('Same word (lemma)')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ayah 1:2 · word 1' })).toBeTruthy();
  });

  it('shows what the word means and two related words, from the corpus', async () => {
    mockRoot({
      data: {
        ...ROOT,
        meanings: ['praise'],
        siblings: [
          { lemma: 'حَمِيد', meaning: 'praiseworthy' },
          { lemma: 'حَامِدُون', meaning: 'those who praise' },
        ],
      },
      error: null,
      isPending: false,
      refetch: jest.fn(),
    });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.getByText(copy.thisWordMeans('noun', ['praise']))).toBeTruthy();
    expect(screen.getByText(copy.relatedWords)).toBeTruthy();
    expect(screen.getByLabelText('حَمِيد, praiseworthy')).toBeTruthy();
    expect(screen.getByLabelText('حَامِدُون, those who praise')).toBeTruthy();
  });

  it('marks a mastered lemma as known', async () => {
    (useKnownWords as jest.Mock).mockReturnValue({ data: { lemmas: ['حَمْد'] } });
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(useKnownWords).toHaveBeenCalledWith('L1', 1);
    expect(screen.getByText(copy.knownWord)).toBeTruthy();
  });

  it('leaves out related words when there are none', async () => {
    mockRoot({ data: { ...ROOT, siblings: [] }, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.queryByText(copy.relatedWords)).toBeNull();
  });

  it('shows the grammar line and links other occurrences of the lemma', async () => {
    (useLemma as jest.Mock).mockReturnValue({
      data: {
        lemma: 'حَمْد',
        count: 3,
        occurrences: [
          { location: '1:2:1', verseKey: '1:2' },
          { location: '2:1:4', verseKey: '2:1' },
          { location: '3:4:2', verseKey: '3:4' },
        ],
        paradigm: null,
      },
      error: null,
      isPending: false,
      refetch: jest.fn(),
    });
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.getByText('Noun · masculine singular · nominative')).toBeTruthy();
    expect(screen.getByText('Same word (lemma)')).toBeTruthy();
    expect(screen.getByText('3 occurrences')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Ayah 2:1 · word 4' }));
    expect(router.push).toHaveBeenCalledWith('/reader/2?verse=1');
  });

  it('shows a verb paradigm and opens occurrences from an attested cell', async () => {
    (useWordGrammar as jest.Mock).mockReturnValue({
      data: { location: '1:2:1', lemma: 'كَتَبَ', pos: 'verb', line: 'Verb · imperfect' },
      error: null,
      isPending: false,
      refetch: jest.fn(),
    });
    (useLemma as jest.Mock).mockReturnValue({
      data: {
        lemma: 'كَتَبَ',
        count: 1,
        occurrences: [{ location: '1:2:1', verseKey: '1:2' }],
        paradigm: [
          {
            aspect: 'imperfect',
            person: '3rd person',
            gender: 'masculine',
            number: 'plural',
            voice: null,
            count: 1,
            occurrences: [{ location: '2:3:5', verseKey: '2:3' }],
          },
        ],
      },
      error: null,
      isPending: false,
      refetch: jest.fn(),
    });
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.getByText('Verb paradigm')).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('button', {
        name: '3rd person masculine plural, imperfect, 1 occurrence',
      }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Ayah 2:3 · word 5' }));
    expect(router.push).toHaveBeenCalledWith('/reader/2?verse=3');
  });

  it('See all opens the root page with the letters URL-encoded', async () => {
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    await fireEvent.press(screen.getByRole('button', { name: copy.seeRootWords(68) }));
    expect(router.push).toHaveBeenCalledWith(`/root/${encodeURIComponent('حمد')}`);
  });

  it('says a word with no root has none', async () => {
    mockRoot({
      data: { ...ROOT, root: null, formLabel: 'word' },
      error: null,
      isPending: false,
      refetch: jest.fn(),
    });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.getByText(copy.noRoot)).toBeTruthy();
    expect(screen.queryByTestId('word-root-card')).toBeNull();
    expect(screen.queryByRole('button', { name: /from this root/ })).toBeNull();
  });

  it('keeps the word visible without empty grammar or lemma cards when corpus data is absent', async () => {
    (useWordGrammar as jest.Mock).mockReturnValue({
      data: { location: '1:2:1', lemma: null, pos: null, line: '' },
      error: null,
      isPending: false,
      refetch: jest.fn(),
    });
    mockRoot({ data: { ...ROOT, root: null }, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.getByText('All praises')).toBeTruthy();
    expect(screen.queryByTestId('word-grammar-card')).toBeNull();
    expect(screen.queryByTestId('word-lemma-section')).toBeNull();
    expect(screen.queryByTestId('word-root-card')).toBeNull();
  });

  it('a root error shows one calm line, no error card, while the word stays', async () => {
    mockRoot({
      data: undefined,
      error: new ApiError(0, 'offline', 'Offline'),
      isPending: false,
      refetch: jest.fn(),
    });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.getByText('All praises')).toBeTruthy();
    expect(screen.getByText(copy.rootsUnavailable)).toBeTruthy();
    expect(screen.queryByText(copy.errorWord)).toBeNull();
    expect(screen.queryByText('Try again')).toBeNull();
  });

  it('hides the whole section when roots are not available yet', async () => {
    mockRoot({
      data: undefined,
      error: new ApiError(503, 'roots_unavailable', 'x'),
      isPending: false,
      refetch: jest.fn(),
    });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.getByText('All praises')).toBeTruthy();
    expect(screen.queryByText(copy.noRoot)).toBeNull();
    expect(screen.queryByText('Try again')).toBeNull();
    expect(screen.queryByRole('button', { name: /from this root/ })).toBeNull();
  });

  it('while loading there is no root text yet', async () => {
    mockRoot({
      data: undefined,
      error: null,
      isPending: true,
      refetch: jest.fn(),
    });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.getByText('All praises')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /from this root/ })).toBeNull();
  });

  it('See all N opens the word study page with the lemma URL-encoded', async () => {
    (useLemma as jest.Mock).mockReturnValue({
      data: {
        lemma: 'حَمْد',
        count: 1234,
        occurrences: [
          { location: '1:2:1', verseKey: '1:2' },
          { location: '2:5:3', verseKey: '2:5' },
        ],
        paradigm: null,
      },
      error: null,
      isPending: false,
      refetch: jest.fn(),
    });
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    await fireEvent.press(screen.getByRole('button', { name: copy.seeAllOccurrencesLabel(1234) }));
    expect(router.push).toHaveBeenCalledWith(`/words/study?lemma=${encodeURIComponent('حَمْد')}`);
  });

  it('Add to practice starts the word with the tapped location', async () => {
    const mutate = jest.fn();
    (useStartWord as jest.Mock).mockReturnValue({ mutate, isPending: false, isSuccess: false });
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(useVocabWord).toHaveBeenCalledWith('L1', 'حَمْد');
    await fireEvent.press(screen.getByRole('button', { name: copy.addToPractice }));
    expect(mutate).toHaveBeenCalledWith({ lemma: 'حَمْد', example: '1:2:1' });
  });

  it('shows In practice and disables the button for a word already being learned', async () => {
    const mutate = jest.fn();
    (useStartWord as jest.Mock).mockReturnValue({ mutate, isPending: false, isSuccess: false });
    (useVocabWord as jest.Mock).mockReturnValue({ data: { lemma: 'حَمْد', state: 'learning', streak: 2, dueOn: '2026-11-17', example: '1:2:1' } });
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    const done = screen.getByRole('button', { name: copy.inPractice });
    expect(done.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    await fireEvent.press(done);
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: copy.addToPractice })).toBeNull();
  });
});
