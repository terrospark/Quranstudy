import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Today from '../../app/(tabs)/today';
import { useFamilyWeek, useDailyPortionHistory } from '../../src/api/family';
import { useHifzDue } from '../../src/api/hifz';
import {
  useActiveLearnerId,
  useChapters,
  useHifzSummary,
  useJuzs,
  useMe,
  useReflection,
  useVerses,
  useDailyPortions,
} from '../../src/api/queries';
import type { Chapter, HifzSummary, Me, Reflection, Verse, DailyPortionState } from '../../src/api/types';
import { ApiError } from '../../src/api/errors';
import { localDate } from '../../src/api/queries';
import { useRootOfTheDay } from '../../src/api/roots';
import { usePlayer } from '../../src/audio/player';
import { haptics } from '../../src/haptics';
import { useLearner } from '../../src/state/learner';
import { useDailySession } from '../../src/state/dailySession';
import { useReaderPosition } from '../../src/state/readerPosition';

jest.mock('../../src/ui/swift/available', () => ({ swiftUIScreens: () => false }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useIsFocused: () => true,
}));
jest.mock('../../src/haptics', () => ({
  haptics: { complete: jest.fn(), refresh: jest.fn(), select: jest.fn(), success: jest.fn() },
}));
jest.mock('../../src/api/queries', () => ({
  ...jest.requireActual('../../src/api/queries'),
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useHifzSummary: jest.fn(),
  useJuzs: jest.fn(),
  useMe: jest.fn(),
  useReflection: jest.fn(),
  useVerses: jest.fn(),
  useDailyPortions: jest.fn(),
}));
jest.mock('../../src/api/family', () => ({
  useDailyPortionHistory: jest.fn(),
  useFamilyWeek: jest.fn(),
}));
jest.mock('../../src/api/roots', () => ({
  useRootOfTheDay: jest.fn(),
  isRootsUnavailable: (e: { code?: string } | null) => e?.code === 'roots_unavailable',
}));
jest.mock('../../src/api/hifz', () => ({ useHifzDue: jest.fn() }));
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

const learner = (id: string, name: string, kind: string) => ({
  id,
  kind,
  displayName: name,
  ageBand: kind === 'self' ? ('18_plus' as const) : ('under_13' as const),
  level: 'reads_fluently' as const,
  goal: 'daily_reading' as const,
  childMode: false,
  avatarKey: null,
});

