import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Done from '../../app/done';
import { useDailyPortionHistory } from '../../src/api/family';
import { useRoot, useRootOfTheDay } from '../../src/api/roots';
import { useActiveLearnerId, useChapters, useMe, useDailyPortions } from '../../src/api/queries';
import type { Chapter, Me, DailyPortionState } from '../../src/api/types';
import { haptics } from '../../src/haptics';
import { useTodayCards } from '../../src/features/today/useTodayCards';
import { useReaderPosition } from '../../src/state/readerPosition';
import { useA11y } from '../../src/ui/a11y';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), dismiss: jest.fn(), push: jest.fn(), navigate: jest.fn() },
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
jest.mock('../../src/api/roots', () => ({ useRoot: jest.fn(), useRootOfTheDay: jest.fn() }));
jest.mock('../../src/features/today/useTodayCards', () => ({ useTodayCards: jest.fn() }));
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
  settings: { unit: 'ayahs', amount: 10, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'Africa/Lagos', includeAdhkar: false },
  today: { date: '2026-11-09', amountDone: 10, completed, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
  streak: { current: 12, longest: 26, graceAvailable: true, graceUsedOn: null },
  portion: { from: '67:1', to: '67:10', keys, total: 10, done: keys, remaining: 0 },
  memorize: null,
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
  (useRootOfTheDay as jest.Mock).mockReturnValue({ data: undefined });
  (useRoot as jest.Mock).mockReturnValue({ data: undefined });
  (useTodayCards as jest.Mock).mockReturnValue({ stats: null, lesson: null, reviewDue: 0, refetch: jest.fn() });
  setup(['Aisha'], [dailyPortion()]);
});

it('shows the range above the headline, a numbered mark per ayah and the week', async () => {
  await render(ui);
  expect(screen.getByText('10 ayat read today')).toBeTruthy();
  expect(screen.getByText('Al-Mulk, ayat 1 to 10')).toBeTruthy();
  const marks = screen.getAllByTestId('ayah-mark', hidden);
  expect(marks).toHaveLength(10);
  expect(within(marks[9]!).getByText('10', hidden)).toBeTruthy();
  expect(screen.getByText('12 days flowing')).toBeTruthy();
  expect(screen.queryByText('Longest: 26')).toBeNull();
  // 2026-11-09 is a Monday: only that day of this week has been read, the rest are still to come.
  expect(screen.getAllByTestId('week-day-done', hidden)).toHaveLength(1);
  expect(screen.getAllByTestId('week-day-empty', hidden)).toHaveLength(6);
  expect(screen.getByLabelText('1 of 7 days flowed this week')).toBeTruthy();
  expect(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].every((d) => screen.getByText(d, hidden))).toBe(true);
  expect(haptics.success).toHaveBeenCalledTimes(1);
});

it('fills the week from the history, Monday first', async () => {
  setup(['Aisha'], [dailyPortion(true, { today: { date: '2026-11-08', amountDone: 10, completed: true, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false } })]);
  (useDailyPortionHistory as jest.Mock).mockReturnValue({
    data: ['02', '03', '04', '05', '06', '07', '08'].map((d, i) => ({
      date: `2026-11-${d}`,
      status: i === 2 ? 'missed' : i === 3 ? 'grace' : 'done',
    })),
  });
  await render(ui);
  // Mon 2 to Sun 8 November 2026: Wednesday missed and Thursday a rest day.
  expect(screen.getAllByTestId('week-day-done', hidden)).toHaveLength(5);
  expect(screen.getAllByTestId('week-day-empty', hidden)).toHaveLength(2);
});

it('marks today as read before the history has loaded', async () => {
  (useDailyPortionHistory as jest.Mock).mockReturnValue({ data: undefined });
  await render(ui);
  expect(screen.getAllByTestId('week-day-done', hidden)).toHaveLength(1);
});

it('says "Your first day" on day one and the streak after', async () => {
  setup(['Aisha'], [dailyPortion(true, { streak: { current: 1, longest: 1, graceAvailable: true, graceUsedOn: null } })]);
  const first = await render(ui);
  expect(screen.getByText('This week')).toBeTruthy();
  expect(screen.getByText('Your first day')).toBeTruthy();
  expect(screen.queryByText('1 day flowing')).toBeNull();
  await first.unmount();
  setup(['Aisha'], [dailyPortion()]);
  await render(ui);
  expect(screen.getByText('12 days flowing')).toBeTruthy();
  expect(screen.queryByText('Your first day')).toBeNull();
});

