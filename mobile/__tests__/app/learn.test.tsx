import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Learn from '../../app/(tabs)/learn';
import { useGrammarCatalog, useGrammarProgress, type GrammarCatalog, type GrammarTopic } from '../../src/api/grammar';
import { useActiveLearnerId, useMe } from '../../src/api/queries';
import { useVocabSummary } from '../../src/api/vocab';
import type { Me } from '../../src/api/types';
import { copy } from '../../src/copy';
import { useAuth } from '../../src/state/auth';
import { usePracticeSide } from '../../src/state/practiceSide';

jest.mock('../../src/ui/swift/available', () => ({ swiftUIScreens: () => false }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(),
  useIsFocused: jest.fn(() => true),
}));
jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(() => ({ data: [], error: null, isLoading: false })),
  useHifzSummary: jest.fn(() => ({ data: undefined, error: null, isLoading: false })),
  useJuzs: jest.fn(),
  useMe: jest.fn(),
}));
jest.mock('../../src/api/vocab', () => ({
  ...jest.requireActual('../../src/api/vocab'),
  useVocabSummary: jest.fn(),
}));
jest.mock('../../src/api/grammar', () => ({
  ...jest.requireActual('../../src/api/grammar'),
  useGrammarCatalog: jest.fn(),
  useGrammarProgress: jest.fn(),
}));
jest.mock('../../src/api/quranLessons', () => ({
  useQuranLessons: jest.fn(() => ({ data: { stages: [], lessons: [] }, isLoading: false, error: null })),
  useQuranLessonProgress: jest.fn(() => ({ data: { completedIds: [] }, isLoading: false, error: null })),
  useUnlockedAyahs: jest.fn(() => ({ data: { unlockedAyahs: [], surahComprehension: [] }, isLoading: false, error: null })),
}));
jest.mock('../../src/api/supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const query = <T,>(over: Partial<{ data: T; error: Error | null }> = {}) => ({
  data: undefined,
  isLoading: false,
  error: null,
  refetch: jest.fn().mockResolvedValue(undefined),
  ...over,
});

const me: Me = {
  account: { id: 'a1', role: 'learner', displayName: 'Aisha' },
  learners: [
    {
      id: 'l1',
      kind: 'self',
      displayName: 'Aisha',
      ageBand: '18_plus',
      level: 'reads_fluently',
      goal: 'memorize',
      childMode: false,
      avatarKey: null,
    },
  ],
  consent: 'none',
  email: null,
};

const topic = (id: string, order: number): GrammarTopic => ({
  id,
  level: 'beginner',
  order,
  title: `Topic ${id}`,
  arabicTerm: 'الاِسْم',
  transliteration: `al-${id}`,
  rule: `Rule of ${id}`,
  examples: [
    { arabic: 'كِتَابٌ', english: 'a book' },
    { arabic: 'قَلَمٌ', english: 'a pen' },
  ],
});
const catalog: GrammarCatalog = { version: 1, topics: [topic('t1', 1), topic('t2', 2)], items: [], byId: new Map() };

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const inSafeArea = (ui: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame, insets }}>
    <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>
  </SafeAreaProvider>
);

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.getState().set('in');
  usePracticeSide.setState({ side: 'words' });
  (useMe as jest.Mock).mockReturnValue(query({ data: me }));
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useVocabSummary as jest.Mock).mockReturnValue(
    query({ data: { mastered: 47, learning: 10, remaining: 943, total: 1000, due: 3, coverage: { mastered: 0.4, learning: 0.2 } } }),
  );
  (useGrammarCatalog as jest.Mock).mockReturnValue(query({ data: catalog }));
  (useGrammarProgress as jest.Mock).mockReturnValue(query({ data: { topics: {}, items: {} } }));
});

describe('Learn tab', () => {
  it('shows lessons, word practice and the grammar switch under the title Learn', async () => {
    await render(inSafeArea(<Learn />));
    expect(screen.getByRole('header', { name: 'Learn' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: copy.practiceWords }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByRole('radio', { name: copy.practiceGrammar })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Custom practice' }));
    expect(router.push).toHaveBeenCalledWith('/practice/surah');
    await fireEvent.press(screen.getByRole('button', { name: 'Quick practice' }));
    expect(router.push).toHaveBeenCalledWith('/practice/length?mode=meaning');
    expect(screen.getByLabelText('Words, 57 of 1,000 known · 60% of the Qur’an’s words')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Audio questions' }));
    expect(router.push).toHaveBeenCalledWith('/practice/length?mode=audio');
    await fireEvent.press(screen.getByRole('button', { name: 'Review and strengthen, 3 due' }));
    expect(router.push).toHaveBeenCalledWith('/practice/length?mode=review');
    await fireEvent.press(screen.getByRole('button', { name: 'Words by surah' }));
    expect(router.push).toHaveBeenCalledWith('/practice/surah');
    // Memorization has its own tab.
    expect(screen.queryByText(copy.memorizeSectionLabel)).toBeNull();
    expect(screen.queryByTestId('quran-sky')).toBeNull();
  });

  it('shows grammar topics when Grammar is chosen', async () => {
    await render(inSafeArea(<Learn />));
    expect(screen.queryByText('Topic t1')).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: copy.practiceGrammar }));
    expect(usePracticeSide.getState().side).toBe('grammar');
    expect(screen.getByText('Topic t1')).toBeTruthy();
    expect(screen.getByText('Topic t2')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Quick practice' })).toBeNull();
  });

  it('shows the guest preview to a guest', async () => {
    useAuth.getState().set('out');
    await render(inSafeArea(<Learn />));
    expect(screen.getByRole('header', { name: 'Learn' })).toBeTruthy();
    // The locked rows are hidden from assistive tech, so the visible offer is the marker.
    expect(screen.getByText('Experience Quranic Arabic')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create a free account' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Quick practice' })).toBeNull();
  });
});