const me: Me = {
  account: { id: 'a1', role: 'learner', displayName: 'Account name' },
  learners: [learner('l1', 'Aisha', 'self'), learner('l2', 'Yusuf', 'child')],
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
const baqarah: Chapter = { ...mulk, id: 2, nameSimple: 'Al-Baqarah', versesCount: 286 };

const keys = Array.from({ length: 10 }, (_, i) => `67:${i + 1}`);
const dailyPortion = (doneCount: number, completed = false): DailyPortionState => ({
  settings: { unit: 'ayahs', amount: 10, reminderTime: null, timezone: 'Africa/Lagos' },
  today: { date: '2026-11-09', amountDone: doneCount, completed },
  streak: { current: 5, longest: 9, graceAvailable: true, graceUsedOn: null },
  portion: {
    from: '67:1',
    to: '67:10',
    keys,
    total: 10,
    done: keys.slice(0, doneCount),
    remaining: 10 - doneCount,
  },
  portionError: null,
});
const noGoal: DailyPortionState = { ...dailyPortion(0), settings: null, portion: null };

const summary: HifzSummary = {
  memorized: 12,
  learning: 0,
  chapters: {},
  juzs: { 30: { key: 30, learning: 2, memorized: 12, lastReviewedAt: null } },
};

const reflection: Reflection = { from: '2:255', to: '2:255' };
const kursi: Verse = {
  id: 262,
  verseKey: '2:255',
  verseNumber: 255,
  textUthmani: 'ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ',
  pageNumber: 42,
  juzNumber: 3,
  words: [],
  translations: [{ resourceId: 20, text: 'Allah - there is no deity except Him<sup foot_note=1>1</sup>', resourceName: 'Saheeh International' }],
};

const days = (statuses: ('done' | 'grace' | 'missed')[]) =>
  statuses.map((status, i) => ({ date: `2026-11-0${i + 3}`, status }));

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const ui = (
  <SafeAreaProvider initialMetrics={{ frame, insets }}>
    <Today />
  </SafeAreaProvider>
);

const setDailyPortions = (byId: Record<string, DailyPortionState | undefined>) =>
  (useDailyPortions as jest.Mock).mockImplementation((ids: string[]) => ids.map((id) => query({ data: byId[id] })));

beforeEach(() => {
  jest.clearAllMocks();
  useReaderPosition.setState({ lastReaderPath: '/reader/67?verse=7' });
  useLearner.setState({ learnerId: null });
  (useMe as jest.Mock).mockReturnValue(query({ data: me }));
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  setDailyPortions({ l1: dailyPortion(4), l2: dailyPortion(7, true) });
  (useDailyPortionHistory as jest.Mock).mockReturnValue(
    query({ data: days(['done', 'done', 'grace', 'done', 'done', 'done', 'missed']) }),
  );
  (useFamilyWeek as jest.Mock).mockReturnValue({ data: { l1: 60, l2: 80 }, refetch: jest.fn() });
  (useHifzDue as jest.Mock).mockReturnValue(query({ data: [] }));
  (useHifzSummary as jest.Mock).mockReturnValue(query({ data: summary }));
  (useJuzs as jest.Mock).mockReturnValue(query({ data: [{ number: 30, verseMapping: { 78: '1-40', 79: '1-524' } }] }));
  (useReflection as jest.Mock).mockReturnValue(query({ data: reflection }));
  (useVerses as jest.Mock).mockReturnValue(query({ data: [kursi] }));
  (useChapters as jest.Mock).mockReturnValue(query({ data: [mulk, baqarah] }));
  (useRootOfTheDay as jest.Mock).mockReturnValue({ data: undefined, error: null, isPending: true, refetch: jest.fn() });
});

describe('Today: the family river', () => {
  it('titles the river by the time of day', async () => {
    jest.useFakeTimers({ now: new Date(2026, 10, 9, 21, 0), doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'] });
    try {
      await render(ui);
      expect(screen.getByText("Tonight's family flow")).toBeTruthy();
      expect(screen.getByText('After Isha · Monday')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('draws a stream per learner with the active one labelled "You"', async () => {
    await render(ui);
    expect(screen.getByRole('button', { name: 'You · Aisha, 4 of 10 ayat' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Yusuf, Joined the flow' })).toBeTruthy();
  });

  it('tapping another stream switches learner, stops the player, ticks select', async () => {
    const stop = jest.fn();
    usePlayer.setState({ chapter: 67, playing: true, stop });
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: 'Yusuf, Joined the flow' }));
    expect(stop).toHaveBeenCalled();
    expect(useLearner.getState().learnerId).toBe('l2');
    expect(haptics.select).toHaveBeenCalled();
  });

  it('tapping the active stream does nothing', async () => {
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: 'You · Aisha, 4 of 10 ayat' }));
    expect(haptics.select).not.toHaveBeenCalled();
    expect(useLearner.getState().learnerId).toBeNull();
  });

  it('a learner without a daily goal reads "No Daily Portion yet" and the card offers "Set a Daily Portion" to /family/[id]', async () => {
    setDailyPortions({ l1: noGoal, l2: dailyPortion(3) });
    await render(ui);
    expect(screen.getByRole('button', { name: 'You · Aisha, No Daily Portion yet' })).toBeTruthy();
    expect(screen.getAllByText('No Daily Portion yet').length).toBeGreaterThanOrEqual(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Set a Daily Portion' }));
    expect(router.push).toHaveBeenCalledWith('/family/l1');
  });

  it('shows "6 ayat until your stream joins" and Continue reading to the last reader position', async () => {
    await render(ui);
    expect(screen.getByText('6 ayat until your stream joins')).toBeTruthy();
    expect(screen.getByText('Al-Mulk, from ayah 7')).toBeTruthy();
    expect(screen.getByLabelText('4 of 10 ayat read')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Continue reading' }));
    expect(router.push).toHaveBeenCalledWith('/reader/67?verse=7');
  });

  it("continues at today's first unread ayah when there is no reader position", async () => {
    useReaderPosition.setState({ lastReaderPath: null });
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue reading' }));
    expect(router.push).toHaveBeenCalledWith('/reader/67?verse=5');
  });

  it('shows "Your stream joined the family flow" when complete', async () => {
    setDailyPortions({ l1: dailyPortion(3, true), l2: dailyPortion(3) });
    await render(ui);
    expect(screen.getByText('Your stream joined the family flow')).toBeTruthy();
    expect(screen.queryByText(/until your stream joins/)).toBeNull();
  });

  it('offers "Review N" when ayat are due', async () => {
    (useHifzDue as jest.Mock).mockReturnValue(query({ data: [{}, {}, {}] }));
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: 'Review 3' }));
    expect(router.push).toHaveBeenCalledWith('/review');
  });

  it('hides Review when nothing is due', async () => {
    await render(ui);
    expect(screen.queryByText(/^Review/)).toBeNull();
  });

  it('shows one retry, in the error card, when /me fails', async () => {
    const q = query<Me>({ error: new Error('Could not reach Jariya.') });
    (useMe as jest.Mock).mockReturnValue(q);
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(ui);
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    expect(screen.getAllByText('Try again')).toHaveLength(1);
    await fireEvent.press(screen.getByText('Try again'));
    expect(q.refetch).toHaveBeenCalled();
    expect(screen.queryByLabelText('Loading')).toBeNull();
  });

  it('week drops: full for done, outlined for rest days, dashed for today open', async () => {
    await render(ui);
    expect(useDailyPortionHistory).toHaveBeenCalledWith('l1', 7);
    expect(screen.getAllByTestId('drop-full')).toHaveLength(5);
    expect(screen.getAllByTestId('drop-rest')).toHaveLength(1);
    expect(screen.getAllByTestId('drop-open')).toHaveLength(1);
    expect(screen.getByText('The family flowed 140 ayat this week')).toBeTruthy();
  });

  it('shows an error card with retry when the active learner could not load', async () => {
    const failed = query<DailyPortionState>({ error: new Error('Could not reach Jariya.') });
    (useDailyPortions as jest.Mock).mockImplementation((ids: string[]) =>
      ids.map((id) => (id === 'l1' ? failed : query({ data: dailyPortion(3) }))),
    );
    await render(ui);
    await fireEvent.press(screen.getByText('Try again'));
    expect(failed.refetch).toHaveBeenCalled();
  });

  it('shows the memorized count of the busiest juz', async () => {
    await render(ui);
    expect(screen.getByText('12 / 564')).toBeTruthy();
  });

  it('shows the reflection ayah, its translation and reference', async () => {
    await render(ui);
    expect(screen.getByText('ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ')).toBeTruthy();
    expect(screen.getByText('“Allah - there is no deity except Him”')).toBeTruthy();
    expect(screen.getByText('Al-Baqarah 2:255 · Saheeh International')).toBeTruthy();
  });

  it('shows a shimmer while loading', async () => {
    (useDailyPortions as jest.Mock).mockImplementation((ids: string[]) => ids.map(() => query()));
    (useReflection as jest.Mock).mockReturnValue(query());
    await render(ui);
    expect(screen.getAllByLabelText('Loading').length).toBeGreaterThanOrEqual(2);
  });

  it('refetches every stream, the week (once), due, summary and reflection on pull to refresh', async () => {
    const w = [query({ data: dailyPortion(4) }), query({ data: dailyPortion(2) })];
    (useDailyPortions as jest.Mock).mockReturnValue(w);
    const h = query({ data: days(['done', 'done', 'done', 'done', 'done', 'done', 'missed']) });
    (useDailyPortionHistory as jest.Mock).mockReturnValue(h);
    const s = query({ data: summary });
    const r = query({ data: reflection });
    const d = query({ data: [] });
    (useHifzSummary as jest.Mock).mockReturnValue(s);
    (useReflection as jest.Mock).mockReturnValue(r);
    (useHifzDue as jest.Mock).mockReturnValue(d);
    const week = { data: { l1: 1 }, refetch: jest.fn().mockResolvedValue(undefined) };
    (useFamilyWeek as jest.Mock).mockReturnValue(week);
    await render(ui);
    const control = screen.getByTestId('large-title-scroll').props.refreshControl;
    await act(async () => {
      await control.props.onRefresh();
    });
    expect(haptics.refresh).toHaveBeenCalled();
    for (const q of [...w, s, r, d]) expect(q.refetch).toHaveBeenCalled();
    // The week refetches the same 7-day history key; the drops are not fetched twice.
    expect(week.refetch).toHaveBeenCalledTimes(1);
    expect(h.refetch).not.toHaveBeenCalled();
  });
});


describe('Today: root of the day', () => {
  const root = {
    letters: 'حمد',
    meaning: ['praise', 'praised'],
    words: [
      { location: '1:2:1', gloss: 'All praises' },
      { location: '11:73:5', gloss: 'Praiseworthy' },
      { location: '17:79:4', gloss: 'Maqam Mahmud' },
    ],
  };
  const ready = (data: object | undefined, error: Error | null = null) =>
    (useRootOfTheDay as jest.Mock).mockReturnValue({ data, error, isPending: !data && !error, refetch: jest.fn() });

  it('shows the root of the day with its letters, meaning and three words', async () => {
    ready(root);
    await render(ui);
    expect(screen.getByText('Root of the day')).toBeTruthy();
    expect(screen.getByText('ح م د')).toBeTruthy();
    expect(screen.getByText('praise · praised')).toBeTruthy();
    expect(screen.getByText('All praises · Praiseworthy · Maqam Mahmud')).toBeTruthy();
  });

  it('asks for a root from the surah the reader was last in, for today', async () => {
    ready(root);
    await render(ui);
    expect(useRootOfTheDay).toHaveBeenCalledWith(67, localDate());
  });

  it('asks for any root when there is no saved reading place', async () => {
    useReaderPosition.setState({ lastReaderPath: null });
    ready(root);
    await render(ui);
    expect(useRootOfTheDay).toHaveBeenCalledWith(null, localDate());
  });

  it('opens the root page when tapped', async () => {
    ready(root);
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: /Root of the day/ }));
    expect(router.push).toHaveBeenCalledWith(`/root/${encodeURIComponent('حمد')}`);
  });

  it('is hidden when the request fails or roots are not available yet, with no Shimmer left behind', async () => {
    ready(undefined, new ApiError(0, 'offline', 'Offline'));
    await render(ui);
    expect(screen.queryByText('Root of the day')).toBeNull();
    expect(screen.queryByText('Offline')).toBeNull();
    expect(screen.queryByTestId('root-of-the-day-loading')).toBeNull();
    ready(undefined, new ApiError(503, 'roots_unavailable', 'x'));
    await render(ui);
    expect(screen.queryByText('Root of the day')).toBeNull();
    expect(screen.queryByTestId('root-of-the-day-loading')).toBeNull();
  });

  it('shows a Shimmer while loading, not a spinner', async () => {
    ready(undefined);
    await render(ui);
    expect(screen.getByTestId('root-of-the-day-loading')).toBeTruthy();
    expect(screen.queryByText('Root of the day')).toBeNull();
  });
});

