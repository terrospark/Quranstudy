import { fireEvent, render, screen } from '@testing-library/react-native';
import PortionTodayRoute from '../../app/portion/today';
import { useActiveLearnerId, useChapters, useDailyPortion } from '../../src/api/queries';
import { useChildDevice } from '../../src/state/childDevice';
import { copy } from '../../src/copy';

const mockPush = jest.fn();
const mockDismiss = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockParams }));
jest.mock('../../src/navigation/router', () => ({
  router: {
    canGoBack: () => true,
    canDismiss: () => true,
    dismiss: (...a: unknown[]) => mockDismiss(...a),
    back: jest.fn(),
    replace: jest.fn(),
    push: (...a: unknown[]) => mockPush(...a),
  },
}));
jest.mock('../../src/haptics', () => ({ haptics: { select: jest.fn(), success: jest.fn(), warn: jest.fn() } }));
jest.mock('../../src/api/queries', () => ({
  useChapters: jest.fn(),
  useDailyPortion: jest.fn(),
  useActiveLearnerId: jest.fn(),
}));

const slice = (keys: string[], done: string[] = []) => ({
  from: keys[0],
  to: keys[keys.length - 1],
  keys,
  total: keys.length,
  done,
  remaining: keys.length - done.length,
});
const state = (over: object = {}) => ({
  settings: {
    unit: 'ayahs',
    amount: 4,
    ways: 'either',
    memorizeUnit: 'ayahs',
    memorizeAmount: 3,
    memorizeStartPosition: null,
    reminderTime: null,
    timezone: 'UTC',
  },
  today: { date: '2026-12-20', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0 },
  streak: { current: 0, longest: 0 },
  portion: slice(['2:1', '2:2', '2:3', '2:4']),
  memorize: slice(['3:1', '3:2', '3:3']),
  portionError: null,
  ...over,
});
const having = (s: object) => (useDailyPortion as jest.Mock).mockReturnValue({ data: s, error: null, refetch: jest.fn() });

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  useChildDevice.setState({ learnerId: null });
  (useActiveLearnerId as jest.Mock).mockReturnValue('l1');
  (useChapters as jest.Mock).mockReturnValue({
    data: [
      { id: 2, nameSimple: 'Al-Baqarah' },
      { id: 3, nameSimple: 'Ali Imran' },
    ],
  });
});

it('shows both ways with the slice and progress of each', async () => {
  having(state());
  await render(<PortionTodayRoute />);
  expect(screen.getByRole('header', { name: 'How will you finish today?' })).toBeTruthy();
  expect(screen.getByText('Al-Baqarah 1 to 4')).toBeTruthy();
  expect(screen.getByText('0 of 4 ayat read today')).toBeTruthy();
  expect(screen.getByText('Ali Imran 1 to 3')).toBeTruthy();
  expect(screen.getByText('0 of 3 ayat memorized today')).toBeTruthy();
  expect(screen.queryByText('Closest to done')).toBeNull();
});

it('Read goes to the first unread ayah', async () => {
  having(state({ portion: slice(['2:1', '2:2', '2:3', '2:4'], ['2:1']) }));
  await render(<PortionTodayRoute />);
  await fireEvent.press(screen.getByRole('button', { name: 'Continue reading' }));
  expect(mockPush).toHaveBeenCalledWith('/reader/2?verse=2');
});

it('Memorize opens the memorize screen', async () => {
  having(state());
  await render(<PortionTodayRoute />);
  await fireEvent.press(screen.getByRole('button', { name: 'Start memorizing' }));
  expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/^\/memorize\/method\?.*daily=1/));
});

// This page is a sheet and the reader and the memorize screen are full screens. Opened while the
// sheet is up they open underneath it, and the sheet stays on top (seen on an iPad).
it.each([
  ['Start reading', '/reader/2?verse=1'],
  ['Start memorizing', expect.stringMatching(/^\/memorize\/method\?/)],
])('%s closes the sheet first, then opens the screen', async (button, path) => {
  having(state());
  await render(<PortionTodayRoute />);
  await fireEvent.press(screen.getByRole('button', { name: button as string }));
  expect(mockDismiss).toHaveBeenCalledTimes(1);
  expect(mockPush).toHaveBeenCalledWith(path);
  expect(mockDismiss.mock.invocationCallOrder[0]).toBeLessThan(mockPush.mock.invocationCallOrder[0]!);
});

it('a way that is finished shows a tick in its ring, and one that is not shows none', async () => {
  having(state({ portion: slice(['2:1', '2:2', '2:3', '2:4'], ['2:1', '2:2', '2:3', '2:4']) }));
  await render(<PortionTodayRoute />);
  expect(screen.getByTestId('way-finished-read')).toBeTruthy();
  expect(screen.queryByTestId('way-finished-memorize')).toBeNull();
});

it('marks the way that is nearer to done', async () => {
  having(state({ memorize: slice(['3:1', '3:2', '3:3'], ['3:1', '3:2']) }));
  await render(<PortionTodayRoute />);
  expect(screen.getByTestId('badge-memorize').props.children).toBe('Closest to done');
  expect(screen.queryByTestId('badge-read')).toBeNull();
});

it('says which way finished the day and offers the other as an extra', async () => {
  having(
    state({
      today: { date: 'd', amountDone: 0, completed: true, completedBy: 'memorize', memorizeDone: 3 },
      memorize: slice(['3:1', '3:2', '3:3'], ['3:1', '3:2', '3:3']),
    }),
  );
  await render(<PortionTodayRoute />);
  expect(screen.getByRole('header', { name: 'Done by memorizing' })).toBeTruthy();
  expect(screen.getByTestId('badge-memorize').props.children).toBe('Finished');
  expect(screen.getByTestId('badge-read').props.children).toBe('Extra for today');
  expect(screen.getByRole('button', { name: 'Read more, as an extra' })).toBeTruthy();
});

it('links to change the Daily Portion', async () => {
  having(state());
  await render(<PortionTodayRoute />);
  await fireEvent.press(screen.getByRole('link', { name: 'Change my Daily Portion' }));
  expect(mockPush).toHaveBeenCalledWith('/portion');
});

describe('Change my Daily Portion', () => {
  it('opens the settings page for the same Learner', async () => {
    mockParams = { id: 'l7' };
    having(state());
    await render(<PortionTodayRoute />);
    await fireEvent.press(screen.getByRole('link', { name: copy.portionChange }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/portion', params: { id: 'l7' } });
  });

  it('opens it for the active Learner when no id is given', async () => {
    having(state());
    await render(<PortionTodayRoute />);
    await fireEvent.press(screen.getByRole('link', { name: copy.portionChange }));
    expect(mockPush).toHaveBeenCalledWith('/portion');
  });

  it('is not offered on a Child Device, where the page is closed', async () => {
    useChildDevice.setState({ learnerId: 'l1' });
    having(state());
    await render(<PortionTodayRoute />);
    expect(screen.queryByRole('link', { name: copy.portionChange })).toBeNull();
    expect(screen.getByText('Al-Baqarah 1 to 4')).toBeTruthy();
  });
});
