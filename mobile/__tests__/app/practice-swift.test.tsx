import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useIsFocused } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PracticeSwift as Memorize } from '../../src/screens/practice/PracticeSwift';
import { useHifzDue, useTarget, type AyahProgress, type TargetState } from '../../src/api/hifz';
import { useActiveLearnerId, useChapters, useHifzSummary, useJuzs, useMe } from '../../src/api/queries';
import { useVocabSummary } from '../../src/api/vocab';
import type { Chapter, HifzSummary, Me } from '../../src/api/types';
import { copy } from '../../src/copy';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true), navigate: jest.fn() },
  useLocalSearchParams: jest.fn(),
  useIsFocused: jest.fn(() => true),
}));
jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useHifzSummary: jest.fn(),
  useJuzs: jest.fn(),
  useMe: jest.fn(),
}));
jest.mock('../../src/api/hifz', () => ({
  ...jest.requireActual('../../src/api/hifz'),
  useHifzDue: jest.fn(),
  useTarget: jest.fn(),
}));
jest.mock('../../src/api/vocab', () => ({
  ...jest.requireActual('../../src/api/vocab'),
  useVocabSummary: jest.fn(),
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

describe('Practice in SwiftUI', () => {
  const vocabOf = (over: object) => ({
    mastered: 47, learning: 10, remaining: 943, total: 1000, due: 3, coverage: { mastered: 0.4, learning: 0.2 }, ...over,
  });

  it('shows the stats, the rows, and routes each row', async () => {
    await render(inSafeArea(<Memorize />));
    expect(screen.getByTestId('practice-swift')).toBeTruthy();
    expect(screen.getByText('4.70% · Qur’an covered')).toBeTruthy();
    const go = async (name: string, href: string) => {
      await fireEvent.press(screen.getByRole('button', { name: new RegExp(name) }));
      expect(router.push).toHaveBeenLastCalledWith(href);
    };
    await go(copy.quickMeaning, '/practice/length?mode=meaning');
    await go(copy.listenQuestions, '/practice/length?mode=audio');
    await go(copy.wordsBySurah, '/practice/surah');
    await go(copy.wordPathTitle, '/practice/word-path');
    await go(copy.memorizeSectionLabel, '/memorize');
    expect(screen.queryByText('Start review (2 due)')).toBeNull();
  });

  it('hero offers review when words are due', async () => {
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText(copy.nextUpReview(3))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.nextUpReviewCta }));
    expect(router.push).toHaveBeenCalledWith('/practice/length?mode=review');
  });

  it('hero continues the word path when nothing is due', async () => {
    (useVocabSummary as jest.Mock).mockReturnValue(query({ data: vocabOf({ due: 0 }) }));
    await render(inSafeArea(<Memorize />));
    await fireEvent.press(screen.getByRole('button', { name: copy.nextUpContinueCta }));
    expect(router.push).toHaveBeenCalledWith('/practice/word-path');
  });

  it('a brand-new learner sees the empty state, not a hero', async () => {
    (useVocabSummary as jest.Mock).mockReturnValue(
      query({ data: vocabOf({ mastered: 0, learning: 0, remaining: 1000, due: 0 }) }),
    );
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText(copy.practiceEmptyTitle)).toBeTruthy();
    expect(screen.queryByText(copy.nextUpLabel.toUpperCase())).toBeNull();
  });

  it('keeps the rows when the vocabulary summary fails', async () => {
    const v = query({ error: new Error('Vocab unavailable') });
    (useVocabSummary as jest.Mock).mockReturnValue(v);
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText('Vocab unavailable')).toBeTruthy();
    expect(screen.getByRole('button', { name: new RegExp(copy.wordPathTitle) })).toBeTruthy();
    expect(screen.queryByText(copy.nextUpLabel.toUpperCase())).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(v.refetch).toHaveBeenCalled();
  });

  it('shows a loading view and no hero while the summary loads', async () => {
    (useVocabSummary as jest.Mock).mockReturnValue(query());
    await render(inSafeArea(<Memorize />));
    expect(screen.getAllByRole('progressbar', { name: 'Loading' }).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(copy.nextUpLabel.toUpperCase())).toBeNull();
  });

  it('shows one Try again when the profiles fail', async () => {
    const m = query({ error: new Error('Offline') });
    (useMe as jest.Mock).mockReturnValue(m);
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText('Offline')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(m.refetch).toHaveBeenCalled();
  });

  it('asks to add a profile when there is no learner', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText('Add a profile in Family to track memorization.')).toBeTruthy();
  });

  it('pull to refresh refetches vocabulary and resolves even when it rejects', async () => {
    const v = query({ data: vocabOf({}) });
    v.refetch.mockRejectedValue(new Error('offline'));
    (useVocabSummary as jest.Mock).mockReturnValue(v);
    await render(inSafeArea(<Memorize />));
    await act(async () => {
      await expect(refreshHandler()()).resolves.toBeUndefined();
    });
    expect(v.refetch).toHaveBeenCalled();
  });
});
