import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import RootRoute from '../../app/root/[letters]';
import { ApiError } from '../../src/api/errors';
import { useRoot } from '../../src/api/roots';
import { useStartWord, useVocabWord } from '../../src/api/vocab';
import { copy } from '../../src/copy';
import { verseHighlight } from '../../src/features/reader/highlight';
import { useVerse } from '../../src/features/reader/useVerse';
import { palette } from '../../src/theme/palettes';
import { useThemeSettings } from '../../src/theme/settings';

let mockParams: { letters?: string } = { letters: 'حمد' };
jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('../../src/api/roots', () => ({
  useRootOfTheDay: jest.fn(() => ({ data: undefined })),
  useRoot: jest.fn(),
  isRootsUnavailable: (e: { code?: string } | null) => e?.code === 'roots_unavailable',
}));
jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: jest.fn(() => 'L1'),
  useChapters: jest.fn(() => ({ data: undefined })),
  localDate: jest.fn(() => '2026-12-07'),
}));
jest.mock('../../src/api/vocab', () => ({
  useVocabWord: jest.fn(() => ({ data: { state: 'new' }, isPending: false })),
  useStartWord: jest.fn(() => ({
    mutate: jest.fn(),
    data: undefined,
    error: null,
    isPending: false,
    isSuccess: false,
  })),
}));
jest.mock('../../src/features/reader/useVerse', () => {
  const useVerse = jest.fn();
  return {
    useVerse,
    useVerseAlone: useVerse,
  };
});
jest.mock('../../src/ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useGlassOn: () => true,
  useIsActive: () => true,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const frame = { x: 0, y: 0, width: 390, height: 844 };
const wrap = () => (
  <SafeAreaProvider
    initialMetrics={{
      frame,
      insets: { top: 47, left: 0, right: 0, bottom: 34 },
    }}
  >
    <RootRoute />
  </SafeAreaProvider>
);
const hl = verseHighlight(palette('noor', false));

const word = (location: string, text: string) => ({
  location,
  charType: 'word',
  textUthmani: text,
});
const verse = (key: string, words: { location: string; charType: string; textUthmani: string }[]) => ({
  verseKey: key,
  verseNumber: Number(key.split(':')[1]),
  words,
  translations: [] as { text: string }[],
});
const VERSES: Record<string, ReturnType<typeof verse>> = {
  '1:2': verse('1:2', [word('1:2:1', 'ٱلْحَمْدُ'), word('1:2:2', 'لِلَّهِ')]),
  '3:5': verse('3:5', [word('3:5:1', 'حَمْدًا')]),
  '2:11': verse('2:11', [word('2:11:1', 'قَالُوا'), word('2:11:2', 'إِنَّمَا')]),
};
const ROOT = {
  letters: 'حمد',
  occurrences: 68,
  meaning: ['praise', 'praised'],
  forms: [
    {
      lemma: 'حَمْد',
      formLabel: 'noun',
      gloss: 'All praises',
      count: 2,
      occurrences: [
        { location: '1:2:1', verseKey: '1:2' },
        { location: '3:5:1', verseKey: '3:5' },
        { location: '2:11:1', verseKey: '2:11' },
        { location: '2:11:2', verseKey: '2:11' },
      ],
    },
    {
      lemma: 'مُحَمَّد',
      formLabel: 'proper noun',
      gloss: 'Muhammad',
      count: 1,
      occurrences: [{ location: '9:9:9', verseKey: '9:9' }],
    },
  ],
};
const ok = (data: object) =>
  (useRoot as jest.Mock).mockReturnValue({
    data,
    error: null,
    isPending: false,
    refetch: jest.fn(),
  });

beforeEach(() => {
  jest.clearAllMocks();
  // These tests pin Noor colours; Sand is the default since the redesign.
  useThemeSettings.setState({ family: 'noor' });
  mockParams = { letters: 'حمد' };
  (useVerse as jest.Mock).mockImplementation((key: string) => ({
    verse: VERSES[key],
    settled: !!VERSES[key],
    error: null,
    refetch: jest.fn(),
  }));
  ok(ROOT);
});

// The redesigned page (hero tiles, surah map, ayah cards) is covered in
// src/features/roots/__tests__/rootscreen.test.tsx; this file keeps routing and states.
describe('root page', () => {
  it('loads verses only for rendered rows', async () => {
    const many = Array.from({ length: 2000 }, (_, i) => ({
      location: `2:${i + 1}:1`,
      verseKey: `2:${i + 1}`,
    }));
    ok({
      ...ROOT,
      occurrences: 2000,
      forms: [{ ...ROOT.forms[0], count: 2000, occurrences: many }],
    });
    await render(wrap());
    const keys = new Set((useVerse as jest.Mock).mock.calls.map((c) => c[0]));
    expect(keys.size).toBeGreaterThan(0);
    expect(keys.size).toBeLessThan(100);
  });

  it('decodes URI-encoded letters from the route', async () => {
    mockParams = { letters: encodeURIComponent('حمد') };
    await render(wrap());
    expect(useRoot).toHaveBeenCalledWith('حمد');
  });

  it('Back leaves the page', async () => {
    await render(wrap());
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(router.back).toHaveBeenCalled();
  });

  it('an error shows a retry', async () => {
    const refetch = jest.fn();
    (useRoot as jest.Mock).mockReturnValue({
      data: undefined,
      error: new ApiError(0, 'offline', 'Offline'),
      isPending: false,
      refetch,
    });
    await render(wrap());
    expect(screen.getByText(copy.errorWord)).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalled();
  });

  it('roots not imported yet shows a calm line, not an error', async () => {
    (useRoot as jest.Mock).mockReturnValue({
      data: undefined,
      error: new ApiError(503, 'roots_unavailable', 'x'),
      isPending: false,
      refetch: jest.fn(),
    });
    await render(wrap());
    expect(screen.getByText(copy.rootsUnavailable)).toBeTruthy();
    expect(screen.queryByText('Try again')).toBeNull();
  });

  it('an unknown root says so', async () => {
    (useRoot as jest.Mock).mockReturnValue({
      data: undefined,
      error: new ApiError(404, 'not_found', 'Not found'),
      isPending: false,
      refetch: jest.fn(),
    });
    await render(wrap());
    expect(screen.getByText('Not found')).toBeTruthy();
  });

  it('shows an empty state when a root has no forms', async () => {
    ok({ ...ROOT, forms: [], occurrences: 0 });
    await render(wrap());
    expect(screen.getByText('No forms found')).toBeTruthy();
  });
});
