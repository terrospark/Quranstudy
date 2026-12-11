import { fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Learn from '../../app/(tabs)/learn';
import LearnPathRoute from '../../app/learn-path';
import { useGrammarCatalog, useGrammarProgress, type GrammarCatalog, type GrammarTopic } from '../../src/api/grammar';
import { useActiveLearnerId, useMe } from '../../src/api/queries';
import { useVocabSummary } from '../../src/api/vocab';
import type { Me } from '../../src/api/types';
import { copy } from '../../src/copy';
import { useAuth } from '../../src/state/auth';
import { useQuranLessonProgress, useQuranLessons } from '../../src/api/quranLessons';
import { useTeacherFeed, useUpdateTeacherPrefs } from '../../src/api/teacher';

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
  useVersesByPage: () => ({ data: undefined, isError: false }),
}));
jest.mock('../../src/features/reader/qcfFont', () => ({ useQcfPageFont: () => null, useHoldForQcfFont: () => true }));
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
  useQuranLessons: jest.fn(),
  useQuranLessonProgress: jest.fn(),
  useUnlockedAyahs: jest.fn(() => ({ data: { unlockedAyahs: [], surahComprehension: [] }, isLoading: false, error: null })),
}));
jest.mock('../../src/api/teacher', () => ({
  useTeacherFeed: jest.fn(),
  useUpdateTeacherPrefs: jest.fn(),
  useComprehensionPage: jest.fn(() => ({ data: { page: 1, words: [] }, isLoading: false, error: null })),
  useGuestTasteSample: jest.fn(() => ({ data: undefined, isLoading: false, error: null })),
  useArabicLabPairs: jest.fn(() => ({ data: { pairs: [] }, isLoading: false, error: null })),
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

const lesson = (id: string, stage: number, order: number, title: string) => ({
  id,
  stage,
  order,
  title,
  arabicTitle: 'بِسْمِ ٱللَّهِ',
  subtitle: '',
  estimatedMinutes: 4,
  teach: [],
  practice: [],
});
const curriculum = {
  version: 1,
  stages: [
    { stage: 1, title: 'Foundations', coverageLabel: 'About half of all words', description: '' },
    { stage: 2, title: 'Building', coverageLabel: '', description: '' },
  ],
  lessons: [
    lesson('stage1-lesson-1', 1, 1, 'In the Name & Praise'),
    lesson('stage1-lesson-2', 1, 2, 'Lord of the worlds'),
    lesson('stage2-lesson-1', 2, 1, 'Guide us'),
  ],
};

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
  (useMe as jest.Mock).mockReturnValue(query({ data: me }));
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useVocabSummary as jest.Mock).mockReturnValue(
    query({ data: { mastered: 47, learning: 10, remaining: 943, total: 1000, due: 3, coverage: { mastered: 0.4, learning: 0.2 } } }),
  );
  (useGrammarCatalog as jest.Mock).mockReturnValue(query({ data: catalog }));
  (useGrammarProgress as jest.Mock).mockReturnValue(query({ data: { topics: {}, items: {} } }));
  (useQuranLessons as jest.Mock).mockReturnValue(query({ data: curriculum }));
  (useQuranLessonProgress as jest.Mock).mockReturnValue(query({ data: { completedIds: ['stage1-lesson-1'] } }));
  (useUpdateTeacherPrefs as jest.Mock).mockReturnValue({ mutate: jest.fn(), isPending: false });
  (useTeacherFeed as jest.Mock).mockReturnValue(
    query({
      data: {
        prefs: {
          focus_track_type: 'prayer_surahs',
          focus_chapter: null,
          show_classical_terms: false,
          comprehension_lens_in_reader: false,
        },
        terminologyMode: 'progressive',
        focusChapters: [1, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114],
        coverage: { knownTokens: 12, totalTokens: 29, percent: 41 },
        dueCount: 3,
        queuedWordCount: 0,
        nextTarget: {
          nodeId: 'l2:lemma:رَحِيم',
          arabicLabel: 'رَحِيم',
          layer: 2,
          nodeType: 'lemma',
          gloss: 'Most Merciful',
          root: 'رحم',
          wazn: 'فَعِيل',
          reason: 'i_plus_1_unlock',
          unlocksAyahs: ['1:1'],
          corpusOccurrences: 115,
        },
        spotlightRoot: 'رحم',
      },
    }),
  );
});

