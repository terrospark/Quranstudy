import { StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Learn from '../../app/(tabs)/learn';
import Fatihah from '../../app/practice/fatihah';
import LearnPathRoute from '../../app/learn-path';
import { useGrammarCatalog, useGrammarProgress, type GrammarCatalog, type GrammarTopic } from '../../src/api/grammar';
import { useActiveLearnerId, useMe } from '../../src/api/queries';
import { useVocabSummary } from '../../src/api/vocab';
import type { Me } from '../../src/api/types';
import { copy } from '../../src/copy';
import { useAuth } from '../../src/state/auth';
import { useQuranLessonProgress, useQuranLessons } from '../../src/api/quranLessons';
import { useFatihahJourney, type JourneyAyahState } from '../../src/api/teacher';
import { useLessonProgress } from '../../src/features/teacher/lessonProgress';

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
  useVersesByPage: () => ({ data: jest.requireActual('../../src/test-utils/page1').page1Verses, isError: false }),
  useVerseByKey: (key: string) => {
    const v = jest.requireActual('../../src/test-utils/page1').page1Verses.find((x: { verseKey: string }) => x.verseKey === key);
    // QF translations carry footnote markup; the card must not show it.
    const text = key === '1:1' ? 'In the name of Allāh,<sup foot_note=312379>1</sup> the Entirely Merciful.' : '';
    return {
      data: v && { ...v, translations: text ? [{ id: 1, resourceId: 20, text }] : [] },
      isError: false,
    };
  },
}));
jest.mock('../../src/features/reader/qcfFont', () => ({
  ...jest.requireActual('../../src/features/reader/qcfFont'),
  useQcfPageFont: () => 'QCF_P001',
  useHoldForQcfFont: () => false,
  getQcfFontStatus: () => 'loaded',
  subscribeQcfFont: () => () => undefined,
  ensureQcfFont: async () => true,
}));
jest.mock('../../src/api/teacher', () => ({
  ...jest.requireActual('../../src/api/teacher'),
  useFatihahJourney: jest.fn(),
  useTeacherFeed: jest.fn(() => ({ data: { slate: null } })),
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
  useQuranLessons: jest.fn(),
  useQuranLessonProgress: jest.fn(),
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
  (useFatihahJourney as jest.Mock).mockReturnValue(query({ data: journeyAt(2) }));
  useLessonProgress.setState({ checkpoints: {}, readBacks: {} });
});

/** A journey with `done` ayat understood; the next is current, the rest later. */
function journeyAt(done: number) {
  const keys = ['1:1', '1:2', '1:3', '1:4', '1:5', '1:6', '1:7'];
  const ayahs = keys.map((verseKey, i) => ({
    verseKey,
    state: (i < done ? 'done' : i === done ? 'current' : 'later') as JourneyAyahState,
    completedAt: i < done ? '2026-12-11T10:00:00Z' : null,
  }));
  return { surah: 1, ayahs, current: done < 7 ? keys[done] : null };
}

describe('The Learn tab', () => {
  it('keeps Review and the Words door, and shows the Arabic Ladder in place of the Grammar tile', async () => {
    await render(inSafeArea(<Learn />));
    expect(screen.getByText(copy.dueCount(3))).toBeTruthy();
    expect(screen.getByText(copy.learnWordsTile)).toBeTruthy();
    expect(screen.queryByText(copy.learnGrammarTile)).toBeNull();
    expect(screen.getByTestId('ladder-home')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('route-next'));
    expect(router.push).toHaveBeenCalledWith('/practice/grammar-chapter?wp=g-01');
    await fireEvent.press(screen.getByTestId('ladder-level-head-1'));
    expect(router.push).toHaveBeenCalledWith('/practice/grammar');
  });

  it('has a short card that opens the page of Al-Fātiḥah, not the page itself', async () => {
    await render(inSafeArea(<Learn />));
    expect(screen.queryByTestId('dyed-page')).toBeNull();
    await fireEvent.press(screen.getByTestId('fatihah-card'));
    expect(router.push).toHaveBeenCalledWith('/practice/fatihah');
  });

  it('asks an account with no learner to add a profile', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(inSafeArea(<Learn />));
    expect(screen.getByText(copy.learnAddProfile)).toBeTruthy();
  });
});

