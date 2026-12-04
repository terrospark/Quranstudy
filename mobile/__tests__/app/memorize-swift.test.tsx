import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router, useIsFocused } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Memorize from '../../app/memorize/index';
import { useHifzDue, useTarget, type AyahProgress, type TargetState } from '../../src/api/hifz';
import { useActiveLearnerId, useChapters, useHifzSummary, useJuzs, useMe } from '../../src/api/queries';
import { useVocabSummary } from '../../src/api/vocab';
import type { Chapter, HifzSummary, Me } from '../../src/api/types';
import { starLayout } from '../../src/features/memorize/sky';
import { copy } from '../../src/copy';
import { useInterfaceLanguage } from '../../src/i18n/store';
import { inMvp } from '../../src/features/mvp';
import { useRecitePassage, type RecitePassage } from '../../src/features/recite/useRecitePassage';
import { useReciteSession, type ReciteView } from '../../src/features/recite/useReciteSession';
import { MemorizeTabSwift } from '../../src/screens/practice/MemorizeTabSwift';

jest.mock('../../src/features/recite/useRecitePassage', () => ({ useRecitePassage: jest.fn() }));
jest.mock('../../src/features/recite/useReciteSession', () => ({ useReciteSession: jest.fn() }));
jest.mock('../../src/features/mvp', () => ({ inMvp: jest.fn() }));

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

describe('Memorize tab in SwiftUI', () => {
  const retry = jest.fn();
  beforeEach(() => {
    (inMvp as jest.Mock).mockReturnValue(true);
    (useRecitePassage as jest.Mock).mockReturnValue({ status: 'ready', passage, retry });
    (useReciteSession as jest.Mock).mockReturnValue(reciteView);
  });

  it('tells the session whether the tab is in front, so the microphone is let go', async () => {
    await render(inSafeArea(<MemorizeTabSwift />));
    expect(useReciteSession).toHaveBeenLastCalledWith(passage, true);
    (useIsFocused as jest.Mock).mockReturnValue(false);
    await render(inSafeArea(<MemorizeTabSwift />));
    expect(useReciteSession).toHaveBeenLastCalledWith(passage, false);
  });

  it('leads with reciting, then the two rows', async () => {
    await render(inSafeArea(<MemorizeTabSwift />));
    expect(screen.getByTestId('memorize-tab-swift')).toBeTruthy();
    const mods = (screen.getByTestId('swift-scroll').props.modifiers ?? []) as Mod[];
    expect(mods).toEqual(expect.arrayContaining([expect.objectContaining({ $type: 'navigationTitle', params: [copy.tabMemorize] })]));
    expect(screen.getByTestId('recite-card-swift')).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.reciteStart })).toBeTruthy();
    expect(screen.queryByTestId('quran-sky')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: `${copy.yourMemorizing}, ${copy.memorizeRowSubtitle}` }));
    expect(router.push).toHaveBeenLastCalledWith('/hifz');
    await fireEvent.press(screen.getByRole('button', { name: copy.reviewAndStrengthen }));
    expect(router.push).toHaveBeenLastCalledWith('/review');
  });

  it('shows Test yourself and opens /hifz-test', async () => {
    await render(inSafeArea(<MemorizeTabSwift />));
    await fireEvent.press(screen.getByRole('button', { name: `${copy.hifzTestTitle}, ${copy.hifzTestRowSubtitle}` }));
    expect(router.push).toHaveBeenLastCalledWith('/hifz-test');
  });

  it('shows Learn new ayat and Make a plan, and opens them', async () => {
    await render(inSafeArea(<MemorizeTabSwift />));
    await fireEvent.press(screen.getByRole('button', { name: copy.methodsTitle }));
    expect(router.push).toHaveBeenLastCalledWith('/memorize/method');
    await fireEvent.press(screen.getByRole('button', { name: copy.planMake }));
    expect(router.push).toHaveBeenLastCalledWith('/memorize/plan');
  });

  it('hides Learn new ayat when memorizationMethods is not in the MVP', async () => {
    (inMvp as jest.Mock).mockImplementation((feature: string) => feature !== 'memorizationMethods');
    await render(inSafeArea(<MemorizeTabSwift />));
    expect(screen.queryByRole('button', { name: copy.methodsTitle })).toBeNull();
    expect(screen.queryByRole('button', { name: copy.planMake })).toBeNull();
  });

  it('hides the Test yourself row when hifzTest is not in the MVP', async () => {
    (inMvp as jest.Mock).mockImplementation((feature: string) => feature !== 'hifzTest');
    await render(inSafeArea(<MemorizeTabSwift />));
    expect(screen.queryByRole('button', { name: `${copy.hifzTestTitle}, ${copy.hifzTestRowSubtitle}` })).toBeNull();
    expect(screen.getByRole('button', { name: copy.reviewAndStrengthen })).toBeTruthy();
  });

  it('waits while the passage loads and keeps the rows', async () => {
    (useRecitePassage as jest.Mock).mockReturnValue({ status: 'loading', passage: null, retry });
    await render(inSafeArea(<MemorizeTabSwift />));
    expect(screen.queryByTestId('recite-card-swift')).toBeNull();
    expect(screen.getByLabelText(copy.grammarLoading)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.reviewAndStrengthen })).toBeTruthy();
  });

  it('offers a retry when the passage fails', async () => {
    (useRecitePassage as jest.Mock).mockReturnValue({ status: 'error', passage: null, retry });
    await render(inSafeArea(<MemorizeTabSwift />));
    expect(screen.getByText(copy.errorMemorize)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('shows no card and asks the phone nothing when reciting is switched off', async () => {
    (inMvp as jest.Mock).mockReturnValue(false);
    await render(inSafeArea(<MemorizeTabSwift />));
    expect(screen.queryByTestId('recite-card-swift')).toBeNull();
    expect(useRecitePassage).not.toHaveBeenCalled();
    expect(useReciteSession).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: copy.reviewAndStrengthen })).toBeTruthy();
  });

  it('asks for a profile when there is no learner', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(inSafeArea(<MemorizeTabSwift />));
    expect(screen.getByText(copy.learnAddProfile)).toBeTruthy();
    expect(screen.queryByTestId('recite-card-swift')).toBeNull();
    expect(useReciteSession).not.toHaveBeenCalled();
  });

  it('shows one Try again when the profiles fail, and refreshes them on pull', async () => {
    const failed = query({ error: new Error('Offline') });
    (useMe as jest.Mock).mockReturnValue(failed);
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(inSafeArea(<MemorizeTabSwift />));
    expect(screen.getByText('Offline')).toBeTruthy();
    expect(screen.queryByText(copy.learnAddProfile)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(failed.refetch).toHaveBeenCalledTimes(1);
    await act(async () => {
      await refreshHandler()();
    });
    expect(failed.refetch).toHaveBeenCalledTimes(2);
  });
});