describe('Learn tab (Unified Teacher Engine)', () => {
  it('opens on the unified Teacher Engine feed with Focus Tracks, 604-page Comprehension Lens, and Reference drawer', async () => {
    await render(inSafeArea(<Learn />));
    expect(screen.getByRole('header', { name: 'Learn' })).toBeTruthy();
    expect(screen.getByTestId('teacher-feed')).toBeTruthy();
    expect(screen.getByTestId('comprehension-page-1')).toBeTruthy();
    expect(screen.getByTestId('teacher-next-card')).toBeTruthy();
    expect(screen.getByTestId('teacher-sarf-tile')).toBeTruthy();
    // Reference drawer opens My Lexicon & Grammar Rule Cards.
    await fireEvent.press(screen.getByTestId('teacher-reference-button'));
    await fireEvent.press(screen.getByText(copy.teacherReferenceLexicon));
    expect(router.push).toHaveBeenCalledWith('/practice/vocabulary');
  });

  it('opens the live i+1 session and Sarf Forge from the feed', async () => {
    await render(inSafeArea(<Learn />));
    await fireEvent.press(screen.getByText(copy.teacherStartSession));
    expect(router.push).toHaveBeenCalledWith('/practice/teacher-session');
    await fireEvent.press(screen.getByTestId('teacher-sarf-tile'));
    expect(router.push).toHaveBeenCalledWith('/practice/sarf?root=%D8%B1%D8%AD%D9%85');
  });

  it('shows the unified due Review banner when dueCount > 0', async () => {
    await render(inSafeArea(<Learn />));
    await fireEvent.press(screen.getByTestId('teacher-due-banner'));
    expect(router.push).toHaveBeenCalledWith('/practice/length?mode=review');
  });

  it('offers a retry when the Teacher feed fails to load', async () => {
    const failed = query({ data: undefined, error: new Error('network down') });
    (useTeacherFeed as jest.Mock).mockReturnValue({ ...failed, isError: true });
    await render(inSafeArea(<Learn />));
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(failed.refetch).toHaveBeenCalledTimes(1);
  });

  it('asks an account with no learner to add a profile, in the app language', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(inSafeArea(<Learn />));
    expect(screen.getByText(copy.learnAddProfile)).toBeTruthy();
  });

  it('shows the interactive Taste of Al-Fatihah guest experience to a guest', async () => {
    useAuth.getState().set('out');
    await render(inSafeArea(<Learn />));
    expect(screen.getByRole('header', { name: 'Learn' })).toBeTruthy();
    expect(screen.getByTestId('guest-taste-card')).toBeTruthy();
    expect(screen.getByText(copy.teacherGuestTitle)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create a free account' })).toBeTruthy();
  });
});

describe('The whole path', () => {
  it('lists every stage with its lessons, opens a lesson, and goes back', async () => {
    await render(inSafeArea(<LearnPathRoute />));
    expect(screen.getByText(copy.learnIntro(2, 3))).toBeTruthy();
    expect(screen.getByText('Foundations')).toBeTruthy();
    expect(screen.getByText('Building')).toBeTruthy();
    expect(screen.getByText(copy.stageProgress(1, 2))).toBeTruthy();
    expect(screen.getByRole('button', { name: `In the Name & Praise, ${copy.lessonDone}` })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.startLesson }));
    expect(router.push).toHaveBeenCalledWith('/practice/lesson?id=stage1-lesson-2');
    await fireEvent.press(screen.getByRole('button', { name: copy.readerBack }));
    expect(router.back).toHaveBeenCalled();
  });
});
