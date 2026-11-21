import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Today from '../../app/(tabs)/today';
import { useFamilyWeek, useWirdHistory } from '../../src/api/family';
import { useHifzDue } from '../../src/api/hifz';
import {
  useActiveLearnerId,
  useChapters,
  useHifzSummary,
  useJuzs,
  useMe,
  useReflection,
  useVerses,
  useWirds,
} from '../../src/api/queries';
import type { Chapter, HifzSummary, Me, Reflection, Verse, WirdState } from '../../src/api/types';
import { useRootOfTheDay } from '../../src/api/roots';
import { haptics } from '../../src/haptics';
import { useLearner } from '../../src/state/learner';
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
  useWirds: jest.fn(),
}));
jest.mock('../../src/api/family', () => ({
  useWirdHistory: jest.fn(),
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
const baqarah: Chapter = { ...mulk, id: 2, nameSimple: 'Al-Baqarah', versesCount: 286, firstPage: 2 };

const keys = Array.from({ length: 10 }, (_, i) => `67:${i + 1}`);
const wird = (doneCount: number, completed = false): WirdState => ({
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
const noGoal: WirdState = { ...wird(0), settings: null, portion: null };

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

const setWirds = (byId: Record<string, WirdState | undefined>) =>
  (useWirds as jest.Mock).mockImplementation((ids: string[]) => ids.map((id) => query({ data: byId[id] })));

beforeEach(() => {
  jest.clearAllMocks();
  useReaderPosition.setState({ lastReaderPath: '/reader/67?verse=7' });
  useLearner.setState({ learnerId: null });
  (useMe as jest.Mock).mockReturnValue(query({ data: me }));
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  setWirds({ l1: wird(4), l2: wird(7, true) });
  (useWirdHistory as jest.Mock).mockReturnValue(
    query({ data: days(['done', 'done', 'done', 'missed']) }),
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

describe('Today: portion-first screen', () => {
  it('shows the formatted date with Hijri date in the top line', async () => {
    jest.useFakeTimers({ now: new Date(2026, 10, 21, 12, 0), doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask'] });
    try {
      await render(ui);
      expect(screen.getByText(/Sat 21 Nov/)).toBeTruthy();
      expect(screen.getByText(/Jumada/)).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('displays the portion hero title in Reem Kufi and subtitle with page and minutes', async () => {
    await render(ui);
    expect(screen.getByText('Al-Mulk 1–10')).toBeTruthy();
    expect(screen.getByText('Page 562 · about 5 minutes')).toBeTruthy();
  });

  it('tapping Continue reading navigates to the last reader position', async () => {
    await render(ui);
    const btn = screen.getByRole('button', { name: 'Continue reading' });
    expect(btn).toBeTruthy();
    await fireEvent.press(btn);
    expect(router.push).toHaveBeenCalledWith('/reader/67?verse=7');
  });

  it('navigates to first unread ayah when there is no saved reader position', async () => {
    useReaderPosition.setState({ lastReaderPath: null });
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: 'Continue reading' }));
    expect(router.push).toHaveBeenCalledWith('/reader/67?verse=5');
  });

  it('shows "No daily goal yet" and "Set a daily goal" button when no goal is set', async () => {
    setWirds({ l1: noGoal, l2: wird(3) });
    await render(ui);
    expect(screen.getByText('No daily goal yet')).toBeTruthy();
    const btn = screen.getByRole('button', { name: 'Set a daily goal' });
    expect(btn).toBeTruthy();
    await fireEvent.press(btn);
    expect(router.push).toHaveBeenCalledWith('/family/l1');
  });

  it('displays weekly hizb quarters progress and markers', async () => {
    await render(ui);
    expect(screen.getByText('This week: 3 of 4 quarters')).toBeTruthy();
    expect(screen.getAllByText('۞')).toHaveLength(3);
    expect(screen.getAllByText('◇')).toHaveLength(1);
  });

  it('shows review row when ayahs are due, and tapping navigates to /review', async () => {
    (useHifzDue as jest.Mock).mockReturnValue(query({ data: [{}, {}, {}] }));
    await render(ui);
    const row = screen.getByRole('button', { name: '3 ayahs due for review' });
    expect(row).toBeTruthy();
    await fireEvent.press(row);
    expect(router.push).toHaveBeenCalledWith('/review');
  });

  it('hides review row when nothing is due', async () => {
    await render(ui);
    expect(screen.queryByText(/due for review/)).toBeNull();
  });

  it('shows the daily reflection row and navigates to the reader verse on tap', async () => {
    await render(ui);
    expect(screen.getByText(/Allah - there is no deity except Him/)).toBeTruthy();
    const row = screen.getByTestId('reflection-row');
    await fireEvent.press(row);
    expect(router.push).toHaveBeenCalledWith('/reader/2?verse=255');
  });

  it('shows an error card with retry when /me fails', async () => {
    const q = query<Me>({ error: new Error('Could not reach Jariya.') });
    (useMe as jest.Mock).mockReturnValue(q);
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    await render(ui);
    expect(screen.getByText('Try again')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(q.refetch).toHaveBeenCalled();
  });

  it('shows a shimmer while loading', async () => {
    (useWirds as jest.Mock).mockImplementation((ids: string[]) => ids.map(() => query()));
    (useMe as jest.Mock).mockReturnValue(query());
    await render(ui);
    expect(screen.getAllByLabelText('Loading').length).toBeGreaterThanOrEqual(1);
  });
});
