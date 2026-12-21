import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useIsFocused } from 'expo-router';
import { AccessibilityInfo } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useHifzDue, type AyahProgress } from '../../src/api/hifz';
import { useActiveLearnerId, useChapters, useDailyPortion, useHifzSummary, useMe } from '../../src/api/queries';
import type { Chapter, DailyPortionState, HifzSummary, Me } from '../../src/api/types';
import { copy } from '../../src/copy';
import { useTodayNewAyat, type NewAyatRow } from '../../src/features/methods/TodayNewAyat';
import { inMvp } from '../../src/features/mvp';
import { usePrayerData } from '../../src/features/prayer/usePrayerData';
import { useRecitePassage } from '../../src/features/recite/useRecitePassage';
import { useReciteSession } from '../../src/features/recite/useReciteSession';
import { MemorizeOrbits } from '../../src/screens/practice/MemorizeOrbits';

jest.mock('../../src/features/recite/useRecitePassage', () => ({ useRecitePassage: jest.fn() }));
jest.mock('../../src/features/recite/useReciteSession', () => ({ useReciteSession: jest.fn() }));
jest.mock('../../src/features/recite/RecitePanel', () => ({ RecitePanel: () => null }));
jest.mock('../../src/features/mvp', () => ({ inMvp: jest.fn() }));
// Endless sky animations never settle under Jest's Reanimated; the motion has no behaviour to test here.
jest.mock('../../src/features/orbits/useSkyMotion', () => {
  const still = (value: number) => ({ value, get: () => value, set: jest.fn() });
  const motion = { turns: [still(0), still(0), still(0), still(0)], pulse: still(0.6), breath: still(1), moving: false };
  return { useSkyMotion: () => motion, useReduceMotion: () => false };
});
jest.mock('../../src/features/prayer/usePrayerData', () => ({ usePrayerData: jest.fn() }));
jest.mock('../../src/features/methods/TodayNewAyat', () => ({
  ...jest.requireActual('../../src/features/methods/TodayNewAyat'),
  useTodayNewAyat: jest.fn(),
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true), navigate: jest.fn() },
  useLocalSearchParams: jest.fn(),
  useIsFocused: jest.fn(() => true),
}));
jest.mock('../../src/api/queries', () => ({
  useReciters: () => ({ data: [] }),
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useHifzSummary: jest.fn(),
  useMe: jest.fn(),
  useDailyPortion: jest.fn(),
}));
jest.mock('../../src/api/hifz', () => ({
  ...jest.requireActual('../../src/api/hifz'),
  useHifzDue: jest.fn(),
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
    { id: 'l1', kind: 'self', displayName: 'Aisha', ageBand: '18_plus', level: 'reads_fluently', goal: 'memorize', childMode: false, avatarKey: null },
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
const today = new Date().toISOString();
const summary: HifzSummary = {
  memorized: 12,
  learning: 4,
  chapters: { 67: { key: 67, learning: 4, memorized: 12, lastReviewedAt: today } },
  juzs: {},
};
const due = (verseKey: string): AyahProgress => ({ verseKey, chapter: 67, juz: 29, status: 'memorized', nextReviewOn: '2026-11-09' });
const portion: NewAyatRow = { key: 'portion', title: 'Al-Mulk 13–15', route: '/memorize/method?chapter=67&from=13&to=15' };

const frame = { x: 0, y: 0, width: 390, height: 844 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
const show = () =>
  render(
    <SafeAreaProvider initialMetrics={{ frame, insets }}>
      <MemorizeOrbits />
    </SafeAreaProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  (useIsFocused as jest.Mock).mockReturnValue(true);
  (inMvp as jest.Mock).mockReturnValue(true);
  (useMe as jest.Mock).mockReturnValue(query({ data: me }));
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useDailyPortion as jest.Mock).mockReturnValue({ data: undefined });
  (useChapters as jest.Mock).mockReturnValue(query({ data: [mulk] }));
  (useHifzSummary as jest.Mock).mockReturnValue(query({ data: summary }));
  (useHifzDue as jest.Mock).mockReturnValue(query({ data: [due('67:1'), due('67:2')] }));
  (useTodayNewAyat as jest.Mock).mockReturnValue([portion]);
  (usePrayerData as jest.Mock).mockReturnValue({
    now: new Date(2026, 11, 3, 10),
    currentPrayer: 'Dhuhr',
    hijri: { day: 12, formatted: '12 Jumada al-Akhirah 1448' },
  });
  (useRecitePassage as jest.Mock).mockReturnValue({ status: 'ready', passage: null, retry: jest.fn() });
  (useReciteSession as jest.Mock).mockReturnValue(null);
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
});

it('shows the sky, the Hijri date and today in a teacher’s order', async () => {
  await show();
  expect(screen.getByTestId('orbits-sky')).toBeTruthy();
  expect(screen.getByText('12 Jumada al-Akhirah 1448')).toBeTruthy();
  expect(screen.getByText(copy.orbitsRevise)).toBeTruthy();
  expect(screen.getByText(`${copy.orbitsReviseDue(2)} · Al-Mulk`)).toBeTruthy();
  expect(screen.getAllByText('Al-Mulk 13–15').length).toBeGreaterThan(0);
  expect(screen.getByLabelText(copy.orbitsSkyLabel(1))).toBeTruthy();
});

it('begins with revision when ayat are due', async () => {
  await show();
  await fireEvent.press(screen.getByTestId('orbits-begin'));
  expect(router.push).toHaveBeenCalledWith('/review');
});

it('begins with the new lesson when nothing is due', async () => {
  (useHifzDue as jest.Mock).mockReturnValue(query({ data: [] }));
  await show();
  expect(screen.getByText(copy.orbitsReviseDone)).toBeTruthy();
  await fireEvent.press(screen.getByTestId('orbits-begin'));
  expect(router.push).toHaveBeenCalledWith(portion.route);
});

it('says today is done, without a button, once the lesson is finished', async () => {
  (useHifzDue as jest.Mock).mockReturnValue(query({ data: [] }));
  (useTodayNewAyat as jest.Mock).mockReturnValue([{ key: 'done', title: copy.methodDone }]);
  await show();
  expect(screen.getByText(copy.orbitsDone)).toBeTruthy();
  expect(screen.getByText(copy.orbitsDoneNote)).toBeTruthy();
  expect(screen.queryByTestId('orbits-begin')).toBeNull();
});

it('asks a learner with no plan to choose one', async () => {
  (useHifzDue as jest.Mock).mockReturnValue(query({ data: [] }));
  (useTodayNewAyat as jest.Mock).mockReturnValue([{ key: 'learn', title: copy.methodsTitle, route: '/memorize/method' }]);
  await show();
  await fireEvent.press(screen.getByTestId('orbits-plan'));
  expect(router.push).toHaveBeenCalledWith('/memorize/plan');
});

it('opens the plan with a plain tap on Choose a plan, without a screen reader', async () => {
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  (useHifzDue as jest.Mock).mockReturnValue(query({ data: [] }));
  (useTodayNewAyat as jest.Mock).mockReturnValue([{ key: 'learn', title: copy.methodsTitle, route: '/memorize/method' }]);
  await show();
  await fireEvent.press(screen.getByTestId('orbits-plan'));
  expect(router.push).toHaveBeenCalledWith('/memorize/plan');
});

it('still asks for a hold to begin a session, without a screen reader', async () => {
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  await show();
  await fireEvent.press(screen.getByTestId('orbits-begin'));
  expect(router.push).not.toHaveBeenCalledWith('/review');
});

it('welcomes a learner with nothing memorized yet', async () => {
  (useHifzSummary as jest.Mock).mockReturnValue(query({ data: { ...summary, chapters: {} } }));
  await show();
  expect(screen.getByText(copy.orbitsWelcome)).toBeTruthy();
});

it('welcomes back without blame after days away', async () => {
  const old = new Date(Date.now() - 5 * 86_400_000).toISOString();
  (useHifzSummary as jest.Mock).mockReturnValue(
    query({ data: { ...summary, chapters: { 67: { key: 67, learning: 0, memorized: 12, lastReviewedAt: old } } } }),
  );
  await show();
  expect(screen.getByText(copy.orbitsBack)).toBeTruthy();
});

it('keeps the quiet links to the rest of memorizing', async () => {
  await show();
  await fireEvent.press(screen.getByText(copy.yourMemorizing));
  expect(router.push).toHaveBeenCalledWith('/hifz');
  await fireEvent.press(screen.getByText(copy.hifzTestTitle));
  expect(router.push).toHaveBeenCalledWith('/hifz-test');
});

it('hides the test link when the hifz test is not in the app', async () => {
  (inMvp as jest.Mock).mockImplementation((f: string) => f !== 'hifzTest');
  await show();
  expect(screen.queryByText(copy.hifzTestTitle)).toBeNull();
});

it('never starts a listening session on the tab: it lives on the recitation screen', async () => {
  await show();
  expect(screen.getByTestId('orbits-recite')).toBeTruthy();
  expect(useReciteSession).not.toHaveBeenCalled();
});

it('shows the profile hint without a learner', async () => {
  (useActiveLearnerId as jest.Mock).mockReturnValue(null);
  await show();
  expect(screen.getByText(copy.learnAddProfile)).toBeTruthy();
  expect(screen.queryByTestId('orbits-begin')).toBeNull();
});

it('offers one retry when profiles fail to load', async () => {
  const m = query<Me>({ error: new Error('Offline') });
  (useMe as jest.Mock).mockReturnValue(m);
  await show();
  expect(screen.getByText('Offline')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: copy.retry }));
  expect(m.refetch).toHaveBeenCalledTimes(1);
});

