import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useIsFocused } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Learn from '../../app/(tabs)/learn';
import Memorize from '../../app/(tabs)/memorize';
import { useHifzDue, useTarget, type AyahProgress, type TargetState } from '../../src/api/hifz';
import { useActiveLearnerId, useChapters, useHifzSummary, useJuzs, useMe } from '../../src/api/queries';
import { useVocabSummary } from '../../src/api/vocab';
import { useQuranLessonProgress, useQuranLessons } from '../../src/api/quranLessons';
import type { Chapter, HifzSummary, Me } from '../../src/api/types';
import { copy } from '../../src/copy';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true), navigate: jest.fn() },
  useLocalSearchParams: jest.fn(),
  useIsFocused: jest.fn(() => true),
}));
jest.mock('../../src/api/queries', () => ({
  useReciters: () => ({ data: [] }),
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useHifzSummary: jest.fn(),
  useJuzs: jest.fn(),
  useMe: jest.fn(),
  useVersesByPage: () => ({ data: undefined, isError: false }),
}));
jest.mock('../../src/features/reader/qcfFont', () => ({ useQcfPageFont: () => null, useHoldForQcfFont: () => true }));
jest.mock('../../src/api/hifz', () => ({
  ...jest.requireActual('../../src/api/hifz'),
  useHifzDue: jest.fn(),
  useTarget: jest.fn(),
}));
// Ayah Lessons have their own tests; here only the lesson path is under test.
jest.mock('../../src/features/teacher/swift/TeacherFeedSwift', () => ({ TeacherFeedSwift: () => null }));
jest.mock('../../src/api/vocab', () => ({
  ...jest.requireActual('../../src/api/vocab'),
  useVocabSummary: jest.fn(),
}));
jest.mock('../../src/api/quranLessons', () => ({
  useQuranLessons: jest.fn(() => ({ data: { stages: [], lessons: [] }, isLoading: false, error: null })),
  useQuranLessonProgress: jest.fn(() => ({ data: { completedIds: [] }, isLoading: false, error: null })),
  useUnlockedAyahs: jest.fn(() => ({ data: { unlockedAyahs: [], surahComprehension: [] }, isLoading: false, error: null })),
}));
jest.mock('../../src/api/grammar', () => ({
  ...jest.requireActual('../../src/api/grammar'),
  useGrammarCatalog: jest.fn(() => ({ data: undefined })),
}));
jest.mock('../../src/api/supabase', () => ({}));
jest.mock('../../src/features/recite/useRecitePassage', () => ({
  useRecitePassage: () => ({ status: 'loading', passage: null, retry: jest.fn() }),
}));
jest.mock('../../src/features/recite/useReciteSession', () => ({ useReciteSession: jest.fn() }));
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

const mulk: Chapter = {
  id: 67,
  nameSimple: 'Al-Mulk',
  nameArabic: 'الملك',
  translatedName: 'The Sovereignty',
  versesCount: 30,
  revelationPlace: 'makkah',
  firstPage: 562,
  bismillahPre: true,
};

const summary: HifzSummary = {
  memorized: 12,
  learning: 4,
  chapters: { 67: { key: 67, learning: 4, memorized: 12, lastReviewedAt: null } },
  juzs: {},
};
const dueItem = (verseKey: string): AyahProgress => ({
  verseKey,
  chapter: 67,
  juz: 29,
  status: 'memorized',
  nextReviewOn: '2026-11-09',
});
const target: TargetState = {
  target: { scope: 'juz', juz: 30, fromChapter: null, toChapter: null, weeklyPace: 10 },
  progress: { total: 564, memorized: 3, thisWeek: 10, paceStatus: 'on_pace' },
};

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const inSafeArea = (ui: React.ReactNode) => (
  <SafeAreaProvider initialMetrics={{ frame, insets }}>{ui}</SafeAreaProvider>
);

beforeEach(() => {
  (useIsFocused as jest.Mock).mockReturnValue(true);
  jest.clearAllMocks();
  (useMe as jest.Mock).mockReturnValue(query({ data: me }));
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useChapters as jest.Mock).mockReturnValue(query({ data: [mulk] }));
  (useJuzs as jest.Mock).mockReturnValue(query({ data: [{ number: 29, verseMapping: { 67: '1-30' } }] }));
  (useHifzSummary as jest.Mock).mockReturnValue(query({ data: summary }));
  (useHifzDue as jest.Mock).mockReturnValue(query({ data: [dueItem('67:1'), dueItem('67:2')] }));
  (useTarget as jest.Mock).mockReturnValue(query({ data: target }));
  (useVocabSummary as jest.Mock).mockReturnValue(
     query({ data: { mastered: 47, learning: 10, remaining: 943, total: 1000, due: 3, coverage: { mastered: 0.4, learning: 0.2 } } }),
  );
});


type Mod = { $type: string; params: unknown[] };
const refreshHandler = () => {
  const mods = (screen.getByTestId('swift-scroll').props.modifiers ?? []) as Mod[];
  return mods.find((m) => m.$type === 'refreshable')!.params[0] as () => Promise<void>;
};

