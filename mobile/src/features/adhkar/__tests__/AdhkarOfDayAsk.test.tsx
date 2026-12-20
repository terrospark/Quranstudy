import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { MAX_FONT_SCALE } from '../../../theme/type';
import { useIsChildDevice } from '../../../state/childDevice';
import { useWelcome } from '../../../state/welcome';
import { AdhkarOfDayAsk } from '../AdhkarOfDayAsk';
import { useAdhkarOfDay } from '../adhkarOfDay';

const mockAllow = jest.fn(async (_: { ask: boolean }) => true);

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../../haptics', () => ({ haptics: { tick: jest.fn(), select: jest.fn(), success: jest.fn() } }));
jest.mock('../../../notifications/permission', () => ({
  ensureNotificationPermission: (o: { ask: boolean }) => mockAllow(o),
}));
jest.mock('../../../state/childDevice', () => ({ useIsChildDevice: jest.fn(() => false) }));

const child = useIsChildDevice as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockAllow.mockResolvedValue(true);
  child.mockReturnValue(false);
  useWelcome.setState({ done: true, remindersAsked: true });
  useAdhkarOfDay.setState({ enabled: false, asked: false, hydrated: true });
});

describe('the one-time adhkar of the day question', () => {
  it('is put to someone who set the app up before it existed', async () => {
    await render(<AdhkarOfDayAsk />);
    expect(screen.getByTestId('adhkar-of-day-ask')).toBeTruthy();
    expect(screen.getByTestId('adhkar-of-day-card')).toBeTruthy();
  });

  it('caps every line at the app text scale', async () => {
    await render(<AdhkarOfDayAsk />);
    const lines = screen.getAllByText(/.+/);
    // The question, its lead and note, two buttons, and the sample notification.
    expect(lines.length).toBeGreaterThanOrEqual(8);
    for (const text of lines) expect(text.props.maxFontSizeMultiplier).toBe(MAX_FONT_SCALE);
  });

  it.each([
    ['the welcome is not done', () => useWelcome.setState({ done: false })],
    ['the first-run reminders are still to come', () => useWelcome.setState({ remindersAsked: false })],
    ['it has been asked already', () => useAdhkarOfDay.setState({ asked: true })],
    ['it is already on', () => useAdhkarOfDay.setState({ enabled: true })],
    ['saved choices are not read back yet', () => useAdhkarOfDay.setState({ hydrated: false })],
    ['the device is a child’s', () => child.mockReturnValue(true)],
  ])('stays away when %s', async (_, arrange) => {
    arrange();
    await render(<AdhkarOfDayAsk />);
    expect(screen.queryByTestId('adhkar-of-day-ask')).toBeNull();
  });

  it('Turn on asks the phone, switches it on and says so, then Done closes it for good', async () => {
    await render(<AdhkarOfDayAsk />);
    await fireEvent.press(screen.getByTestId('adhkar-of-day-ask-on'));
    expect(mockAllow).toHaveBeenCalledWith({ ask: true });
    expect(useAdhkarOfDay.getState()).toMatchObject({ enabled: true, asked: true });
    await fireEvent.press(screen.getByTestId('adhkar-of-day-ask-done'));
    expect(screen.queryByTestId('adhkar-of-day-ask')).toBeNull();
  });

  it('when the phone refuses it stays off, says why, and is not asked again', async () => {
    mockAllow.mockResolvedValue(false);
    await render(<AdhkarOfDayAsk />);
    await fireEvent.press(screen.getByTestId('adhkar-of-day-ask-on'));
    expect(useAdhkarOfDay.getState()).toMatchObject({ enabled: false, asked: true });
    expect(screen.getByTestId('adhkar-of-day-ask-done')).toBeTruthy();
  });

  it('Not now leaves it off, asks the phone nothing, and is not asked again', async () => {
    await render(<AdhkarOfDayAsk />);
    await fireEvent.press(screen.getByTestId('adhkar-of-day-ask-skip'));
    expect(mockAllow).not.toHaveBeenCalled();
    expect(useAdhkarOfDay.getState()).toMatchObject({ enabled: false, asked: true });
    expect(screen.queryByTestId('adhkar-of-day-ask')).toBeNull();
  });
});

describe('the sample notification card', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('turns through a morning, after-Fajr, evening and before-sleep sample', async () => {
    await render(<AdhkarOfDayAsk />);
    const title = () => screen.getByTestId('adhkar-of-day-preview-title').props.children as string;
    const seen = [title()];
    for (let i = 0; i < 3; i++) {
      await act(async () => {
        jest.advanceTimersByTime(3200 + 600);
      });
      seen.push(title());
    }
    expect(new Set(seen).size).toBe(4);
  });

  it('a dot shows its own sample', async () => {
    await render(<AdhkarOfDayAsk />);
    await fireEvent.press(screen.getByTestId('adhkar-of-day-dot-sleep'));
    expect(screen.getByTestId('adhkar-of-day-dot-sleep').props.accessibilityState).toMatchObject({ selected: true });
  });
});