it('numbers the marks by ayah and uses singular copy', async () => {
  setup(['Aisha'], [dailyPortion(true, { portion: { from: '67:4', to: '67:4', keys, total: 1, done: ['67:4'], remaining: 0 } })]);
  await render(ui);
  expect(screen.getByText('1 ayah read today')).toBeTruthy();
  expect(screen.getByText('Al-Mulk, ayah 4')).toBeTruthy();
  const marks = screen.getAllByTestId('ayah-mark', hidden);
  expect(marks).toHaveLength(1);
  expect(within(marks[0]!).getByText('4', hidden)).toBeTruthy();
});

it('holds still under Reduce Motion', async () => {
  (useA11y as jest.Mock).mockReturnValue({ reduceMotion: true, reduceTransparency: false });
  await render(ui);
  expect(screen.getAllByTestId('ayah-mark', hidden)).toHaveLength(10);
});

it('counts pages and minutes from the amount done', async () => {
  setup(
    ['Aisha'],
    [
      dailyPortion(true, {
        settings: { unit: 'pages', amount: 2, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'Africa/Lagos', includeAdhkar: false },
        today: { date: '2026-11-09', amountDone: 2, completed: true, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
        portion: null,
      }),
    ],
  );
  await render(ui);
  expect(screen.getByText('2 pages read today')).toBeTruthy();
  expect(screen.queryByTestId('ayah-mark', hidden)).toBeNull();
  setup(
    ['Aisha'],
    [
      dailyPortion(true, {
        settings: { unit: 'minutes', amount: 1, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: 'Africa/Lagos', includeAdhkar: false },
        today: { date: '2026-11-09', amountDone: 1, completed: true, completedBy: null, memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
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

it('never tells the reader the family is waiting for the reader', async () => {
  setup(['Aisha', 'Yusuf', 'Maryam'], [dailyPortion(false), dailyPortion(false), dailyPortion()]);
  await render(ui);
  expect(screen.getByText(/^Waiting for Yusuf/)).toBeTruthy();
  expect(screen.queryByText(/Waiting for.*Aisha/)).toBeNull();

  // Only the reader's own record is behind: neither "waiting" nor "all have flowed".
  setup(['Aisha', 'Yusuf'], [dailyPortion(false), dailyPortion()]);
  await render(ui);
  expect(screen.queryByText(/Waiting for|streams have flowed/)).toBeNull();
});

it('has one button, Done today, 54 pt tall, that goes back', async () => {
  await render(ui);
  expect(screen.queryByRole('button', { name: 'Keep reading' })).toBeNull();
  const done = screen.getByRole('button', { name: 'Done today' });
  expect(done).toHaveStyle({ height: 54, borderRadius: 27 });
  await fireEvent.press(done);
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('shows a shimmer, not zero ayat, while loading, and Done still works', async () => {
  (useDailyPortions as jest.Mock).mockReturnValue([{ data: undefined, error: null, refetch: jest.fn() }]);
  await render(ui);
  expect(screen.queryByText(/flowed into the family river/)).toBeNull();
  expect(screen.getByLabelText('Loading')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Done today' }));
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
  await fireEvent.press(screen.getByRole('button', { name: 'Done today' }));
  expect(router.back).toHaveBeenCalledTimes(1);
});

it('shows an ErrorCard when /me failed with no data', async () => {
  (useMe as jest.Mock).mockReturnValue({ data: undefined, error: new Error('No me'), refetch: jest.fn() });
  (useDailyPortions as jest.Mock).mockReturnValue([]);
  await render(ui);
  expect(screen.getByText('No me')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Done today' })).toBeTruthy();
});

describe('Go further', () => {
  const lesson = { verseKey: '1:1', n: 1 };
  const labels = () =>
    within(screen.getByTestId('go-further'))
      .getAllByRole('button')
      .map((b) => b.props.accessibilityLabel);

  it('offers the next ayah, reciting from memory and a root, in that order', async () => {
    (useTodayCards as jest.Mock).mockReturnValue({ stats: null, lesson, reviewDue: 0, refetch: jest.fn() });
    (useRootOfTheDay as jest.Mock).mockReturnValue({ data: { letters: 'عون', meaning: ['help'], words: [] } });
    (useRoot as jest.Mock).mockReturnValue({ data: { letters: 'عون', occurrences: 11, meaning: [], forms: [] } });
    await render(ui);
    expect(screen.getByText('Go further')).toBeTruthy();
    expect(labels()).toEqual([
      'Learn this ayah, Continue Al-Fātiḥah · Ayah 1',
      'Recite it from memory, The app listens and follows you',
      'Follow a root, ع و ن appears 11 times in the Quran',
    ]);
    expect(useTodayCards).toHaveBeenCalledWith('l1', expect.objectContaining({ streak: expect.anything() }));
    expect(useRoot).toHaveBeenLastCalledWith('عون');
  });

  it('the lesson row opens the lesson for that ayah', async () => {
    (useTodayCards as jest.Mock).mockReturnValue({
      stats: null,
      lesson: { verseKey: '1:3', n: 3 },
      reviewDue: 0,
      refetch: jest.fn(),
    });
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: 'Learn this ayah, Continue Al-Fātiḥah · Ayah 3' }));
    expect(router.dismiss).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/practice/teacher-session?verseKey=1:3');
  });

  it('the recite row opens the Memorize tab', async () => {
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: /^Recite it from memory/ }));
    expect(router.dismiss).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith('/(tabs)/memorize');
  });

  it('the root row opens that root, and shows the letters alone until the count is known', async () => {
    (useRootOfTheDay as jest.Mock).mockReturnValue({ data: { letters: 'عون', meaning: [], words: [] } });
    await render(ui);
    await fireEvent.press(screen.getByRole('button', { name: 'Follow a root, ع و ن' }));
    expect(router.dismiss).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith(`/root/${encodeURIComponent('عون')}`);
  });

  it('leaves out the lesson when the course is complete and the root when there is none', async () => {
    (useRootOfTheDay as jest.Mock).mockReturnValue({ data: { letters: '', meaning: [], words: [] } });
    await render(ui);
    expect(labels()).toEqual(['Recite it from memory, The app listens and follows you']);
    expect(useRoot).toHaveBeenLastCalledWith('');
  });
});

describe('ways', () => {
  const mem = ['67:11', '67:12', '67:13'];
  const memSlice = { from: '67:11', to: '67:13', keys: mem, total: 3, done: mem, remaining: 0 };
  const settings = (ways: 'memorize' | 'either') => ({
    unit: 'ayahs' as const,
    amount: 10,
    reminderTime: null,
    ways,
    memorizeUnit: 'ayahs' as const,
    memorizeAmount: 3,
    memorizeStartPosition: null,
    timezone: 'Africa/Lagos', includeAdhkar: false,
  });

  it('says the day was done by memorizing and offers reading as an extra', async () => {
    const readSlice = { from: '67:1', to: '67:10', keys, total: 10, done: [], remaining: 10 };
    setup(['Aisha'], [dailyPortion(true, {
      settings: settings('either'),
      today: { date: '2026-11-09', amountDone: 0, completed: true, completedBy: 'memorize', memorizeDone: 3, adhkarMorning: false, adhkarEvening: false },
      portion: readSlice,
      memorize: memSlice,
    })]);
    await render(ui);
    expect(screen.getByText('3 ayat memorized today')).toBeTruthy();
    expect(screen.getByText('Al-Mulk, ayat 11 to 13')).toBeTruthy();
    expect(screen.getByTestId('done-by').props.children).toBe('Done by memorizing');
    await fireEvent.press(screen.getByRole('button', { name: 'Read more, as an extra' }));
    expect(router.push).toHaveBeenCalledWith('/reader/67?verse=1');
  });

  it('offers memorizing as an extra after reading, and none for a memorize-only day', async () => {
    setup(['Aisha'], [dailyPortion(true, {
      settings: settings('either'),
      today: { date: '2026-11-09', amountDone: 10, completed: true, completedBy: 'read', memorizeDone: 0, adhkarMorning: false, adhkarEvening: false },
      memorize: { ...memSlice, done: [], remaining: 3 },
    })]);
    await render(ui);
    expect(screen.getByTestId('done-by').props.children).toBe('Done by reading');
    await fireEvent.press(screen.getByRole('button', { name: 'Memorize more, as an extra' }));
    expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/memorize\/method\?.*daily=1/));
  });

  it('a memorize-only day has no extra', async () => {
    setup(['Aisha'], [dailyPortion(true, {
      settings: settings('memorize'),
      today: { date: '2026-11-09', amountDone: 0, completed: true, completedBy: 'memorize', memorizeDone: 3, adhkarMorning: false, adhkarEvening: false },
      portion: null,
      memorize: memSlice,
    })]);
    await render(ui);
    expect(screen.queryByTestId('done-extra')).toBeNull();
    expect(screen.getByText('3 ayat memorized today')).toBeTruthy();
  });
});
