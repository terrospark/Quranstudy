import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { useInterfaceLanguage } from '../../../i18n/store';
import { AdhkarSwift } from '../../../screens/today/cards';
import { localDay, progressKey, useAdhkar } from '../../../state/adhkar';
import { useLearner } from '../../../state/learner';
import { AdhkarCard } from '../AdhkarCard';
import { chapterById, stepsFor, visibleItems } from '../logic';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));

const at = (h: number, m = 0) => new Date(2026, 11, 15, h, m);
const TIMES = { Fajr: at(5, 30), Dhuhr: at(12, 15), Asr: at(15, 0), Maghrib: at(17, 40), Isha: at(19, 10) };

let mockPrayer: () => unknown = () => ({ times: TIMES, now: at(8) });
jest.mock('../../prayer/usePrayerData', () => ({ usePrayerData: () => mockPrayer() }));

const morning = visibleItems(chapterById(27)!, 'morning');
const total = (steps: number[]) => steps.reduce((a, b) => a + b, 0);

beforeEach(() => {
  jest.clearAllMocks();
  mockPrayer = () => ({ times: TIMES, now: at(8) });
  useAdhkar.setState({ progress: {}, lastOpened: null });
  useInterfaceLanguage.setState({ account: 'en', byLearner: {} });
});

it('at 08:00 offers the morning adhkar with how many are done', async () => {
  await render(<AdhkarCard />);
  expect(screen.getByText('Fortress of the Muslim')).toBeTruthy();
  expect(screen.getByText('حصن المسلم')).toBeTruthy();
  expect(screen.getByText(`Morning adhkar · 0 of ${morning.length}`)).toBeTruthy();
  expect(screen.queryByTestId('adhkar-card-done')).toBeNull();
});

it('sets the Arabic title in the lesson face, tall enough that iOS does not clip it', async () => {
  await render(<AdhkarCard />);
  const style = StyleSheet.flatten(screen.getByText('حصن المسلم').props.style);
  expect(style.fontFamily).toBe('ScheherazadeNew');
  expect(style.lineHeight).toBeGreaterThanOrEqual(Math.ceil(style.fontSize * 2.04));
});

it('says plainly when every morning dhikr is done, with a check and nothing more', async () => {
  const key = progressKey(localDay(at(8)), 27, 'morning');
  useAdhkar.setState({ progress: { [key]: Object.fromEntries(morning.map((i) => [i.id, total(stepsFor(i, 'morning'))])) } });
  await render(<AdhkarCard />);
  expect(screen.getByText('Morning adhkar done')).toBeTruthy();
  expect(screen.getByTestId('adhkar-card-done')).toBeTruthy();
  expect(screen.queryByText(/of \d+/)).toBeNull();
  expect(screen.queryByText(/!/)).toBeNull();
});

it('counts a part-done morning from the store', async () => {
  const key = progressKey(localDay(at(8)), 27, 'morning');
  const [first, second] = morning;
  useAdhkar.setState({ progress: { [key]: { [first!.id]: total(stepsFor(first!, 'morning')), [second!.id]: 0 } } });
  await render(<AdhkarCard />);
  expect(screen.getByText(`Morning adhkar · 1 of ${morning.length}`)).toBeTruthy();
});

it('a tap opens chapter 27 in the morning slot', async () => {
  await render(<AdhkarCard />);
  await fireEvent.press(screen.getByRole('button'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/adhkar/[id]', params: { id: '27', slot: 'morning' } });
});

it('a long press opens the whole book', async () => {
  await render(<AdhkarCard />);
  await fireEvent(screen.getByRole('button'), 'longPress');
  expect(router.push).toHaveBeenCalledWith('/adhkar');
});

it('before sleep opens chapter 28 without a slot', async () => {
  mockPrayer = () => ({ times: TIMES, now: at(22) });
  await render(<AdhkarCard />);
  expect(screen.getByText(/^Before sleep · 0 of \d+$/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/adhkar/[id]', params: { id: '28' } });
});

it('without prayer times and nothing opened yet, offers the book: 132 chapters', async () => {
  mockPrayer = () => ({ times: null, now: at(8) });
  await render(<AdhkarCard />);
  expect(screen.getByText('132 chapters')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button'));
  expect(router.push).toHaveBeenCalledWith('/adhkar');
});

it('without prayer times, offers the last chapter opened', async () => {
  mockPrayer = () => ({ times: null, now: at(8) });
  useAdhkar.setState({ lastOpened: 1 });
  await render(<AdhkarCard />);
  expect(screen.getByText(/^Supplications for when you wake up · 0 of \d+$/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button'));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/adhkar/[id]', params: { id: '1' } });
});

it('still shows when the prayer data throws or comes back empty', async () => {
  mockPrayer = () => {
    throw new Error('no location');
  };
  const first = await render(<AdhkarCard />);
  expect(screen.getByText('132 chapters')).toBeTruthy();
  await first.unmount();

  mockPrayer = () => ({ times: { Fajr: undefined, Dhuhr: new Date(Number.NaN) }, now: undefined });
  const second = await render(<AdhkarCard />);
  expect(screen.getByText('132 chapters')).toBeTruthy();
  await second.unmount();

  mockPrayer = () => undefined;
  await render(<AdhkarCard />);
  expect(screen.getByText('132 chapters')).toBeTruthy();
});

it('shows for a guest with no Learner', async () => {
  useLearner.setState({ learnerId: null });
  await render(<AdhkarCard />);
  expect(screen.getByText(`Morning adhkar · 0 of ${morning.length}`)).toBeTruthy();
});

it('ar interface: the Arabic title comes first, once, and the row reads right to left', async () => {
  useInterfaceLanguage.setState({ account: 'ar' });
  await render(<AdhkarCard />);
  const button = screen.getByRole('button');
  expect(button.props.accessibilityLabel).toMatch(/^حصن المسلم، /);
  expect(screen.getAllByText('حصن المسلم')).toHaveLength(1);
  expect(screen.queryByText('Fortress of the Muslim')).toBeNull();
  expect(screen.getByText(`أذكار الصباح · 0 من ${morning.length}`)).toBeTruthy();
  expect(StyleSheet.flatten(screen.getByTestId('adhkar-card-row').props.style).direction).toBe('rtl');
});

it('the SwiftUI card says the same and opens the same chapter', async () => {
  await render(<AdhkarSwift />);
  expect(screen.getByText(`Morning adhkar · 0 of ${morning.length}`)).toBeTruthy();
  const button = screen.getByRole('button', { name: `Fortress of the Muslim, Morning adhkar · 0 of ${morning.length}` });
  await fireEvent.press(button);
  expect(router.push).toHaveBeenCalledWith({ pathname: '/adhkar/[id]', params: { id: '27', slot: 'morning' } });
});
