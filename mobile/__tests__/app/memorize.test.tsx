import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Memorize from '../../app/(tabs)/memorize';
import SurahPage from '../../app/memorize/surah/[id]';
import { useHifz, useHifzDue, useSetAyahStatus, useTarget, type AyahProgress, type TargetState } from '../../src/api/hifz';
import { useActiveLearnerId, useChapters, useHifzSummary, useJuzs, useMe } from '../../src/api/queries';
import { useVocabSummary } from '../../src/api/vocab';
import type { Chapter, HifzSummary, Me } from '../../src/api/types';
import { copy } from '../../src/copy';
import { starLayout } from '../../src/features/memorize/sky';

jest.mock('../../src/ui/swift/available', () => ({ swiftUIScreens: () => false }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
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
  useHifz: jest.fn(),
  useHifzDue: jest.fn(),
  useSetAyahStatus: jest.fn(),
  useTarget: jest.fn(),
}));
jest.mock('../../src/api/vocab', () => ({
  ...jest.requireActual('../../src/api/vocab'),
  useVocabSummary: jest.fn(),
}));
jest.mock('../../src/api/habits', () => ({
  useHabitConsistency: jest.fn(() => ({ data: undefined, isLoading: false, error: null, refetch: jest.fn() })),
}));
jest.mock('../../src/api/reading', () => ({
  useReadingStats: jest.fn(() => ({ data: undefined, isLoading: false, error: null, refetch: jest.fn() })),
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
  (useHifz as jest.Mock).mockReturnValue(query({ data: [] }));
  (useSetAyahStatus as jest.Mock).mockReturnValue({ mutate: jest.fn() });
  (useVocabSummary as jest.Mock).mockReturnValue(
     query({ data: { mastered: 47, learning: 10, remaining: 943, total: 1000, due: 3, coverage: { mastered: 0.4, learning: 0.2 } } }),
  );
});

describe('Hifz tab', () => {
  it('shows the review callout, Khatm grid, weekly chart, and memorized surahs', async () => {
    await render(inSafeArea(<Memorize />));
    expect(screen.getByRole('header', { name: 'Hifz' })).toBeTruthy();
    expect(screen.getByTestId('due-review-banner')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start review, 2 ayahs due' })).toBeTruthy();
    expect(screen.getByTestId('khatm-grid')).toBeTruthy();
    expect(screen.getByTestId('weekly-review-chart')).toBeTruthy();
    expect(screen.getByTestId('memorized-surah-list')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Start review, 2 ayahs due' }));
    expect(router.push).toHaveBeenCalledWith('/review');
  });

  it('shows all caught up when no ayahs are due', async () => {
    (useHifzDue as jest.Mock).mockReturnValue(query({ data: [] }));
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText('All caught up')).toBeTruthy();
    expect(screen.getByText('No ayahs due for review today')).toBeTruthy();
  });

  it('shows an error with retry when the profiles fail', async () => {
    const m = query({ error: new Error('Offline') });
    (useMe as jest.Mock).mockReturnValue(m);
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText('Offline')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(m.refetch).toHaveBeenCalled();
  });

  it('keeps the cached screen when a profiles refetch fails', async () => {
    (useMe as jest.Mock).mockReturnValue(query({ data: me, error: new Error('Offline') }));
    await render(inSafeArea(<Memorize />));
    expect(screen.queryByText('Offline')).toBeNull();
    expect(screen.getByTestId('khatm-grid')).toBeTruthy();
  });
});

describe('Surah page', () => {
  it('shows the surah grid', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: '67' });
    await render(inSafeArea(<SurahPage />));
    expect(screen.getByText('Al-Mulk')).toBeTruthy();
    expect(screen.getByLabelText('Ayah 30: new')).toBeTruthy();
  });

  it('shows its own error when the hifz list fails', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: '67' });
    const h = query({ error: new Error('Hifz unavailable') });
    (useHifz as jest.Mock).mockReturnValue(h);
    await render(inSafeArea(<SurahPage />));
    expect(screen.getByText('Al-Mulk')).toBeTruthy();
    expect(screen.getByText(copy.errorMemorize)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(h.refetch).toHaveBeenCalled();
  });

  it('shows an error with retry when the profiles fail', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: '67' });
    const m = query({ error: new Error('Offline') });
    (useMe as jest.Mock).mockReturnValue(m);
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    (useHifz as jest.Mock).mockReturnValue(query());
    await render(inSafeArea(<SurahPage />));
    expect(screen.getByText('Offline')).toBeTruthy();
    expect(screen.queryAllByLabelText('Loading')).toHaveLength(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(m.refetch).toHaveBeenCalled();
  });

  it('leaves for the Memorize tab on an invalid surah', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: '115' });
    await render(inSafeArea(<SurahPage />));
    expect(router.replace).toHaveBeenCalledWith('/memorize');
  });
});