it('puts reciting from memory right after today’s session, before the other links', async () => {
  await show();
  const tree = JSON.stringify(screen.toJSON());
  const session = tree.indexOf('"orbits-session"');
  const recite = tree.indexOf('"orbits-recite"');
  const links = tree.indexOf(copy.hifzTestTitle);
  expect(session).toBeGreaterThan(-1);
  expect(recite).toBeGreaterThan(session);
  expect(links).toBeGreaterThan(recite);
});

describe('Today’s Daily Portion row', () => {
  const memorizeState = (done: string[] = [], ways: 'read' | 'memorize' | 'either' = 'memorize'): DailyPortionState => {
    const keys = ['67:1', '67:2', '67:3'];
    return {
      settings: { unit: 'ayahs', amount: 3, reminderTime: null, ways, memorizeUnit: 'ayahs', memorizeAmount: 3, memorizeStartPosition: null, timezone: 'UTC', includeAdhkar: false },
      today: { date: '2026-12-20', amountDone: 0, completed: false, completedBy: null, memorizeDone: done.length, adhkarMorning: false, adhkarEvening: false },
      streak: { current: 0, longest: 0, graceAvailable: false, graceUsedOn: null },
      portion: null,
      memorize: { from: keys[0], to: keys[2], keys, total: 3, done, remaining: 3 - done.length },
      portionError: null,
    };
  };

  it('is hidden when the Learner has not chosen memorizing', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({ data: memorizeState([], 'read') });
    await show();
    expect(screen.queryByTestId('orbits-daily-portion')).toBeNull();
    expect(screen.getByText(copy.orbitsRevise)).toBeTruthy();
  });

  it('shows the title and count, and opens the method session on the first unticked ayah', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({ data: memorizeState(['67:1'], 'either') });
    await show();
    expect(screen.getByText(copy.memorizeTodayRowTitle)).toBeTruthy();
    expect(screen.getByText(copy.memorizeTodayRowDetail(1, 3))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('orbits-daily-portion'));
    expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/memorize\/method\?chapter=67&from=2&to=3&.*daily=1/));
  });

  it('keeps the weekday-plan rows beside it', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({ data: memorizeState() });
    await show();
    expect(screen.getByText(copy.orbitsRevise)).toBeTruthy();
    expect(screen.getByText(`${copy.orbitsReviseDue(2)} · Al-Mulk`)).toBeTruthy();
  });

  it('says it is done once the slice is finished', async () => {
    (useDailyPortion as jest.Mock).mockReturnValue({ data: memorizeState(['67:1', '67:2', '67:3']) });
    await show();
    expect(screen.getByText(copy.memorizeTodayRowDetail(3, 3))).toBeTruthy();
    expect(screen.getByLabelText(new RegExp(copy.orbitsStepDone))).toBeTruthy();
  });
});