describe('Today: the daily session button', () => {
  const todayKey = () => localDate();
  const sessionOf = (id: string) => useDailySession.getState().sessionFor(id, todayKey());
  const dueRow = { verseKey: '67:5' };
  const startSession = (kinds: ('read' | 'review' | 'root' | 'reflect')[]) =>
    useDailySession.getState().start('l1', todayKey(), kinds);

  beforeEach(() => {
    useDailySession.setState({ byLearner: {} });
    (useRootOfTheDay as jest.Mock).mockReturnValue({ data: undefined, error: null, isPending: true, refetch: jest.fn() });
  });

  it('starts a session and opens the reader at the first open ayah of the portion', async () => {
    (useHifzDue as jest.Mock).mockReturnValue(query({ data: [dueRow, dueRow] }));
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: "Start today's session" }));
    expect(sessionOf('l1')!.steps.map((x) => x.kind)).toEqual(['read', 'review', 'root', 'reflect']);
    expect(router.push).toHaveBeenCalledWith('/reader/67?verse=5');
  });

  it('leaves out the review when nothing is due', async () => {
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: "Start today's session" }));
    expect(sessionOf('l1')!.steps.map((x) => x.kind)).toEqual(['read', 'root', 'reflect']);
  });

  it('leaves out the root step when roots are not available yet', async () => {
    (useRootOfTheDay as jest.Mock).mockReturnValue({
      data: undefined,
      error: new ApiError(503, 'roots_unavailable', 'x'),
      isPending: false,
      refetch: jest.fn(),
    });
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: "Start today's session" }));
    expect(sessionOf('l1')!.steps.map((x) => x.kind)).toEqual(['read', 'reflect']);
  });

  it('shows Continue with the step number and opens the current step', async () => {
    startSession(['read', 'review', 'root', 'reflect']);
    useDailySession.getState().complete('l1', 'read');
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue session · step 2 of 4' }));
    expect(router.push).toHaveBeenCalledWith('/review');
    expect(sessionOf('l1')!.steps[0]!.state).toBe('done');
  });

  it('after leaving a step the session is still where it was', async () => {
    startSession(['read', 'root']);
    await render(ui);
    expect(screen.getByRole('button', { name: 'Continue session · step 1 of 2' })).toBeTruthy();
  });

  it('shows Session done and then reads from the Continue position', async () => {
    startSession(['read']);
    useDailySession.getState().complete('l1', 'read');
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: 'Session done ✓' }));
    expect(router.push).toHaveBeenCalledWith('/reader/67?verse=7');
  });

  it('follows the active learner', async () => {
    startSession(['read', 'root']);
    (useActiveLearnerId as jest.Mock).mockReturnValue('l2');
    await render(ui);
    expect(screen.getByRole('button', { name: "Start today's session" })).toBeTruthy();
  });

  it('a session from yesterday starts again', async () => {
    useDailySession.getState().start('l1', '2000-01-01', ['read']);
    await render(ui);
    expect(screen.getByRole('button', { name: "Start today's session" })).toBeTruthy();
  });

  it('waits until the portion is known, so reading starts in the right place', async () => {
    (useDailyPortions as jest.Mock).mockImplementation((ids: string[]) =>
      ids.map((id) => ({ ...query({ data: id === 'l2' ? dailyPortion(7, true) : undefined }), isPending: id !== 'l2' })),
    );
    await render(ui);
    expect(screen.queryByRole('button', { name: "Start today's session" })).toBeNull();
    // ...and appears once it is.
    setDailyPortions({ l1: dailyPortion(4), l2: dailyPortion(7, true) });
    await render(ui);
    expect(screen.getByRole('button', { name: "Start today's session" })).toBeTruthy();
  });
});

