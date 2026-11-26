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

describe('Practice tab', () => {
  it('shows the vocabulary header, the practice rows, and the Memorize section', async () => {
    await render(inSafeArea(<Memorize />));
    expect(screen.getByRole('header', { name: 'Practice' })).toBeTruthy();
    expect(screen.getByText('4.70% · Qur’an covered')).toBeTruthy();
    expect(screen.getByText('47 mastered · 10 learning · 943 remaining')).toBeTruthy();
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
    expect(screen.getByText('Memorize')).toBeTruthy();
  });

  it('mounts the sky on the tab’s first focus, not before', async () => {
    (useIsFocused as jest.Mock).mockReturnValue(false);
    const { rerender } = await render(inSafeArea(<Memorize />));
    expect(screen.queryByTestId('quran-sky')).toBeNull();
    (useIsFocused as jest.Mock).mockReturnValue(true);
    await rerender(inSafeArea(<Memorize />));
    expect(screen.getByTestId('quran-sky')).toBeTruthy();
  });

  it('shows the counts, the target line and starts a review', async () => {
    await render(inSafeArea(<Memorize />));
    expect(screen.getByRole('header', { name: 'Practice' })).toBeTruthy();
    expect(screen.getByLabelText('Memorized: 12 ayat')).toBeTruthy();
    expect(screen.getByLabelText('Learning: 4 ayat')).toBeTruthy();
    expect(screen.getByLabelText('Due today: 2 ayat')).toBeTruthy();
    expect(screen.getByText('Juz 30 · 3 / 564 ayat · On pace')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Start review (2 due)' }));
    expect(router.push).toHaveBeenCalledWith('/review');
  });

  it('disables the review button when nothing is due', async () => {
    (useHifzDue as jest.Mock).mockReturnValue(query({ data: [] }));
    await render(inSafeArea(<Memorize />));
    const button = screen.getByRole('button', { name: 'Nothing to review today' });
    expect(button.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(button);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('opens a surah from its star', async () => {
    await render(inSafeArea(<Memorize />));
    const sky = screen.getByTestId('quran-sky');
    await act(async () =>
      fireEvent(sky, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 350, height: 350 } } }),
    );
    const s = starLayout()[66];
    await fireEvent.press(sky, { nativeEvent: { locationX: s.x * 350, locationY: s.y * 350 } });
    expect(router.push).toHaveBeenCalledWith('/memorize/surah/67');
  });

  it('keeps the rest of the screen when the summary fails', async () => {
    (useHifzSummary as jest.Mock).mockReturnValue(query({ error: new Error('Summary unavailable') }));
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText(copy.errorMemorize)).toBeTruthy();
    expect(screen.getByLabelText('Due today: 2 ayat')).toBeTruthy();
    expect(screen.getByText('Juz 30 · 3 / 564 ayat · On pace')).toBeTruthy();
    expect(screen.getByTestId('quran-sky')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(1);
  });

  it('keeps the rest of the screen when the due list fails', async () => {
    (useHifzDue as jest.Mock).mockReturnValue(query({ error: new Error('Due unavailable') }));
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText(copy.errorReview)).toBeTruthy();
    expect(screen.getByLabelText('Memorized: 12 ayat')).toBeTruthy();
    expect(screen.getByText('Juz 30 · 3 / 564 ayat · On pace')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Start review/ })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(1);
  });

  it('keeps the rest of the screen when the target fails', async () => {
    const t = query({ error: new Error('Target unavailable') });
    (useTarget as jest.Mock).mockReturnValue(t);
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText(copy.errorMemorize)).toBeTruthy();
    expect(screen.getByLabelText('Memorized: 12 ayat')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start review (2 due)' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(t.refetch).toHaveBeenCalled();
  });

  it('shows loading placeholders, not a blank screen, while data loads', async () => {
    (useHifzSummary as jest.Mock).mockReturnValue(query());
    (useHifzDue as jest.Mock).mockReturnValue(query());
    (useTarget as jest.Mock).mockReturnValue(query());
    await render(inSafeArea(<Memorize />));
    // Memorized and Learning, Due today, the target card and the review button.
    expect(screen.getAllByLabelText('Loading')).toHaveLength(5);
    expect(screen.getByTestId('quran-sky')).toBeTruthy();
  });

  it('shows an error with retry when the profiles fail', async () => {
    const m = query({ error: new Error('Offline') });
    (useMe as jest.Mock).mockReturnValue(m);
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    (useHifzSummary as jest.Mock).mockReturnValue(query());
    (useHifzDue as jest.Mock).mockReturnValue(query());
    (useTarget as jest.Mock).mockReturnValue(query());
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText('Offline')).toBeTruthy();
    expect(screen.queryAllByLabelText('Loading')).toHaveLength(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(m.refetch).toHaveBeenCalled();
  });

  it('keeps the cached screen when a profiles refetch fails', async () => {
    (useMe as jest.Mock).mockReturnValue(query({ data: me, error: new Error('Offline') }));
    await render(inSafeArea(<Memorize />));
    expect(screen.queryByText('Offline')).toBeNull();
    expect(screen.getByLabelText('Memorized: 12 ayat')).toBeTruthy();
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
