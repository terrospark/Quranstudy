import { fireEvent, render, screen } from '@testing-library/react-native';
import { haptics } from '../../../haptics';
import { useInterfaceLanguage } from '../../../i18n/store';
import { CounterDock } from '../CounterDock';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../haptics', () => ({ haptics: { reveal: jest.fn(), select: jest.fn(), tick: jest.fn(), success: jest.fn() } }));

const onTap = jest.fn();
const onUntap = jest.fn();
const onPrevious = jest.fn();
const onNext = jest.fn();
const dock = (over: Partial<Parameters<typeof CounterDock>[0]> = {}) => (
  <CounterDock steps={[33]} taps={3} onTap={onTap} onUntap={onUntap} onPrevious={onPrevious} onNext={onNext} bottomInset={34} {...over} />
);

beforeEach(() => {
  jest.clearAllMocks();
  useInterfaceLanguage.setState({ account: 'en', byLearner: {} });
});

it('counts on a tap and takes one back on a long press', async () => {
  await render(dock());
  await fireEvent.press(screen.getByTestId('adhkar-counter'));
  expect(onTap).toHaveBeenCalledTimes(1);
  await fireEvent(screen.getByTestId('adhkar-counter'), 'longPress');
  expect(onUntap).toHaveBeenCalledTimes(1);
});

it('turns the page either way, with one touch of haptics', async () => {
  await render(dock());
  await fireEvent.press(screen.getByRole('button', { name: /next/i }));
  await fireEvent.press(screen.getByRole('button', { name: /previous/i }));
  expect([onNext, onPrevious, haptics.select].map((f) => (f as jest.Mock).mock.calls.length)).toEqual([1, 1, 2]);
});

it('stops at the ends of the chapter', async () => {
  await render(dock({ onPrevious: null }));
  const previous = screen.getByRole('button', { name: /previous/i });
  expect(previous).toBeDisabled();
  await fireEvent.press(previous);
  expect(haptics.select).not.toHaveBeenCalled();
});

it('keeps its buttons above the home bar', async () => {
  await render(dock());
  expect(screen.getByTestId('adhkar-dock')).toHaveStyle({ paddingBottom: 34 + 12 });
});