describe('Memorize in SwiftUI', () => {
  const targetText = (pace: string | null) =>
    `${copy.targetJuz(30)} · ${copy.ofAyat(3, 564)}${pace ? ` · ${pace}` : ''}`;

  it('is a SwiftUI screen titled Your memorizing, with what it holds underneath', async () => {
    await render(inSafeArea(<Memorize />));
    expect(screen.getByTestId('memorize-swift')).toBeTruthy();
    const mods = (screen.getByTestId('swift-scroll').props.modifiers ?? []) as Mod[];
    expect(mods).toEqual(
      expect.arrayContaining([expect.objectContaining({ $type: 'navigationTitle', params: [copy.yourMemorizing] })]),
    );
    expect(screen.getByText(copy.memorizeRowSubtitle)).toBeTruthy();
    expect(screen.getByText(copy.skyCaption)).toBeTruthy();
    expect(screen.queryByText(/6,236/)).toBeNull();
  });

  it('mounts the sky on the tab’s first focus, not before', async () => {
    (useIsFocused as jest.Mock).mockReturnValue(false);
    const { rerender } = await render(inSafeArea(<Memorize />));
    expect(screen.queryByTestId('quran-sky')).toBeNull();
    (useIsFocused as jest.Mock).mockReturnValue(true);
    await rerender(inSafeArea(<Memorize />));
    expect(screen.getByTestId('quran-sky')).toBeTruthy();
  });

  it('shows the two counts, the target line and starts a review', async () => {
    await render(inSafeArea(<Memorize />));
    expect(screen.getByLabelText(copy.tileAyat(copy.journeyMemorized, 12))).toBeTruthy();
    expect(screen.getByLabelText(copy.tileAyat(copy.journeyLearning, 4))).toBeTruthy();
    expect(screen.queryByText(copy.hifzDueToday)).toBeNull();
    expect(screen.getByText(copy.targetLabelTitle)).toBeTruthy();
    expect(screen.getByText(targetText(copy.journeyOnPace))).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: copy.targetProgress(copy.targetJuz(30)) })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.startReviewDue(2) }));
    expect(router.push).toHaveBeenCalledWith('/review');
  });

  it('says how far behind this week, and nothing about pace when there is none', async () => {
    (useTarget as jest.Mock).mockReturnValue(
      query({ data: { ...target, progress: { ...target.progress!, thisWeek: 4, paceStatus: 'behind' } } }),
    );
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText(targetText(copy.targetBehind(6)))).toBeTruthy();
  });

  it('leaves the pace out when the server gives none', async () => {
    (useTarget as jest.Mock).mockReturnValue(
      query({ data: { ...target, progress: { ...target.progress!, paceStatus: null } } }),
    );
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText(targetText(null))).toBeTruthy();
  });

  it('shows no review button and no filler when nothing is due', async () => {
    (useHifzDue as jest.Mock).mockReturnValue(query({ data: [] }));
    await render(inSafeArea(<Memorize />));
    expect(screen.queryByRole('button', { name: /\(\d+/ })).toBeNull();
    expect(screen.queryByText(copy.reviewEmptyTitle)).toBeNull();
    expect(screen.queryByText(/undefined/)).toBeNull();
  });

  it('shows zero only when the server said zero', async () => {
    (useHifzSummary as jest.Mock).mockReturnValue(query({ data: { ...summary, memorized: 0, learning: 0 } }));
    await render(inSafeArea(<Memorize />));
    expect(screen.getByLabelText(copy.tileAyat(copy.journeyMemorized, 0))).toBeTruthy();
    expect(screen.getByLabelText(copy.tileAyat(copy.journeyLearning, 0))).toBeTruthy();
  });

  it('opens the target sheet when there is no target', async () => {
    (useTarget as jest.Mock).mockReturnValue(query({ data: { target: null, progress: null } }));
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText(copy.setTargetBody)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.setTarget }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/family/target', params: { id: 'l1' } });
  });

  it('opens a surah from its star', async () => {
    await render(inSafeArea(<Memorize />));
    const sky = screen.getByTestId('quran-sky');
    await act(async () => fireEvent(sky, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 350, height: 350 } } }));
    const s = starLayout()[66];
    await fireEvent.press(sky, { nativeEvent: { locationX: s.x * 350, locationY: s.y * 350 } });
    expect(router.push).toHaveBeenCalledWith('/memorize/surah/67');
  });

  it('keeps the rest of the screen when the summary fails', async () => {
    const s = query({ error: new Error('Summary unavailable') });
    (useHifzSummary as jest.Mock).mockReturnValue(s);
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText(copy.errorMemorize)).toBeTruthy();
    expect(screen.getByText(targetText(copy.journeyOnPace))).toBeTruthy();
    expect(screen.getByTestId('quran-sky')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: copy.retry })).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(s.refetch).toHaveBeenCalled();
  });

  it('keeps the rest of the screen when the target fails', async () => {
    const t = query({ error: new Error('Target unavailable') });
    (useTarget as jest.Mock).mockReturnValue(t);
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText(copy.errorMemorize)).toBeTruthy();
    expect(screen.getByRole('button', { name: copy.startReviewDue(2) })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(t.refetch).toHaveBeenCalled();
  });

  it('keeps the rest of the screen when the due list fails', async () => {
    const d = query({ error: new Error('Due unavailable') });
    (useHifzDue as jest.Mock).mockReturnValue(d);
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText(copy.errorReview)).toBeTruthy();
    expect(screen.getByLabelText(copy.tileAyat(copy.journeyMemorized, 12))).toBeTruthy();
    expect(screen.queryByRole('button', { name: /\(\d+/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(d.refetch).toHaveBeenCalled();
  });

  it('shows loading views, not a blank screen, while data loads', async () => {
    (useHifzSummary as jest.Mock).mockReturnValue(query());
    (useHifzDue as jest.Mock).mockReturnValue(query());
    (useTarget as jest.Mock).mockReturnValue(query());
    await render(inSafeArea(<Memorize />));
    expect(screen.getAllByRole('progressbar', { name: copy.grammarLoading })).toHaveLength(3);
    expect(screen.getByTestId('quran-sky')).toBeTruthy();
  });

  it('shows one Try again when the profiles fail, and no learner hint', async () => {
    const m = query({ error: new Error('Offline') });
    (useMe as jest.Mock).mockReturnValue(m);
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText('Offline')).toBeTruthy();
    expect(screen.queryByText(copy.learnAddProfile)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(m.refetch).toHaveBeenCalled();
  });

  it('asks to add a profile when there is no learner', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(inSafeArea(<Memorize />));
    expect(screen.getByText(copy.learnAddProfile)).toBeTruthy();
    expect(screen.queryByTestId('quran-sky')).toBeNull();
  });

  it('goes back, or to the Memorize tab when nothing is behind it', async () => {
    await render(inSafeArea(<Memorize />));
    await fireEvent.press(screen.getByRole('button', { name: copy.readerBack }));
    expect(router.back).toHaveBeenCalledTimes(1);
    (router.canGoBack as jest.Mock).mockReturnValue(false);
    await fireEvent.press(screen.getByRole('button', { name: copy.readerBack }));
    expect(router.replace).toHaveBeenCalledWith('/memorize');
  });

  it('has no English left when the app is in Hausa', async () => {
    useInterfaceLanguage.setState({ account: 'ha' });
    try {
      await render(inSafeArea(<Memorize />));
      expect(screen.queryByText(/Memorized|Learning|Target|Start review|Each star|surahs shine|On pace|Back/)).toBeNull();
      expect(screen.queryByLabelText(/: \d+ ayat$|Loading|Ayat memorized/)).toBeNull();
    } finally {
      useInterfaceLanguage.setState({ account: null });
    }
  });

  it('pull to refresh refetches the learner data and resolves even when one refetch rejects', async () => {
    const s = query({ data: summary });
    s.refetch.mockRejectedValue(new Error('offline'));
    const d = query({ data: [] });
    const t = query({ data: target });
    (useHifzSummary as jest.Mock).mockReturnValue(s);
    (useHifzDue as jest.Mock).mockReturnValue(d);
    (useTarget as jest.Mock).mockReturnValue(t);
    await render(inSafeArea(<Memorize />));
    await act(async () => {
      await expect(refreshHandler()()).resolves.toBeUndefined();
    });
    for (const q of [s, d, t]) expect(q.refetch).toHaveBeenCalled();
  });
});
