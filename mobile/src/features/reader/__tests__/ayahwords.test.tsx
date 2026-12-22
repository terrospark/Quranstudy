import type { ReactElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { ApiError } from '../../../api/errors';
import { useAyahRoots } from '../../../api/roots';
import { AyahWordsSheet } from '../AyahWordsSheet';
import { useVerse } from '../useVerse';
import { uthmanicHafsText as drawn } from '../uthmanicHafsText';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../useVerse', () => ({ useVerse: jest.fn() }));
jest.mock('../../../api/roots', () => ({
  useAyahRoots: jest.fn(),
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
const w = (position: number, text: string, gloss: string, charType = 'word') => ({
  position,
  charType,
  textUthmani: text,
  translation: { text: gloss },
  transliteration: { text: '' },
  audioUrl: null,
  location: `1:2:${position}`,
});
const verse = {
  verseKey: '1:2',
  words: [w(1, 'ٱلْحَمْدُ', 'All praises'), w(2, 'لِلَّهِ', '(be) to Allah'), w(3, '٢', '(2)', 'end')],
};
const ayahRoots = [
  { location: '1:2:1', root: { letters: 'حمد' }, formLabel: 'noun', gloss: 'All praises', lemma: null },
  { location: '1:2:2', root: null, formLabel: 'word', gloss: '(be) to Allah', lemma: null },
];

beforeEach(() => {
  jest.clearAllMocks();
  (useVerse as jest.Mock).mockReturnValue({
    verse,
    settled: true,
    error: null,
    refetch: jest.fn(),
  });
  (useAyahRoots as jest.Mock).mockReturnValue({ data: ayahRoots, error: null, isPending: false });
});

describe('ayah words sheet', () => {
  it('lists each word with its gloss and root letters, and skips the ayah-number marker', async () => {
    await render(wrap(<AyahWordsSheet verseKey="1:2" />));
    expect(screen.getByText(drawn('ٱلْحَمْدُ'))).toBeTruthy();
    expect(screen.getByText('All praises')).toBeTruthy();
    expect(screen.getByText('ح م د')).toBeTruthy();
    expect(screen.getByText('(be) to Allah')).toBeTruthy();
    expect(screen.queryByText('٢')).toBeNull();
  });

  it('shows a dash for a word with no root', async () => {
    await render(wrap(<AyahWordsSheet verseKey="1:2" />));
    expect(screen.getByText('—')).toBeTruthy();
  });

  it('tapping a row opens that word', async () => {
    await render(wrap(<AyahWordsSheet verseKey="1:2" />));
    await fireEvent.press(screen.getByRole('button', { name: /All praises/ }));
    expect(router.push).toHaveBeenCalledWith('/reader/word?loc=1:2:1');
  });

  it('shows no root text for a word whose root failed or is not available yet', async () => {
    (useAyahRoots as jest.Mock).mockReturnValue({
      data: undefined,
      error: new ApiError(503, 'roots_unavailable'),
      isPending: false,
    });
    await render(wrap(<AyahWordsSheet verseKey="1:2" />));
    expect(screen.getByText('All praises')).toBeTruthy();
    expect(screen.queryByText('—')).toBeNull();
  });

  it('asks for the roots of the whole ayah once, not once per word', async () => {
    await render(wrap(<AyahWordsSheet verseKey="1:2" />));
    expect(useAyahRoots).toHaveBeenCalledWith('1:2');
    expect((useAyahRoots as jest.Mock).mock.calls.every((c) => c[0] === '1:2')).toBe(true);
  });

  it('a verse error shows a retry', async () => {
    const refetch = jest.fn();
    (useVerse as jest.Mock).mockReturnValue({
      verse: undefined,
      settled: false,
      error: new Error('Offline'),
      refetch,
    });
    await render(wrap(<AyahWordsSheet verseKey="1:2" />));
    expect(screen.getByText("Couldn't load this ayah. Check your connection.")).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalled();
  });
});