describe('Al-Fātiḥah on its own screen, dyed ayah by ayah', () => {
  it('shows the real first page of the Mushaf, the seven knots and the next ayah, with no old course', async () => {
    await render(inSafeArea(<Fatihah />));
    expect(screen.getByText(copy.learnFatihahTitle)).toBeTruthy();
    expect(screen.getByTestId('dyed-page')).toBeTruthy();
    // Every word of the page is drawn from the Quran Foundation glyphs, in the page's ink.
    expect(screen.getByTestId('dyed-ink-1:1:1')).toBeTruthy();
    expect(screen.getByTestId('dyed-ink-1:7:9')).toBeTruthy();
    // Lit as the old page was: an understood ayah in full ink, the next in gold, later ones faint.
    const colour = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style).color;
    expect(new Set([colour('dyed-ink-1:1:1'), colour('dyed-ink-1:3:1'), colour('dyed-ink-1:7:9')]).size).toBe(3);
    expect(screen.getByText(copy.fatihahKnots(2))).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.fatihahAyahLabel(1, copy.fatihahStateDone).replace(/\.\s*$/, '') })).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.fatihahAyahLabel(3, copy.fatihahStateCurrent).replace(/\.\s*$/, '') })).toBeTruthy();
    expect(screen.getByText(copy.fatihahAyahOf(3))).toBeTruthy();
    expect(screen.queryByTestId('lit-page')).toBeNull();
    expect(screen.queryByText('Foundations')).toBeNull();
  });

  it('opens the current ayah with the Malam, and says Continue once it is under way', async () => {
    const view = await render(inSafeArea(<Fatihah />));
    await fireEvent.press(screen.getByRole('button', { name: copy.fatihahSit }));
    expect(router.push).toHaveBeenCalledWith('/practice/teacher-session?verseKey=1:3');
    await act(async () => {
      useLessonProgress.setState({
        checkpoints: { 'l1:1:3': { signature: 's', beat: 'drill', drillIdx: 1, results: [], malamIdx: 0, savedAt: Date.now() } },
      } as never);
    });
    await view.rerender(inSafeArea(<Fatihah />));
    expect(screen.getByRole('button', { name: copy.fatihahContinue })).toBeTruthy();
  });

  it('shows a dyed ayah with its meaning and lets the Learner go over it again; a later ayah has no way in yet', async () => {
    await render(inSafeArea(<Fatihah />));
    await fireEvent.press(screen.getByTestId('knot-1:1'));
    expect(screen.getByText(copy.fatihahAyahOf(1))).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.fatihahRevisit })).toBeTruthy();
    expect(screen.getByTestId('dip-translation').props.children).toBe('In the name of Allāh, the Entirely Merciful.');
    await fireEvent.press(screen.getByTestId('knot-1:6'));
    expect(screen.getByText(copy.fatihahAyahOf(6))).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.fatihahSit })).toBeNull();
    expect(screen.queryByRole('button', { name: copy.fatihahRevisit })).toBeNull();
  });

  it('a tapped word shows its Quran Foundation meaning', async () => {
    await render(inSafeArea(<Fatihah />));
    await fireEvent.press(screen.getByTestId('dyed-word-1:1:1'));
    expect(screen.getByTestId('dyed-gloss').props.children).toBe(
      jest.requireActual('../../src/test-utils/page1').page1Verses[0].words[0].translation.text,
    );
  });

  it('after the seventh ayah offers Review and the next page, not a new lesson', async () => {
    (useFatihahJourney as jest.Mock).mockReturnValue(query({ data: journeyAt(7) }));
    await render(inSafeArea(<Fatihah />));
    expect(screen.getByTestId('dyed-cloth')).toBeTruthy();
    expect(screen.getByText(copy.fatihahKnots(7))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.fatihahReadOn }));
    expect(router.push).toHaveBeenCalledWith('/reader/2');
  });

  it('offers a retry when the journey fails to load', async () => {
    const refetch = jest.fn().mockResolvedValue(undefined);
    (useFatihahJourney as jest.Mock).mockReturnValue({ ...query({ error: new Error('x') }), isError: true, refetch });
    await render(inSafeArea(<Fatihah />));
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(refetch).toHaveBeenCalled();
  });

  it('asks an account with no learner to add a profile', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(inSafeArea(<Fatihah />));
    expect(screen.getByText(copy.learnAddProfile)).toBeTruthy();
  });

  it('shows a guest the same page undyed, with a way to sign up', async () => {
    useAuth.getState().set('out');
    await render(inSafeArea(<Fatihah />));
    expect(screen.getByTestId('dyed-page')).toBeTruthy();
    expect(screen.queryByTestId('ayah-knots')).toBeNull();
    expect(screen.queryByTestId('dye-1:1:1:word')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.fatihahGuestCta }));
    expect(router.push).toHaveBeenCalledWith('/sign-in');
    expect(useFatihahJourney).not.toHaveBeenCalled();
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
