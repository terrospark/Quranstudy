import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Memorize from '../../app/(tabs)/memorize';
import SurahPage from '../../app/memorize/surah/[id]';
import { MemorizeWorkspaceNative } from '../../src/screens/practice/MemorizeWorkspaceNative';
import { useHifz, useHifzDue, useSetAyahStatus, useTarget, type AyahProgress, type TargetState } from '../../src/api/hifz';
import { useActiveLearnerId, useChapters, useHifzSummary, useJuzs, useMe } from '../../src/api/queries';
import { useVocabSummary } from '../../src/api/vocab';
import type { Chapter, HifzSummary, Me } from '../../src/api/types';
import { copy } from '../../src/copy';
import { inMvp } from '../../src/features/mvp';
import { useRecitePassage, type RecitePassage } from '../../src/features/recite/useRecitePassage';
import { useReciteSession, type ReciteView } from '../../src/features/recite/useReciteSession';
import { useAuth } from '../../src/state/auth';
import { useInterfaceLanguage } from '../../src/i18n/store';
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
jest.mock('../../src/features/recite/useRecitePassage', () => ({ useRecitePassage: jest.fn() }));
jest.mock('../../src/features/recite/useReciteSession', () => ({ useReciteSession: jest.fn() }));
jest.mock('../../src/features/mvp', () => ({ inMvp: jest.fn() }));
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

const passage: RecitePassage = {
  chapter: 1,
  surahName: 'Al-Fatihah',
  from: 1,
  to: 1,
  ayat: [{ verseKey: '1:1', number: 1, words: [{ text: 'بِسْمِ', key: '1:1:1', audioUrl: null }] }],
};
const reciteView: ReciteView = {
  support: 'ready',
  listening: false,
  words: [{ key: '1:1:1', text: 'بِسْمِ', ayah: 1, state: 'current' }],
  said: 0,
  total: 1,
  helped: 0,
  complete: false,
  toggle: jest.fn(),
  peek: jest.fn(),
  restart: jest.fn(),
  download: jest.fn(),
};

beforeEach(() => {
  (useIsFocused as jest.Mock).mockReturnValue(true);
  jest.clearAllMocks();
  useAuth.setState({ state: 'in' });
  (inMvp as jest.Mock).mockImplementation(() => true);
  (useRecitePassage as jest.Mock).mockReturnValue({ status: 'ready', passage, retry: jest.fn() });
  (useReciteSession as jest.Mock).mockReturnValue(reciteView);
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

describe('Memorize workspace pushed above the tabs', () => {
  it('leaves no gap for the tab bar', async () => {
    await render(inSafeArea(<MemorizeWorkspaceNative />));
    const scroll = screen.getByTestId('large-title-scroll');
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle).paddingBottom).toBe(24);
  });
});

