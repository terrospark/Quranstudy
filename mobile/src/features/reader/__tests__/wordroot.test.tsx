import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ApiError } from '../../../api/errors';
import { useWordRoot } from '../../../api/roots';
import { copy } from '../../../copy';
import { WordSheet } from '../WordSheet';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../audio/player', () => ({
  usePlayer: { getState: () => ({ playWord: jest.fn() }) },
}));
jest.mock('../useVerse', () => ({
  useVerse: () => ({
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
  }),
}));
jest.mock('../../../api/roots', () => ({
  useWordRoot: jest.fn(),
  isRootsUnavailable: (e: { code?: string } | null) => e?.code === 'roots_unavailable',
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

beforeEach(() => jest.clearAllMocks());

describe('word sheet root section', () => {
  it('shows the root, its meaning, the form and how often it appears', async () => {
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(useWordRoot).toHaveBeenCalledWith('1:2:1');
    expect(screen.getByText('ح م د')).toBeTruthy();
    expect(screen.getByText(copy.rootMeaning(['praise', 'praised']))).toBeTruthy();
    expect(screen.getByText(copy.thisWord('noun'))).toBeTruthy();
    expect(screen.getByText('Appears 68 times in 16 forms')).toBeTruthy();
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

  it('leaves out related words when there are none', async () => {
    mockRoot({ data: { ...ROOT, siblings: [] }, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.queryByText(copy.relatedWords)).toBeNull();
  });

  it('See all opens the root page with the letters URL-encoded', async () => {
    mockRoot({ data: ROOT, error: null, isPending: false, refetch: jest.fn() });
    await render(wrap(<WordSheet loc="1:2:1" />));
    await fireEvent.press(screen.getByRole('button', { name: copy.seeAll }));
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
    expect(screen.queryByText(copy.seeAll)).toBeNull();
  });

  it('a root error shows a retry while the word stays', async () => {
    const refetch = jest.fn();
    mockRoot({
      data: undefined,
      error: new ApiError(0, 'offline', 'Offline'),
      isPending: false,
      refetch,
    });
    await render(wrap(<WordSheet loc="1:2:1" />));
    expect(screen.getByText('All praises')).toBeTruthy();
    expect(screen.getByText('Offline')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalled();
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
    expect(screen.queryByText(copy.seeAll)).toBeNull();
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
    expect(screen.queryByText(copy.seeAll)).toBeNull();
  });
});
