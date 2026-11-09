import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Dimensions, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Today from '../../../../app/(tabs)/today';
import {
  useActiveLearnerId,
  useChapters,
  useHifzSummary,
  useJuzs,
  useMe,
  useReflection,
  useVerses,
  useWird,
} from '../../../api/queries';
import type { Chapter, HifzSummary, Me, Reflection, Verse, WirdState } from '../../../api/types';
import { haptics } from '../../../haptics';
import { useCelebration } from '../../../state/learner';

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    router: { push: jest.fn() },
    // Mounting stands in for the screen gaining focus.
    useFocusEffect: (cb: () => void | (() => void)) => useEffect(cb, [cb]),
  };
});
jest.mock('../../../haptics', () => ({
  haptics: { complete: jest.fn(), refresh: jest.fn(), select: jest.fn() },
}));
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useHifzSummary: jest.fn(),
  useJuzs: jest.fn(),
  useMe: jest.fn(),
  useReflection: jest.fn(),
  useVerses: jest.fn(),
  useWird: jest.fn(),
}));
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
  account: { id: 'a1', role: 'learner', displayName: 'Account name' },
  learners: [
    {
      id: 'l1',
      kind: 'self',
      displayName: 'Aisha',
      ageBand: '18_plus',
      level: 'reads_fluently',
      goal: 'daily_reading',
      childMode: false,
      avatarKey: null,
    },
  ],
  consent: 'none',
  email: null,
};

const baqarah: Chapter = {
  id: 2,
  nameSimple: 'Al-Baqarah',
  nameArabic: 'البقرة',
  translatedName: 'The Cow',
  versesCount: 286,
  revelationPlace: 'madinah',
  firstPage: 2,
  bismillahPre: true,
};

const wird = (streak = 5, done = ['2:1', '2:2']): WirdState => ({
  settings: { unit: 'ayahs', amount: 7, reminderTime: null, timezone: 'Africa/Lagos' },
  today: { date: '2026-11-08', amountDone: done.length, completed: false },
  streak: { current: streak, longest: 9, graceAvailable: true, graceUsedOn: null },
  portion: {
    from: '2:1',
    to: '2:7',
    keys: ['2:1', '2:2', '2:3', '2:4', '2:5', '2:6', '2:7'],
    total: 7,
    done,
    remaining: 7 - done.length,
  },
  portionError: null,
});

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

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const ui = (
  <SafeAreaProvider initialMetrics={{ frame, insets }}>
    <Today />
  </SafeAreaProvider>
);

const setFontScale = (fontScale: number) => {
  const metrics = { width: 390, height: 844, scale: 3, fontScale };
  Dimensions.set({ window: metrics, screen: metrics });
};

beforeEach(() => {
  jest.clearAllMocks();
  useCelebration.setState({ pending: false });
  (useMe as jest.Mock).mockReturnValue(query({ data: me }));
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useWird as jest.Mock).mockReturnValue(query({ data: wird() }));
  (useHifzSummary as jest.Mock).mockReturnValue(query({ data: summary }));
  (useJuzs as jest.Mock).mockReturnValue(query({ data: [{ number: 30, verseMapping: { 78: '1-40', 79: '1-524' } }] }));
  (useReflection as jest.Mock).mockReturnValue(query({ data: reflection }));
  (useVerses as jest.Mock).mockReturnValue(query({ data: [kursi] }));
  (useChapters as jest.Mock).mockReturnValue(query({ data: [baqarah] }));
});

afterEach(async () => {
  await act(async () => setFontScale(1));
});