describe('Memorize tab', () => {
  it('leads with the recite card, then the two rows', async () => {
    await render(inSafeArea(<Memorize />));
    expect(screen.getByRole('header', { name: copy.tabMemorize })).toBeTruthy();
    expect(screen.getByTestId('recite-card')).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.reciteStart })).toBeTruthy();
    expect(screen.getByRole('button', { name: `${copy.yourMemorizing}, ${copy.memorizeRowSubtitle}` })).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.reviewAndStrengthen })).toBeTruthy();
    expect(screen.queryByTestId('quran-sky')).toBeNull();
  });

  it('shows Test yourself and opens /hifz-test', async () => {
    await render(inSafeArea(<Memorize />));
    await fireEvent.press(screen.getByRole('button', { name: `${copy.hifzTestTitle}, ${copy.hifzTestRowSubtitle}` }));
    expect(router.push).toHaveBeenLastCalledWith('/hifz-test');
  });

  it('shows Learn new ayat and Make a plan, and opens them', async () => {
    await render(inSafeArea(<Memorize />));
    await fireEvent.press(screen.getByRole('button', { name: copy.methodsTitle }));
    expect(router.push).toHaveBeenLastCalledWith('/memorize/method');
    await fireEvent.press(screen.getByRole('button', { name: copy.planMake }));
    expect(router.push).toHaveBeenLastCalledWith('/memorize/plan');
  });

  it('hides Learn new ayat when memorizationMethods is not in the MVP', async () => {
    (inMvp as jest.Mock).mockImplementation((feature: string) => feature !== 'memorizationMethods');
    await render(inSafeArea(<Memorize />));
    expect(screen.queryByRole('button', { name: copy.methodsTitle })).toBeNull();
    expect(screen.queryByRole('button', { name: copy.planMake })).toBeNull();
  });

  it('hides the Test yourself row when hifzTest is not in the MVP', async () => {
    (inMvp as jest.Mock).mockImplementation((feature: string) => feature !== 'hifzTest');
    await render(inSafeArea(<Memorize />));
    expect(screen.queryByRole('button', { name: `${copy.hifzTestTitle}, ${copy.hifzTestRowSubtitle}` })).toBeNull();
    expect(screen.getByRole('button', { name: copy.reviewAndStrengthen })).toBeTruthy();
  });

  it('puts the two rows above the passage, as the prototype does', async () => {
    await render(inSafeArea(<Memorize />));
    // Tree order is reading order: everything before the recite card is drawn above it.
    const order: string[] = [];
    const walk = (n: unknown): void => {
      if (Array.isArray(n)) return n.forEach(walk);
      if (!n || typeof n !== 'object') return;
      const node = n as { props?: { testID?: string; accessibilityLabel?: string }; children?: unknown[] | null };
      if (node.props?.testID === 'recite-card') order.push('recite');
      if (node.props?.accessibilityLabel?.startsWith(copy.yourMemorizing)) order.push('rows');
      (node.children ?? []).forEach(walk);
    };
    walk(screen.toJSON());
    expect(order.indexOf('rows')).toBeGreaterThan(-1);
    expect(order.indexOf('rows')).toBeLessThan(order.indexOf('recite'));
  });

  it('opens Your memorizing and Review from the rows', async () => {
    await render(inSafeArea(<Memorize />));
    await fireEvent.press(screen.getByRole('button', { name: `${copy.yourMemorizing}, ${copy.memorizeRowSubtitle}` }));
    expect(router.push).toHaveBeenLastCalledWith('/hifz');
    await fireEvent.press(screen.getByRole('button', { name: copy.reviewAndStrengthen }));
    expect(router.push).toHaveBeenLastCalledWith('/review');
  });

  it('hands the chosen passage to the session', async () => {
    await render(inSafeArea(<Memorize />));
    expect(useReciteSession).toHaveBeenLastCalledWith(passage, true);
    expect(screen.getByRole('header', { name: 'Al-Fatihah · 1' })).toBeTruthy();
  });

  it('tells the session when the tab is not in front, so the microphone is let go', async () => {
    (useIsFocused as jest.Mock).mockReturnValue(false);
    await render(inSafeArea(<Memorize />));
    expect(useReciteSession).toHaveBeenLastCalledWith(passage, false);
  });

  it('waits for the passage without a blank screen', async () => {
    (useRecitePassage as jest.Mock).mockReturnValue({ status: 'loading', passage: null, retry: jest.fn() });
    await render(inSafeArea(<Memorize />));
    expect(screen.getByLabelText(copy.grammarLoading)).toBeTruthy();
    expect(screen.queryByTestId('recite-card')).toBeNull();
    expect(screen.getByRole('button', { name: copy.reviewAndStrengthen })).toBeTruthy();
  });

  it('offers a retry when the passage cannot load, and keeps the rows', async () => {
    const retry = jest.fn();
    (useRecitePassage as jest.Mock).mockReturnValue({ status: 'error', passage: null, retry });
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText(copy.errorMemorize)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: copy.reviewAndStrengthen })).toBeTruthy();
  });

  it('has no card and starts nothing when reciting is switched off', async () => {
    (inMvp as jest.Mock).mockImplementation((f: string) => f !== 'recite');
    await render(inSafeArea(<Memorize />));
    expect(screen.queryByTestId('recite-card')).toBeNull();
    expect(useReciteSession).not.toHaveBeenCalled();
    expect(useRecitePassage).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: copy.reviewAndStrengthen })).toBeTruthy();
  });

  it('shows the profile hint, not the card, without a learner', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText(copy.learnAddProfile)).toBeTruthy();
    expect(screen.queryByTestId('recite-card')).toBeNull();
  });

  it('offers one retry when profiles fail to load', async () => {
    const m = query<Me>({ error: new Error('Offline') });
    (useMe as jest.Mock).mockReturnValue(m);
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText('Offline')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(m.refetch).toHaveBeenCalledTimes(1);
  });

  it('still shows a guest the guest screen', async () => {
    useAuth.setState({ state: 'out' });
    await render(inSafeArea(<Memorize />));
    expect(screen.queryByTestId('recite-card')).toBeNull();
    expect(useReciteSession).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: copy.tabMemorize })).toBeTruthy();
  });
});

