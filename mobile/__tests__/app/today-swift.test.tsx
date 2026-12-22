import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Today from '../../app/(tabs)/today';
import { copy } from '../../src/copy';
import { useFamilyWeek, useDailyPortionHistory } from '../../src/api/family';
import { useHifzDue } from '../../src/api/hifz';
import { useTodayCards } from '../../src/features/today/useTodayCards';
import {
  useActiveLearnerId,
  useChapters,
  useHifzSummary,
  useJuzs,
  useMe,
  useReflection,
  useVerses,
    useVerseRange,
  useReflectionVerses,
useDailyPortions,
} from '../../src/api/queries';
import type { Chapter, HifzSummary, Me, Reflection, Verse, DailyPortionState } from '../../src/api/types';
import { useRootOfTheDay } from '../../src/api/roots';
import { usePlayer } from '../../src/audio/player';
import { haptics } from '../../src/haptics';
import { useAuth } from '../../src/state/auth';
import { useLearner } from '../../src/state/learner';
import { useDailySession } from '../../src/state/dailySession';
import { useReaderPosition } from '../../src/state/readerPosition';

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), navigate: jest.fn() },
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
  useVerseRange: jest.fn(),
  useReflectionVerses: jest.fn(),
  usePrefetchReflections: jest.fn(),
  useDailyPortions: jest.fn(),
}));
jest.mock('../../src/api/family', () => ({
  useDailyPortionHistory: jest.fn(),
  useFamilyWeek: jest.fn(),
}));
jest.mock('../../src/api/roots', () => ({
  usePrefetchRootOfTheDay: jest.fn(),
  useRootOfTheDay: jest.fn(),
  useRoot: jest.fn(() => ({ data: undefined })),
  isRootsUnavailable: (e: { code?: string } | null) => e?.code === 'roots_unavailable',
}));
// First-run reminders are another feature with their own tests; Today only hosts them.
jest.mock('../../src/features/reminders/FirstRunReminders', () => ({ FirstRunReminders: () => null }));
jest.mock('../../src/api/hifz', () => ({ useHifzDue: jest.fn() }));
jest.mock('../../src/features/today/useTodayCards', () => ({ useTodayCards: jest.fn(), FIRST_LESSON_ID: 'stage1-lesson-1' }));
const cards = (over: object = {}) => ({
  stats: { streak: 5, ayatRead: 84, week: 35, unit: 'ayahs' },
  lesson: { verseKey: '1:3', n: 3 },
  reviewDue: 3,
  refetch: jest.fn().mockResolvedValue(undefined),
  ...over,
});
beforeEach(() => {
  (useTodayCards as jest.Mock).mockReturnValue(cards());
});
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
  settings: { unit: 'ayahs', amount: 10, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'Africa/Lagos', includeAdhkar: false },
  today: { date: '2026-11-09', amountDone: doneCount, completed, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
  streak: { current: 5, longest: 9, graceAvailable: true, graceUsedOn: null },
  portion: {
    from: '67:1',
    to: '67:10',
    keys,
    total: 10,
    done: keys.slice(0, doneCount),
    remaining: 10 - doneCount,
  },
  memorize: null,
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
  useAuth.setState({ state: 'in' });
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
  (useVerseRange as jest.Mock).mockReturnValue(query({ data: [kursi] }));
  (useReflectionVerses as jest.Mock).mockReturnValue(query({ data: [kursi] }));
  (useChapters as jest.Mock).mockReturnValue(query({ data: [mulk, baqarah] }));
  (useRootOfTheDay as jest.Mock).mockReturnValue({ data: undefined, error: null, isPending: true, refetch: jest.fn() });
});


type Mod = { $type: string; params: unknown[] };
const refreshHandler = () => {
  const mods = (screen.getByTestId('swift-scroll').props.modifiers ?? []) as Mod[];
  return mods.find((m) => m.$type === 'refreshable')!.params[0] as () => Promise<void>;
};