describe('Learn in SwiftUI', () => {
  it('the Memorize tab is its own SwiftUI screen, without a Back button', async () => {
    await render(inSafeArea(<Memorize />));
    expect(screen.getByTestId('memorize-orbits')).toBeTruthy();
    expect(screen.queryByTestId('memorize-swift')).toBeNull();
    expect(screen.queryByTestId('learn-swift')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  });

  const vocabOf = (over: object) => ({
    mastered: 47, learning: 10, remaining: 943, total: 1000, due: 3, coverage: { mastered: 0.4, learning: 0.2 }, ...over,
  });
  const course = {
    version: 1,
    stages: [{ stage: 1, title: 'Foundations', description: '', coverageLabel: '25%' }],
    lessons: [
      { id: 'stage1-lesson-1', stage: 1, order: 1, title: 'Bismillah', arabicTitle: '', subtitle: '', estimatedMinutes: 3 },
      { id: 'stage1-lesson-2', stage: 1, order: 2, title: 'Praise', arabicTitle: '', subtitle: '', estimatedMinutes: 4 },
    ],
  };

  beforeEach(() => {
    (useQuranLessons as jest.Mock).mockReturnValue(query({ data: course }));
    (useQuranLessonProgress as jest.Mock).mockReturnValue(query({ data: { completedIds: [] } }));
  });

  it('shows the lesson path and the two tiles, and none of the old practice rows', async () => {
    await render(inSafeArea(<Learn />));
    expect(screen.getByTestId('learn-swift')).toBeTruthy();
    expect(screen.getByTestId('lit-page')).toBeTruthy();
    expect(screen.getByTestId('whole-path')).toBeTruthy();
    expect(screen.queryByText('Foundations')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${copy.learnWordsTile}`) }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/vocabulary');
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${copy.learnGrammarTile}`) }));
    expect(router.push).toHaveBeenLastCalledWith('/practice/grammar');
    // Word practice lives on the Words screen now; memorization has its own tab.
    expect(screen.queryByRole('button', { name: new RegExp(copy.wordPathTitle) })).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(copy.memorizeSectionLabel) })).toBeNull();
    expect(screen.queryByText(/Today's practice/)).toBeNull();
  });

  it('offers reviews only when words are due', async () => {
    const first = await render(inSafeArea(<Learn />));
    await fireEvent.press(
      screen.getByRole('button', { name: `${copy.reviewAndStrengthen}, ${copy.dueCount(3)}` }),
    );
    expect(router.push).toHaveBeenCalledWith('/practice/length?mode=review');
    await first.unmount();
    (useVocabSummary as jest.Mock).mockReturnValue(query({ data: vocabOf({ due: 0 }) }));
    await render(inSafeArea(<Learn />));
    expect(screen.queryByTestId('reviews-due')).toBeNull();
  });

  it('starts the next lesson from the learner’s progress', async () => {
    (useQuranLessonProgress as jest.Mock).mockReturnValue(query({ data: { completedIds: ['stage1-lesson-1'] } }));
    await render(inSafeArea(<Learn />));
    expect(screen.getByText(new RegExp(`^${copy.lessonNext}, `))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.startLesson }));
    expect(router.push).toHaveBeenCalledWith('/practice/lesson?id=stage1-lesson-2');
  });

  it('keeps the path when the vocabulary summary fails, with no reviews row', async () => {
    (useVocabSummary as jest.Mock).mockReturnValue(query({ error: new Error('Vocab unavailable') }));
    await render(inSafeArea(<Learn />));
    expect(screen.getByRole('button', { name: copy.startLesson })).toBeTruthy();
    expect(screen.queryByTestId('reviews-due')).toBeNull();
    expect(screen.queryByText('Vocab unavailable')).toBeNull();
  });

  it('shows a loading view while the lessons load, with the tiles already usable', async () => {
    (useQuranLessons as jest.Mock).mockReturnValue(query());
    await render(inSafeArea(<Learn />));
    expect(screen.getAllByRole('progressbar', { name: copy.grammarLoading }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: new RegExp(`^${copy.learnWordsTile}`) })).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.startLesson })).toBeNull();
  });

  it('says so and retries when the lessons fail', async () => {
    const lessons = { ...query({ error: new Error('Offline') }), isError: true };
    (useQuranLessons as jest.Mock).mockReturnValue(lessons);
    await render(inSafeArea(<Learn />));
    expect(screen.getByText(copy.learnNoLessons)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(lessons.refetch).toHaveBeenCalled();
  });

  it('shows one Try again when the profiles fail', async () => {
    const m = query({ error: new Error('Offline') });
    (useMe as jest.Mock).mockReturnValue(m);
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(inSafeArea(<Learn />));
    expect(screen.getByText('Offline')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(m.refetch).toHaveBeenCalled();
  });

  it('asks to add a profile when there is no learner', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(inSafeArea(<Learn />));
    expect(screen.getByText(copy.learnAddProfile)).toBeTruthy();
  });

  it('pull to refresh refetches vocabulary and resolves even when it rejects', async () => {
    const v = query({ data: vocabOf({}) });
    v.refetch.mockRejectedValue(new Error('offline'));
    (useVocabSummary as jest.Mock).mockReturnValue(v);
    await render(inSafeArea(<Learn />));
    await act(async () => {
      await expect(refreshHandler()()).resolves.toBeUndefined();
    });
    expect(v.refetch).toHaveBeenCalled();
  });
});
