import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { copy } from '../../../copy';
import { useWelcome } from '../../../state/welcome';
import { usePrayerSettings } from '../../prayer/settings';
import { useReminderPrefs } from '../prefs';
import { FirstRunReminders } from '../FirstRunReminders';

const mockAllow = jest.fn(async (_: { ask: boolean }) => true);
const mockLocate = jest.fn(async () => true);
let mockLearner: string | null = 'L1';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../haptics', () => ({ haptics: { tick: jest.fn(), select: jest.fn() } }));
jest.mock('../../../notifications/permission', () => ({
  ensureNotificationPermission: (o: { ask: boolean }) => mockAllow(o),
}));
jest.mock('../../prayer/location', () => ({ requestPrayerLocation: () => mockLocate() }));
jest.mock('../../prayer/notifications', () => ({
  setPrayerNotificationsEnabled: async (s: { setNotificationsEnabled: (on: boolean) => void }, on: boolean) =>
    s.setNotificationsEnabled(on),
}));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: () => mockLearner }));
jest.mock('../../settings/PrayerSettings', () => ({ CityPicker: () => null }));

beforeEach(() => {
  jest.clearAllMocks();
  mockAllow.mockResolvedValue(true);
  mockLocate.mockResolvedValue(true);
  mockLearner = 'L1';
  useWelcome.setState({ done: true, remindersAsked: false, portionWish: false });
  usePrayerSettings.getState().setNotificationsEnabled(false);
  useReminderPrefs.setState({ byLearner: {} } as never);
});

const portionOn = (id: string) => useReminderPrefs.getState().byLearner?.[id]?.portion?.enabled;

describe('first-open reminders pop-up', () => {
  it('stays away until the welcome is done, and once it has been answered', async () => {
    useWelcome.setState({ done: false });
    await render(<FirstRunReminders />);
    expect(screen.queryByTestId('first-run-reminders')).toBeNull();
    useWelcome.setState({ done: true, remindersAsked: true });
    await render(<FirstRunReminders />);
    expect(screen.queryByTestId('first-run-reminders')).toBeNull();
  });

  it('Continue with both on asks for location and notifications and switches both reminders on', async () => {
    await render(<FirstRunReminders />);
    await fireEvent.press(screen.getByTestId('first-run-continue'));
    expect(mockLocate).toHaveBeenCalledTimes(1);
    expect(mockAllow).toHaveBeenCalledWith({ ask: true });
    expect(usePrayerSettings.getState().notificationsEnabled).toBe(true);
    expect(usePrayerSettings.getState().useDeviceLocation).toBe(true);
    await waitFor(() => expect(portionOn('L1')).toBe(true));
    await waitFor(() => expect(screen.getByText(copy.firstRunDone)).toBeTruthy());
  });

  it('says reminders are blocked when the phone refuses, and switches nothing on', async () => {
    mockAllow.mockResolvedValue(false);
    await render(<FirstRunReminders />);
    await fireEvent.press(screen.getByTestId('first-run-continue'));
    expect(usePrayerSettings.getState().notificationsEnabled).toBe(false);
    expect(portionOn('L1')).toBeFalsy();
    expect(screen.getByText(copy.firstRunBlocked)).toBeTruthy();
  });

  it('with both switched off it asks the phone for nothing', async () => {
    await render(<FirstRunReminders />);
    await fireEvent(screen.getByTestId('first-run-salah'), 'valueChange', false);
    await fireEvent(screen.getByTestId('first-run-portion'), 'valueChange', false);
    await fireEvent.press(screen.getByTestId('first-run-continue'));
    expect(mockLocate).not.toHaveBeenCalled();
    expect(mockAllow).not.toHaveBeenCalled();
    expect(screen.getByText(copy.firstRunNone)).toBeTruthy();
  });

  it('a guest keeps the daily portion wish for when they have a profile', async () => {
    mockLearner = null;
    await render(<FirstRunReminders />);
    await fireEvent.press(screen.getByTestId('first-run-continue'));
    expect(useWelcome.getState().portionWish).toBe(true);
  });

  it('Not now closes it for good without asking the phone', async () => {
    await render(<FirstRunReminders />);
    await fireEvent.press(screen.getByTestId('first-run-skip'));
    expect(useWelcome.getState().remindersAsked).toBe(true);
    expect(mockAllow).not.toHaveBeenCalled();
  });
});