describe('Today: one clear next step', () => {
  it('orders the top of the page: shortcuts, prayer times, then the portion', async () => {
    await render(ui);
    const ids = screen.getAllByTestId(/^(quick-actions|prayer-card|your-stream)$/).map((node) => node.props.testID as string);
    expect(ids).toEqual(['quick-actions', 'prayer-card', 'your-stream']);
  });

  it('keeps the session button inside the portion card', async () => {
    useDailySession.setState({ byLearner: {} });
    await render(ui);
    const hero = screen.getByTestId('your-stream');
    expect(within(hero).getByText("Today's portion")).toBeTruthy();
    expect(within(hero).getByRole('button', { name: "Start today's session" })).toBeTruthy();
    expect(within(hero).getByRole('button', { name: 'Continue reading' })).toBeTruthy();
  });

  it('has no Resume shortcut (the portion card continues reading) and no shouting labels', async () => {
    await render(ui);
    expect(screen.queryByRole('button', { name: 'Resume reading' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Open Qibla compass' }).length).toBeGreaterThan(0);
    expect(screen.queryByText('DAILY PRACTICE')).toBeNull();
    expect(screen.queryByText('DAILY READING')).toBeNull();
  });

  it('shows the family river only when there is a family', async () => {
    (useMe as jest.Mock).mockReturnValue(query({ data: { ...me, learners: [me.learners[0]] } }));
    await render(ui);
    expect(screen.queryByTestId('river-svg', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('your-stream')).toBeTruthy();
  });
});