describe('Today in SwiftUI', () => {
  it('is the SwiftUI screen on iOS, titled Today, with the date first', async () => {
    jest.useFakeTimers({ now: new Date(2026, 10, 9, 21, 0), doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'] });
    try {
      await render(ui);
      expect(screen.getByTestId('today-swift')).toBeTruthy();
      const mods = (screen.getByTestId('swift-scroll').props.modifiers ?? []) as Mod[];
      // The native title is short and never truncates; the poetic title is a wrapping heading.
      expect(mods).toEqual(expect.arrayContaining([expect.objectContaining({ $type: 'navigationTitle', params: ['Today'] })]));
      expect(screen.queryByText("Tonight's family flow")).toBeNull();
      expect(screen.queryByText('After Isha · Monday')).toBeNull();
      expect(screen.getByText(/^Monday 9 November, .+ 1448 AH$/)).toBeTruthy();
      expect(mods.some((m) => JSON.stringify(m.params).includes('radialGradient'))).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });

  it('greets the learner by name under the date; progress is in the portion card', async () => {
    jest.useFakeTimers({ now: new Date(2026, 10, 9, 21, 0), doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'] });
    try {
      await render(ui);
      expect(screen.getByTestId('today-bar')).toBeTruthy();
      expect(screen.getByText('Assalamu alaykum, Aisha')).toBeTruthy();
      expect(screen.queryByRole('button', { name: '5 days flowing' })).toBeNull();
      expect(screen.getByLabelText('4 of 10 ayat read')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('the Today bar says so when there is no goal yet, and shows no progress bar', async () => {
    setDailyPortions({ l1: noGoal, l2: dailyPortion(3) });
    await render(ui);
    expect(screen.getByText('Assalamu alaykum, Aisha')).toBeTruthy();
    expect(screen.queryByRole('progressbar', { name: /Today's goal/ })).toBeNull();
  });

  it('greets without a name for a guest', async () => {
    (useMe as jest.Mock).mockReturnValue(query({ data: { ...me, learners: [] } }));
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(ui);
    expect(screen.getByText('Assalamu alaykum')).toBeTruthy();
  });

  it('Qibla link on prayer times opens the Qibla screen', async () => {
    await render(ui);
    await fireEvent.press(within(screen.getByTestId('prayer-card-swift')).getByRole('button', { name: 'Qibla' }));
    expect(router.navigate).toHaveBeenCalledWith('/prayer/qibla');
  });

  it('the prayer card title opens the prayer settings, not the general ones', async () => {
    await render(ui);
    await fireEvent.press(within(screen.getByTestId('prayer-card-swift')).getByRole('button', { name: /settings/i }));
    expect(router.navigate).toHaveBeenCalledWith('/prayer-settings');
  });

  it('draws the river as wide as the content column, not the window', async () => {
    await render(ui);
    // 390 wide phone, 16 pt page margins.
    expect(screen.getByTestId('river-svg', { includeHiddenElements: true }).props.width).toBe(358);
  });

  it('hosts the river; tapping another stream switches learner and stops the player', async () => {
    const stop = jest.fn();
    usePlayer.setState({ chapter: 67, playing: true, stop });
    await render(ui);
    expect(screen.getByRole('button', { name: 'You · Aisha, 4 of 10 ayat' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Yusuf, Joined the flow' }));
    expect(stop).toHaveBeenCalled();
    expect(useLearner.getState().learnerId).toBe('l2');
    expect(haptics.select).toHaveBeenCalled();
  });

  // The board gives the portion card one button; the portion is changed from Settings ("Daily portion").
  it('has no "Change" on the portion card, open or done', async () => {
    setDailyPortions({ l1: dailyPortion(4), l2: dailyPortion(3) });
    await render(ui);
    expect(within(screen.getByTestId('your-stream')).queryByRole('button', { name: 'Change' })).toBeNull();
    setDailyPortions({ l1: dailyPortion(10, true), l2: dailyPortion(3) });
    await render(ui);
    expect(within(screen.getByTestId('your-stream')).queryByRole('button', { name: 'Change' })).toBeNull();
  });

  it('without a Daily Portion offers "Set a Daily Portion", which opens the setup sheet', async () => {
    setDailyPortions({ l1: noGoal, l2: dailyPortion(3) });
    await render(ui);
    expect(screen.getAllByText('No Daily Portion yet').length).toBeGreaterThanOrEqual(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Set a Daily Portion' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/portion', params: { id: 'l1' } });
  });

  it('either: shows both ways and one Choose how button to the chooser', async () => {
    const either: DailyPortionState = {
      ...dailyPortion(0),
      settings: { ...dailyPortion(0).settings!, ways: 'either', memorizeUnit: 'ayahs', memorizeAmount: 3 },
      memorize: { from: '67:1', to: '67:3', keys: keys.slice(0, 3), total: 3, done: [], remaining: 3 },
    };
    setDailyPortions({ l1: either, l2: dailyPortion(3) });
    await render(ui);
    expect(screen.getByText('Read 10 ayat · or memorize 3 ayat')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Choose how' }));
    expect(router.push).toHaveBeenCalledWith('/portion/today');
  });

  it('says plainly what to read today, with its progress, and opens the portion at its first unread ayah', async () => {
    await render(ui);
    expect(screen.getByText('Al-Mulk 1 to 10')).toBeTruthy();
    expect(screen.getByText('10 ayat · about 5 min')).toBeTruthy();
    expect(screen.getByLabelText('4 of 10 ayat read')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Continue reading' }));
    expect(router.push).toHaveBeenCalledWith('/reader/67?verse=5');
  });

  it('goes quiet once the portion is read: "Done today", the range, and Keep reading', async () => {
    setDailyPortions({ l1: dailyPortion(10, true), l2: dailyPortion(3) });
    await render(ui);
    const card = screen.getByTestId('your-stream');
    expect(within(card).getByText('Done today')).toBeTruthy();
    expect(within(card).getByText(/Al-Mulk 1 to 10$/)).toBeTruthy();
    expect(within(card).queryByRole('progressbar')).toBeNull();
    await fireEvent.press(within(card).getByRole('button', { name: 'Keep reading' }));
    expect(router.push).toHaveBeenCalledWith('/reader/67?verse=7');
  });

  it('shows one Try again when /me fails, and it refetches', async () => {
    const q = query<Me>({ error: new Error('Could not reach Jariya.') });
    (useMe as jest.Mock).mockReturnValue(q);
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(ui);
    expect(screen.getByText('Could not reach Jariya.')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: copy.retry })).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
    expect(q.refetch).toHaveBeenCalled();
  });

  it('shows the reflection ayah, its translation and reference', async () => {
    await render(ui);
    expect(screen.getByText('ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ')).toBeTruthy();
    expect(screen.getByText('“Allah - there is no deity except Him”')).toBeTruthy();
    expect(screen.getByText('Al-Baqarah 2:255')).toBeTruthy();
  });

  it('shows the root of the day and opens it', async () => {
    (useRootOfTheDay as jest.Mock).mockReturnValue({
      data: { letters: 'حمد', meaning: ['praise', 'praised'], words: [{ location: '1:2:1', gloss: 'All praises' }] },
      error: null,
      isPending: false,
      refetch: jest.fn(),
    });
    await render(ui);
    expect(screen.getByText('ح م د')).toBeTruthy();
    expect(screen.getByText('praise · praised')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Root of the day: ح م د, praise · praised' }));
    expect(router.push).toHaveBeenCalledWith(`/root/${encodeURIComponent('حمد')}`);
  });

  it('says "Start reading" before the first ayah is read', async () => {
    setDailyPortions({ l1: dailyPortion(0), l2: dailyPortion(3) });
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: 'Start reading' }));
    expect(router.push).toHaveBeenCalledWith('/reader/67?verse=1');
  });

  it('pull to refresh refetches everything and resolves even when a refetch rejects', async () => {
    const w = [query({ data: dailyPortion(4) }), query({ data: dailyPortion(2) })];
    w[0].refetch.mockRejectedValue(new Error('offline'));
    (useDailyPortions as jest.Mock).mockReturnValue(w);
    const r = query({ data: reflection });
    (useReflection as jest.Mock).mockReturnValue(r);
    const c = cards();
    (useTodayCards as jest.Mock).mockReturnValue(c);
    await render(ui);
    await act(async () => {
      await expect(refreshHandler()()).resolves.toBeUndefined();
    });
    expect(haptics.refresh).toHaveBeenCalled();
    for (const q of [...w, r]) expect(q.refetch).toHaveBeenCalled();
    expect(c.refetch).toHaveBeenCalledTimes(1);
  });

  it('leaves room under the content for the tab bar and the home indicator', async () => {
    usePlayer.setState({ chapter: null, playing: false });
    const glass = jest.requireMock('expo-glass-effect').isLiquidGlassAvailable as jest.Mock;
    glass.mockReturnValue(true);
    try {
      await render(ui);
      // useTabContentInset() is 0 on an iOS 26 phone (the system insets its own bar); insets.bottom 0 in this harness.
      expect(screen.getByTestId('swift-bottom-clearance').props.minLength).toBe(16);
      await screen.unmount();
      // Without the system's glass bar Jariya's floating bar (68 + 12) sits over the content.
      glass.mockReturnValue(false);
      await render(ui);
      expect(screen.getByTestId('swift-bottom-clearance').props.minLength).toBe(96);
    } finally {
      glass.mockReturnValue(false);
    }
  });
});

describe('Today: one clear next step', () => {
  it('orders Today: portion, tiles, prayer times, lesson, review, root, reflection', async () => {
    (useRootOfTheDay as jest.Mock).mockReturnValue({ data: { letters: 'حمد', meaning: ['praise', 'praised'], words: [{ location: '1:2:1', gloss: 'All praises' }] }, error: null, isPending: false, refetch: jest.fn() });
    await render(ui);
    const ids = screen
      .getAllByTestId(/^(your-stream|stat-tiles|prayer-card-swift|lesson-card|review-card|root-of-the-day|reflection-card)$/)
      .map((node) => node.props.testID as string);
    expect(ids).toEqual(['prayer-card-swift', 'your-stream', 'stat-tiles', 'lesson-card', 'review-card', 'root-of-the-day', 'reflection-card']);
  });

  it('tiles do not clip: the streak tile, minWidth 0, font scaling ≤ 2', async () => {
    await render(ui);
    const tiles = screen.getAllByTestId('stat-tile');
    expect(tiles).toHaveLength(1);
    const has = (node: { props: { modifiers?: Mod[] } }, type: string) => (node.props.modifiers ?? []).find((m) => m.$type === type);
    // SwiftUI: every tile takes an equal share (maxWidth infinity) and its value stays on one line, shrinking to fit.
    for (const tile of tiles) expect(has(tile, 'frame')?.params[0]).toMatchObject({ maxWidth: Infinity });
    for (const value of screen.getAllByTestId('stat-tile-value')) {
      expect(has(value, 'lineLimit')?.params).toEqual([1]);
      expect(has(value, 'minimumScaleFactor')).toBeTruthy();
    }
  });

  it('has no quick-actions strip', async () => {
    await render(ui);
    expect(screen.queryByTestId('quick-actions')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Open Qibla compass' })).toBeNull();
  });

  it('lesson card opens the next ayah of Al-Fātiḥah', async () => {
    await render(ui);
    const card = screen.getByRole('button', { name: 'Continue Al-Fātiḥah · Ayah 3, Learn this ayah' });
    expect(card.props.testID).toBe('lesson-card');
    await fireEvent.press(card);
    expect(router.push).toHaveBeenCalledWith('/practice/teacher-session?verseKey=1:3');
  });

  it('lesson card names the ayah, and is absent with no ayah left', async () => {
    (useTodayCards as jest.Mock).mockReturnValue(cards({ lesson: { verseKey: '1:1', n: 1 } }));
    await render(ui);
    expect(screen.getByRole('button', { name: 'Continue Al-Fātiḥah · Ayah 1, Learn this ayah' })).toBeTruthy();
    await screen.unmount();
    (useTodayCards as jest.Mock).mockReturnValue(cards({ lesson: null }));
    await render(ui);
    expect(screen.queryByTestId('lesson-card')).toBeNull();
  });

  it('review card opens review, and says how many are due', async () => {
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: 'Review and strengthen, 3 due' }));
    expect(router.push).toHaveBeenCalledWith('/review');
    expect(screen.queryByRole('button', { name: 'Review 3' })).toBeNull();
  });

  it('review card is absent with nothing due', async () => {
    (useTodayCards as jest.Mock).mockReturnValue(cards({ reviewDue: 0 }));
    await render(ui);
    expect(screen.queryByTestId('review-card')).toBeNull();
    expect(screen.queryByText(/^Review/)).toBeNull();
  });

  it('tiles are absent until there is something to show', async () => {
    (useTodayCards as jest.Mock).mockReturnValue(cards({ stats: null }));
    await render(ui);
    expect(screen.queryByTestId('stat-tiles')).toBeNull();
  });

  it('shows only the streak: no Ayat read or This week tiles, and no tile at all without a streak', async () => {
    await render(ui);
    const tiles = within(screen.getByTestId('stat-tiles'));
    expect(tiles.getByLabelText('Streak, 5 days')).toBeTruthy();
    expect(screen.getAllByTestId('stat-tile')).toHaveLength(1);
    expect(screen.queryByLabelText(/^Ayat read/)).toBeNull();
    expect(screen.queryByLabelText(/^This week/)).toBeNull();
    await screen.unmount();
    (useTodayCards as jest.Mock).mockReturnValue(cards({ stats: { streak: 0, ayatRead: 84, week: 12, unit: 'pages' } }));
    await render(ui);
    expect(screen.queryByTestId('stat-tiles')).toBeNull();
  });

  it('tile labels wrap as far as they need: no line limit', async () => {
    await render(ui);
    for (const label of screen.getAllByTestId('stat-tile-label')) {
      expect(((label.props.modifiers ?? []) as Mod[]).find((m) => m.$type === 'lineLimit')).toBeUndefined();
    }
  });

  it('a guest gets the set-up hero, and its button leads to an account', async () => {
    useAuth.setState({ state: 'out' });
    (useMe as jest.Mock).mockReturnValue(query());
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    (useTodayCards as jest.Mock).mockReturnValue(cards({ stats: null }));
    await render(ui);
    const hero = within(screen.getByTestId('your-stream'));
    expect(hero.getByText('No Daily Portion yet')).toBeTruthy();
    await fireEvent.press(hero.getByRole('button', { name: 'Set a Daily Portion' }));
    expect(router.push).toHaveBeenCalledWith('/sign-in');
  });

  it('gives the portion card one main button and no session wording', async () => {
    await render(ui);
    const hero = screen.getByTestId('your-stream');
    expect(within(hero).getByText("Today's portion")).toBeTruthy();
    expect(within(hero).getByRole('button', { name: 'Continue reading' })).toBeTruthy();
    expect(within(hero).queryByRole('button', { name: /session/i })).toBeNull();
  });

  it('has no Resume shortcut (the portion card continues reading) and no shouting labels', async () => {
    await render(ui);
    expect(screen.queryByRole('button', { name: 'Resume reading' })).toBeNull();
    expect(screen.queryByText('DAILY PRACTICE')).toBeNull();
    expect(screen.queryByText('DAILY READING')).toBeNull();
  });

  it('shows the family river only when there is a family', async () => {
    (useMe as jest.Mock).mockReturnValue(query({ data: { ...me, learners: [me.learners[0]] } }));
    await render(ui);
    expect(screen.queryByTestId('river-svg', { includeHiddenElements: true })).toBeNull();
    expect(screen.getByTestId('your-stream')).toBeTruthy();
  });

  it('never shows a streak of zero', async () => {
    setDailyPortions({ l1: { ...dailyPortion(0), streak: { current: 0, longest: 0, graceAvailable: true, graceUsedOn: null } }, l2: dailyPortion(3) });
    await render(ui);
    expect(screen.queryByRole('button', { name: /days? flowing/ })).toBeNull();
  });

  it('shows progress once, in the portion card', async () => {
    await render(ui);
    expect(screen.queryByRole('progressbar', { name: /Today's goal/ })).toBeNull();
    expect(screen.getAllByLabelText('4 of 10 ayat read')).toHaveLength(1);
  });
});

describe('Today in SwiftUI: next up', () => {
  it('once the portion is read, says where reading carries on and opens the reader there', async () => {
    useReaderPosition.setState({ lastReaderPath: '/reader/67?verse=11' });
    setDailyPortions({ l1: dailyPortion(10, true), l2: dailyPortion(3) });
    await render(ui);
    expect(screen.getByText('Next up, Al-Mulk')).toBeTruthy();
    expect(screen.getByText(/^Continue from ayah \d+$/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('next-up-card'));
    expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/reader\/67/));
  });

  it('is absent while the portion is still open', async () => {
    await render(ui);
    expect(screen.queryByTestId('next-up-card')).toBeNull();
  });
});

describe('Today on iPad, in SwiftUI', () => {
  afterEach(() => {
    mockWidth = 390;
  });

  it('cuts the same list once: what to do now, then the rest, with a river as wide as its column', async () => {
    mockWidth = 1194;
    (useRootOfTheDay as jest.Mock).mockReturnValue({ data: { letters: 'حمد', meaning: ['praise', 'praised'], words: [{ location: '1:2:1', gloss: 'All praises' }] }, error: null, isPending: false, refetch: jest.fn() });
    await render(ui);
    const stacks = screen.getByTestId('swift-two-stacks');
    const [first, second] = stacks.children as unknown as Parameters<typeof within>[0][];
    expect(within(first!).getByTestId('prayer-card-swift')).toBeTruthy();
    expect(within(first!).getByTestId('your-stream')).toBeTruthy();
    expect(within(first!).queryByTestId('stat-tiles')).toBeNull();
    const ids = within(second!)
      .getAllByTestId(/^(stat-tiles|lesson-card|review-card|root-of-the-day|reflection-card)$/)
      .map((node) => node.props.testID as string);
    expect(ids).toEqual(['stat-tiles', 'lesson-card', 'review-card', 'root-of-the-day', 'reflection-card']);
    expect(screen.getByTestId('river-svg', { includeHiddenElements: true }).props.width).toBe(532);
  });

  it('has one large heading: the greeting; the navigation title stays small', async () => {
    await render(ui);
    const mods = screen.getByTestId('swift-scroll').props.modifiers as Mod[];
    expect(mods).toEqual(expect.arrayContaining([expect.objectContaining({ $type: 'navigationBarTitleDisplayMode', params: ['inline'] })]));
    const greeting = screen.getByText('Assalamu alaykum, Aisha').props.modifiers as Mod[];
    expect(greeting).toEqual(expect.arrayContaining([expect.objectContaining({ $type: 'accessibilityAddTraits', params: [['isHeader']] })]));
  });
});