describe('Your memorizing', () => {
  const open = () => render(inSafeArea(<MemorizeWorkspaceNative />));
  const memorized = () => copy.tileAyat(copy.journeyMemorized, 12);
  const learning = () => copy.tileAyat(copy.journeyLearning, 4);
  const targetText = () => `${copy.targetJuz(30)} · ${copy.ofAyat(3, 564)}`;

  it('is titled and says what it holds, with no lessons or word practice', async () => {
    await open();
    expect(screen.getByRole('header', { name: copy.yourMemorizing })).toBeTruthy();
    expect(screen.getByText(copy.memorizeRowSubtitle)).toBeTruthy();
    expect(screen.getByTestId('quran-sky')).toBeTruthy();
    expect(screen.getByText(copy.skyCaption)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Custom practice' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Words by surah' })).toBeNull();
    expect(screen.queryByRole('radio', { name: copy.learnGrammarTile })).toBeNull();
  });

  it('mounts the sky on the first focus, not before', async () => {
    (useIsFocused as jest.Mock).mockReturnValue(false);
    const { rerender } = await open();
    expect(screen.queryByTestId('quran-sky')).toBeNull();
    (useIsFocused as jest.Mock).mockReturnValue(true);
    await rerender(inSafeArea(<MemorizeWorkspaceNative />));
    expect(screen.getByTestId('quran-sky')).toBeTruthy();
  });

  it('shows the two counts, the target with its pace, and starts a review', async () => {
    await open();
    expect(screen.getByLabelText(memorized())).toBeTruthy();
    expect(screen.getByLabelText(learning())).toBeTruthy();
    expect(screen.queryByText(copy.hifzDueToday)).toBeNull();
    expect(screen.getByText(copy.targetLabelTitle)).toBeTruthy();
    expect(screen.getByText(`${targetText()} · ${copy.journeyOnPace}`)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.startReviewDue(2) }));
    expect(router.push).toHaveBeenCalledWith('/review');
  });

  it('says how far behind the week is', async () => {
    (useTarget as jest.Mock).mockReturnValue(
      query({ data: { target: { ...target.target!, weeklyPace: 10 }, progress: { ...target.progress!, thisWeek: 4, paceStatus: 'behind' } } }),
    );
    await open();
    expect(screen.getByText(`${targetText()} · ${copy.targetBehind(6)}`)).toBeTruthy();
  });

  it('leaves the pace out when the server gives none', async () => {
    (useTarget as jest.Mock).mockReturnValue(
      query({ data: { target: { ...target.target!, weeklyPace: null }, progress: { ...target.progress!, paceStatus: null } } }),
    );
    await open();
    expect(screen.getByText(targetText())).toBeTruthy();
    expect(screen.queryByText(new RegExp(copy.journeyOnPace))).toBeNull();
  });

  it('offers to set a target and opens the target sheet for this learner', async () => {
    (useTarget as jest.Mock).mockReturnValue(query({ data: { target: null, progress: null } }));
    await open();
    expect(screen.getByText(copy.setTargetBody)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.setTarget }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/family/target', params: { id: 'l1' } });
  });

  it('shows no review button and no empty message when nothing is due', async () => {
    (useHifzDue as jest.Mock).mockReturnValue(query({ data: [] }));
    await open();
    expect(screen.queryByRole('button', { name: /Start review/ })).toBeNull();
    expect(screen.queryByText(copy.reviewEmptyTitle)).toBeNull();
    expect(screen.queryByText(/undefined/)).toBeNull();
  });

  it('shows a real zero when the server says zero', async () => {
    (useHifzSummary as jest.Mock).mockReturnValue(query({ data: { ...summary, memorized: 0, learning: 0 } }));
    await open();
    expect(screen.getByLabelText(copy.tileAyat(copy.journeyMemorized, 0))).toBeTruthy();
    expect(screen.getByLabelText(copy.tileAyat(copy.journeyLearning, 0))).toBeTruthy();
  });

  it('opens a surah from its star', async () => {
    await open();
    const sky = screen.getByTestId('quran-sky');
    await act(async () =>
      fireEvent(sky, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 350, height: 350 } } }),
    );
    const s = starLayout()[66];
    await fireEvent.press(sky, { nativeEvent: { locationX: s.x * 350, locationY: s.y * 350 } });
    expect(router.push).toHaveBeenCalledWith('/memorize/surah/67');
  });

  it('keeps the rest of the screen when the summary fails, with no tiles', async () => {
    const q = query({ error: new Error('Summary unavailable') });
    (useHifzSummary as jest.Mock).mockReturnValue(q);
    await open();
    expect(screen.getByText(copy.errorMemorize)).toBeTruthy();
    expect(screen.queryByLabelText(memorized())).toBeNull();
    expect(screen.getByText(`${targetText()} · ${copy.journeyOnPace}`)).toBeTruthy();
    expect(screen.getByTestId('quran-sky')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(q.refetch).toHaveBeenCalled();
  });

  it('offers a retry in the review button’s place when the due list fails', async () => {
    const q = query({ error: new Error('Due unavailable') });
    (useHifzDue as jest.Mock).mockReturnValue(q);
    await open();
    expect(screen.getByText(copy.errorReview)).toBeTruthy();
    expect(screen.getByLabelText(memorized())).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Start review/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(q.refetch).toHaveBeenCalled();
  });

  it('keeps the rest of the screen when the target fails', async () => {
    const t = query({ error: new Error('Target unavailable') });
    (useTarget as jest.Mock).mockReturnValue(t);
    await open();
    expect(screen.getByText(copy.errorMemorize)).toBeTruthy();
    expect(screen.getByLabelText(memorized())).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.startReviewDue(2) })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(t.refetch).toHaveBeenCalled();
  });

  it('shows loading placeholders, not zero tiles, while data loads', async () => {
    (useHifzSummary as jest.Mock).mockReturnValue(query());
    (useHifzDue as jest.Mock).mockReturnValue(query());
    (useTarget as jest.Mock).mockReturnValue(query());
    await open();
    // The tiles, the target card and the review button.
    expect(screen.getAllByLabelText(copy.grammarLoading)).toHaveLength(3);
    expect(screen.queryByLabelText(/Memorized/)).toBeNull();
    expect(screen.getByTestId('quran-sky')).toBeTruthy();
  });

  it('shows an error with retry when the profiles fail', async () => {
    const m = query({ error: new Error('Offline') });
    (useMe as jest.Mock).mockReturnValue(m);
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await open();
    expect(screen.getByText('Offline')).toBeTruthy();
    expect(screen.queryAllByLabelText(copy.grammarLoading)).toHaveLength(0);
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(m.refetch).toHaveBeenCalled();
  });

  it('keeps the cached screen when a profiles refetch fails', async () => {
    (useMe as jest.Mock).mockReturnValue(query({ data: me, error: new Error('Offline') }));
    await open();
    expect(screen.queryByText('Offline')).toBeNull();
    expect(screen.getByLabelText(memorized())).toBeTruthy();
  });

  it('asks for a profile when there is no learner', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await open();
    expect(screen.getByText(copy.learnAddProfile)).toBeTruthy();
    expect(screen.queryByTestId('quran-sky')).toBeNull();
  });

  it('goes back, and falls to the Memorize tab when nothing is behind it', async () => {
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    await open();
    await fireEvent.press(screen.getByRole('button', { name: copy.readerBack }));
    expect(router.replace).toHaveBeenCalledWith('/memorize');
  });

  it('has no English left when the app is in Hausa', async () => {
    useInterfaceLanguage.setState({ account: 'ha' });
    try {
      await open();
      expect(screen.getByRole('header', { name: copy.yourMemorizing })).toBeTruthy();
      expect(screen.queryByText(/Memorized|Learning|Target|Start review|Each star|surahs shine|On pace|Back/)).toBeNull();
      expect(screen.queryByLabelText(/: \d+ ayat$|Loading/)).toBeNull();
    } finally {
      useInterfaceLanguage.setState({ account: null });
    }
  });
});