describe('Today', () => {
  it('greets inside the wird card', async () => {
    await render(ui);
    expect(within(screen.getByTestId('wird-card')).getByText('السَّلَامُ عَلَيْكُمْ')).toBeTruthy();
  });

  it("shows the learner's name in the header", async () => {
    await render(ui);
    expect(screen.getByText('Aisha')).toBeTruthy();
  });

  it('keeps the wird title on one line and shows what is left', async () => {
    await render(ui);
    const title = screen.getByText('Al-Baqarah 1–7');
    expect(title.props.numberOfLines).toBe(1);
    expect(title.props.ellipsizeMode).toBe('tail');
    expect(screen.getByText('5 ayat left · about 2 minutes')).toBeTruthy();
  });

  it('keeps the wird title on one line at font scale 1.6', async () => {
    await act(async () => setFontScale(1.6));
    await render(ui);
    expect(screen.getByText('Al-Baqarah 1–7').props.numberOfLines).toBe(1);
    // The ring moves above the text so the title keeps the card's full width.
    expect(StyleSheet.flatten(screen.getByTestId('wird-progress').props.style).flexDirection).not.toBe('row');
  });

  it('puts the ring beside the title at the default font scale', async () => {
    await render(ui);
    expect(StyleSheet.flatten(screen.getByTestId('wird-progress').props.style).flexDirection).toBe('row');
  });

  it('invites a first day when the streak is 0', async () => {
    (useWird as jest.Mock).mockReturnValue(query({ data: wird(0) }));
    await render(ui);
    expect(screen.getByText('Start your streak today')).toBeTruthy();
  });

  it('counts the streak in days with the grace day note', async () => {
    await render(ui);
    expect(screen.getByText('5 days flowing')).toBeTruthy();
    expect(screen.getByText(/A rest day keeps your streak\./)).toBeTruthy();
  });

  it('continues reading at the first undone ayah', async () => {
    await render(ui);
    await fireEvent.press(screen.getByText('Continue reading →'));
    expect(router.push).toHaveBeenCalledWith('/reader/2?verse=3');
  });

  it('opens the chapter once every ayah is done', async () => {
    const all = ['2:1', '2:2', '2:3', '2:4', '2:5', '2:6', '2:7'];
    (useWird as jest.Mock).mockReturnValue(query({ data: wird(5, all) }));
    await render(ui);
    await fireEvent.press(screen.getByText('Continue reading →'));
    expect(router.push).toHaveBeenCalledWith('/reader/2');
  });

  it('asks for the web app when no daily goal is set', async () => {
    (useWird as jest.Mock).mockReturnValue(query({ data: { ...wird(), settings: null, portion: null } }));
    await render(ui);
    expect(screen.getByText('Set up your daily goal in the Jariya web app for now')).toBeTruthy();
  });

  it('shows the retry card when the passage could not be worked out', async () => {
    const q = query({ data: { ...wird(), portion: null, portionError: 'content_unavailable' } });
    (useWird as jest.Mock).mockReturnValue(q);
    await render(ui);
    await fireEvent.press(screen.getByText('Try again'));
    expect(q.refetch).toHaveBeenCalled();
  });

  it('celebrates once when Today gains focus, not on re-render or remount', async () => {
    useCelebration.getState().mark();
    const { rerender, unmount } = await render(ui);
    expect(haptics.complete).toHaveBeenCalledTimes(1);
    expect(useCelebration.getState().pending).toBe(false);
    await rerender(ui);
    expect(haptics.complete).toHaveBeenCalledTimes(1);
    await unmount();
    await render(ui);
    expect(haptics.complete).toHaveBeenCalledTimes(1);
  });

  it('does not celebrate without a pending completion', async () => {
    await render(ui);
    expect(haptics.complete).not.toHaveBeenCalled();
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

  it('shows an error card for the reflection while the wird card still renders', async () => {
    (useReflection as jest.Mock).mockReturnValue(query({ error: new Error('Could not reach Jariya.') }));
    await render(ui);
    expect(screen.getByText('Could not reach Jariya.')).toBeTruthy();
    expect(screen.getByTestId('wird-card')).toBeTruthy();
  });

  it('shows a shimmer per card while loading', async () => {
    (useWird as jest.Mock).mockReturnValue(query());
    (useReflection as jest.Mock).mockReturnValue(query());
    await render(ui);
    expect(screen.getAllByLabelText('Loading').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByTestId('wird-card')).toBeNull();
  });

  it('refetches wird, summary and reflection on pull to refresh', async () => {
    const w = query({ data: wird() });
    const s = query({ data: summary });
    const r = query({ data: reflection });
    (useWird as jest.Mock).mockReturnValue(w);
    (useHifzSummary as jest.Mock).mockReturnValue(s);
    (useReflection as jest.Mock).mockReturnValue(r);
    await render(ui);
    const control = screen.getByTestId('large-title-scroll').props.refreshControl;
    await act(async () => {
      await control.props.onRefresh();
    });
    expect(haptics.refresh).toHaveBeenCalled();
    expect(w.refetch).toHaveBeenCalled();
    expect(s.refetch).toHaveBeenCalled();
    expect(r.refetch).toHaveBeenCalled();
  });
});
