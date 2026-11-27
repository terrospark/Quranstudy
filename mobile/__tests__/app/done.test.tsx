import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router, useNavigation } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Done from '../../app/done';
import { useDailyPortionHistory } from '../../src/api/family';
import { useReadingStats } from '../../src/api/reading';
import { useActiveLearnerId, useChapters, useMe, useDailyPortions } from '../../src/api/queries';
import type { Chapter, Me, DailyPortionState } from '../../src/api/types';
import { haptics } from '../../src/haptics';
import { useReaderPosition } from '../../src/state/readerPosition';
import { useA11y } from '../../src/ui/a11y';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), dismiss: jest.fn(), push: jest.fn(), navigate: jest.fn() },
  useNavigation: jest.fn(),
}));
jest.mock('../../src/haptics', () => ({ haptics: { success: jest.fn(), select: jest.fn() } }));
jest.mock('../../src/ui/a11y', () => ({ useA11y: jest.fn(), useIsActive: () => true }));
jest.mock('../../src/api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useChapters: jest.fn(),
  useMe: jest.fn(),
  useDailyPortions: jest.fn(),
}));
jest.mock('../../src/api/family', () => ({ useDailyPortionHistory: jest.fn() }));
jest.mock('../../src/features/session/useGoFurther', () => ({ useGoFurther: jest.fn(() => null) }));
jest.mock('../../src/api/reading', () => ({ useReadingStats: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};
const ui = (
  <SafeAreaProvider initialMetrics={metrics}>
    <Done />
  </SafeAreaProvider>
);

const hidden = { includeHiddenElements: true };

const learner = (id: string, name: string) => ({
  id,
  kind: 'child',
  displayName: name,
  ageBand: 'under_13' as const,
  level: 'reads_fluently' as const,
  goal: 'daily_reading' as const,
  childMode: false,
  avatarKey: null,
});
const meOf = (...names: string[]): Me => ({
  account: null,
  learners: names.map((n, i) => learner(`l${i + 1}`, n)),
  consent: 'none',
  email: null,
});

const keys = Array.from({ length: 10 }, (_, i) => `67:${i + 1}`);
const dailyPortion = (completed = true, over: Partial<DailyPortionState> = {}): DailyPortionState => ({
  settings: { unit: 'ayahs', amount: 10, reminderTime: null, timezone: 'Africa/Lagos' },
  today: { date: '2026-11-09', amountDone: 10, completed },
  streak: { current: 12, longest: 26, graceAvailable: true, graceUsedOn: null },
  portion: { from: '67:1', to: '67:10', keys, total: 10, done: keys, remaining: 0 },
  portionError: null,
  ...over,
});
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

function setup(names: string[], states: DailyPortionState[]) {
  (useMe as jest.Mock).mockReturnValue({ data: meOf(...names), error: null, refetch: jest.fn() });
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useDailyPortions as jest.Mock).mockReturnValue(states.map((data) => ({ data, error: null, refetch: jest.fn() })));
  (useChapters as jest.Mock).mockReturnValue({ data: [mulk] });
  (useDailyPortionHistory as jest.Mock).mockReturnValue({
    data: Array.from({ length: 7 }, (_, i) => ({
      date: `2026-11-0${i + 3}`,
      status: 'done',
      amountDone: 10,
    })),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  useReaderPosition.setState({ lastReaderPath: null });
  (useA11y as jest.Mock).mockReturnValue({ reduceMotion: false, reduceTransparency: false });
  (useNavigation as jest.Mock).mockReturnValue({
    getState: () => ({ routes: [{ name: '(tabs)' }, { name: 'done' }] }),
  });
  (useReadingStats as jest.Mock).mockReturnValue({ data: undefined });
  setup(['Aisha'], [dailyPortion()]);
});

it('shows ripple count, streak and longest', async () => {
  await render(ui);
  expect(screen.getByText('10 ayat read today')).toBeTruthy();
  expect(screen.getByText('Al-Mulk 1 to 10')).toBeTruthy();
  expect(screen.getAllByTestId('ripple-ring', hidden)).toHaveLength(10);
  expect(screen.getByText('12 days flowing')).toBeTruthy();
  expect(screen.getByText('Longest: 26')).toBeTruthy();
  expect(screen.getAllByTestId('drop-full', hidden)).toHaveLength(7);
  expect(haptics.success).toHaveBeenCalledTimes(1);
});

it('caps the rings at 10 and uses singular copy', async () => {
  setup(['Aisha'], [dailyPortion(true, { portion: { from: '67:1', to: '67:1', keys, total: 1, done: ['67:1'], remaining: 0 } })]);
  await render(ui);
  expect(screen.getByText('1 ayah read today')).toBeTruthy();
  expect(screen.getAllByTestId('ripple-ring', hidden)).toHaveLength(1);
});

it('counts pages and minutes from the amount done', async () => {
  setup(
    ['Aisha'],
    [
      dailyPortion(true, {
        settings: { unit: 'pages', amount: 2, reminderTime: null, timezone: 'Africa/Lagos' },
        today: { date: '2026-11-09', amountDone: 2, completed: true },
        portion: null,
      }),
    ],
  );
  await render(ui);
  expect(screen.getByText('2 pages read today')).toBeTruthy();
  setup(
    ['Aisha'],
    [
      dailyPortion(true, {
        settings: { unit: 'minutes', amount: 1, reminderTime: null, timezone: 'Africa/Lagos' },
        today: { date: '2026-11-09', amountDone: 1, completed: true },
        portion: null,
      }),
    ],
  );
  await render(ui);
  expect(screen.getByText('1 minute read today')).toBeTruthy();
});

it('family line: all flowed / waiting for names / none for one learner', async () => {
  await render(ui);
  expect(screen.queryByText(/streams have flowed/)).toBeNull();
  expect(screen.queryByText(/Waiting for/)).toBeNull();

  setup(['Aisha', 'Yusuf', 'Maryam'], [dailyPortion(), dailyPortion(), dailyPortion()]);
  await render(ui);
  expect(screen.getByText('All 3 streams have flowed tonight')).toBeTruthy();

  setup(['Aisha', 'Yusuf', 'Maryam'], [dailyPortion(), dailyPortion(false), dailyPortion(false)]);
  await render(ui);
  expect(screen.getByText("Waiting for Yusuf's and Maryam's streams")).toBeTruthy();

  setup(['Aisha', 'Yusuf', 'Maryam', 'Sara'], [dailyPortion(), dailyPortion(false), dailyPortion(false), dailyPortion(false)]);
  await render(ui);
  expect(screen.getByText('Waiting for 3 streams')).toBeTruthy();

  // A learner whose data has not loaded yet: no claim either way.
  (useDailyPortions as jest.Mock).mockReturnValue([
    { data: dailyPortion(), refetch: jest.fn() },
    { data: undefined, refetch: jest.fn() },
  ]);
  (useMe as jest.Mock).mockReturnValue({ data: meOf('Aisha', 'Yusuf'), refetch: jest.fn() });
  await render(ui);
  expect(screen.queryByText(/Waiting for|streams have flowed/)).toBeNull();
});

it('Done goes back; Keep reading pops to a reader already underneath', async () => {
  await render(ui);
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(router.back).toHaveBeenCalledTimes(1);

  await act(async () => {
    useReaderPosition.setState({ lastReaderPath: '/reader/67?verse=10' });
  });
  (useNavigation as jest.Mock).mockReturnValue({
    getState: () => ({
      routes: [{ name: '(tabs)' }, { name: 'reader/[chapter]', params: { chapter: '67' } }, { name: 'done' }],
    }),
  });
  await render(ui);
  (router.back as jest.Mock).mockClear();
  await fireEvent.press(screen.getByRole('button', { name: 'Keep reading' }));
  expect(router.back).toHaveBeenCalledTimes(1);
  expect(router.push).not.toHaveBeenCalled();
  expect(router.dismiss).not.toHaveBeenCalled();
});

it('Keep reading dismisses, then opens the last reader path or Read', async () => {
  await render(ui);
  await fireEvent.press(screen.getByRole('button', { name: 'Keep reading' }));
  expect(router.dismiss).toHaveBeenCalledTimes(1);
  expect(router.navigate).toHaveBeenCalledWith('/read');
  await act(async () => {
    useReaderPosition.setState({ lastReaderPath: '/reader/67?verse=10' });
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Keep reading' }));
  expect(router.push).toHaveBeenLastCalledWith('/reader/67?verse=10');
});

it('shows a shimmer, not zero ayat, while loading, and Done still works', async () => {
  (useDailyPortions as jest.Mock).mockReturnValue([{ data: undefined, error: null, refetch: jest.fn() }]);
  await render(ui);
  expect(screen.queryByText(/flowed into the family river/)).toBeNull();
  expect(screen.getByLabelText('Loading')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('shows an ErrorCard with retry when the goal failed to load, and Done still works', async () => {
  const refetch = jest.fn();
  (useDailyPortions as jest.Mock).mockReturnValue([{ data: undefined, error: new Error('Offline'), refetch }]);
  await render(ui);
  expect(screen.queryByText(/flowed into the family river/)).toBeNull();
  expect(screen.getByText('Offline')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(refetch).toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('shows an ErrorCard when /me failed with no data', async () => {
  (useMe as jest.Mock).mockReturnValue({ data: undefined, error: new Error('No me'), refetch: jest.fn() });
  (useDailyPortions as jest.Mock).mockReturnValue([]);
  await render(ui);
  expect(screen.getByText('No me')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
});

it('shows ayat read, time read and the share of the Qur’an completed when the stats are in', async () => {
  (useReadingStats as jest.Mock).mockReturnValue({
    data: { ayatRead: 748, points: 894_700, seconds: 16 * 3600 + 30 * 60, chapters: [] },
  });
  await render(ui);
  expect(screen.getByLabelText('Ayat read: 748')).toBeTruthy();
  expect(screen.getByLabelText('Time read: 16h 30m')).toBeTruthy();
  expect(screen.getByLabelText('Completed: 12%')).toBeTruthy();
});

it('shows 0 ayat read when starting fresh, and no tiles while the stats load', async () => {
  (useReadingStats as jest.Mock).mockReturnValue({
    data: { ayatRead: 0, points: null, seconds: 0, chapters: [] },
  });
  await render(ui);
  expect(screen.getByLabelText('Ayat read: 0')).toBeTruthy();
  await screen.unmount();
  (useReadingStats as jest.Mock).mockReturnValue({ data: undefined });
  await render(ui);
  expect(screen.queryByLabelText(/^Ayat read:/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(router.back).toHaveBeenCalled();
});

describe('Go further', () => {
  const { useGoFurther } = jest.requireMock('../../src/features/session/useGoFurther') as { useGoFurther: jest.Mock };
  afterEach(() => useGoFurther.mockReturnValue(null));

  it('offers the optional steps after the portion', async () => {
    const start = jest.fn();
    useGoFurther.mockReturnValue({ steps: ['review', 'root', 'reflect'], start });
    await render(ui);
    const card = screen.getByTestId('go-further');
    expect(within(card).getByText('Review · Root of the day · Reflect')).toBeTruthy();
    await fireEvent.press(within(card).getByRole('button', { name: 'Go further' }));
    expect(start).toHaveBeenCalled();
  });

  it('shows no card when nothing is left to offer', async () => {
    await render(ui);
    expect(screen.queryByTestId('go-further')).toBeNull();
  });
});