describe('Surah page', () => {
  it('shows the surah grid', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: '67' });
    await render(inSafeArea(<SurahPage />));
    expect(screen.getByText('Al-Mulk')).toBeTruthy();
    expect(screen.getByLabelText(copy.ayahCell(30, copy.hifzStatus('new')))).toBeTruthy();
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
    expect(screen.queryAllByLabelText(copy.grammarLoading)).toHaveLength(0);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(m.refetch).toHaveBeenCalled();
  });

  it('explains the grid and closes with Done', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: '67' });
    (router.canGoBack as jest.Mock).mockReturnValue(true);
    await render(inSafeArea(<SurahPage />));
    expect(screen.getByText(copy.ayahGridHint)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.done }));
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('shows the surah number and a named loading state until the surah list arrives', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: '67' });
    (useChapters as jest.Mock).mockReturnValue(query());
    await render(inSafeArea(<SurahPage />));
    expect(screen.getByText(copy.surahNumber(67))).toBeTruthy();
    expect(screen.getByLabelText(copy.grammarLoading)).toBeTruthy();
  });

  it('has no English left in Hausa', async () => {
    useInterfaceLanguage.setState({ account: 'ha' });
    try {
      (useLocalSearchParams as jest.Mock).mockReturnValue({ id: '67' });
      await render(inSafeArea(<SurahPage />));
      expect(screen.queryByText(/Tap an ayah|Done|Loading/)).toBeNull();
      expect(screen.queryByLabelText(/^Ayah \d|Loading/)).toBeNull();
      expect(screen.getByLabelText(copy.ayahCell(30, copy.hifzStatus('new'))).props.accessibilityHint).not.toMatch(/Marks it/);
    } finally {
      useInterfaceLanguage.setState({ account: null });
    }
  });

  it('leaves for the Memorize tab on an invalid surah', async () => {
    (useLocalSearchParams as jest.Mock).mockReturnValue({ id: '115' });
    await render(inSafeArea(<SurahPage />));
    expect(router.replace).toHaveBeenCalledWith('/memorize');
  });
});
