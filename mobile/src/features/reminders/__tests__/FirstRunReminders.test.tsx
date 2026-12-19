import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { copy } from '../../../copy';
import { useWelcome } from '../../../state/welcome';
import { useAdhkarOfDay } from '../../adhkar/adhkarOfDay';
import { usePrayerSettings } from '../../prayer/settings';
import { useReminderPrefs } from '../prefs';
import { FirstRunReminders } from '../FirstRunReminders';
import { onboardingText as text } from '../../onboarding/onboardingText';

const mockAllow = jest.fn(async (_: { ask: boolean }) => true);
const mockLocate = jest.fn(async () => true);
let mockLearner: string | null = 'L1';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../../haptics', () => ({ haptics: { tick: jest.fn(), select: jest.fn() } }));
jest.mock('../../../notifications/permission', () => ({
  ensureNotificationPermission: (o: { ask: boolean }) => mockAllow(o),
}));
jest.mock('../../prayer/location', () => ({ requestPrayerLocation: () => mockLocate() }));
jest.mock('../../prayer/notifications', () => ({
  setPrayerNotificationsEnabled: async (s: { setNotificationsEnabled: (on: boolean) => void }, on: boolean) =>
    s.setNotificationsEnabled(on),
}));
jest.mock('../../onboarding/usePendingPortion', () => ({ usePendingPortion: () => undefined }));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: () => mockLearner }));

beforeEach(() => {
  jest.clearAllMocks();
  mockAllow.mockResolvedValue(true);
  mockLocate.mockResolvedValue(true);
  mockLearner = 'L1';
  useWelcome.setState({ done: true, remindersAsked: false, portionWish: false });
  usePrayerSettings.getState().setNotificationsEnabled(false);
  useReminderPrefs.setState({ byLearner: {} } as never);
  useAdhkarOfDay.setState({ enabled: false, asked: false });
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

  it('Use my location with both on asks for location and notifications and switches both reminders on', async () => {
    await render(<FirstRunReminders />);
    await fireEvent.press(screen.getByTestId('first-run-location'));
    expect(mockLocate).toHaveBeenCalledTimes(1);
    expect(mockAllow).toHaveBeenCalledWith({ ask: true });
    expect(usePrayerSettings.getState().notificationsEnabled).toBe(true);
    expect(usePrayerSettings.getState().useDeviceLocation).toBe(true);
    await waitFor(() => expect(portionOn('L1')).toBe(true));
    expect(screen.getByText(copy.firstRunDone)).toBeTruthy();
    expect(screen.getByTestId('first-run-summary')).toBeTruthy();
    expect(screen.getByText(text.placeExact)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('first-run-start'));
    expect(screen.queryByTestId('first-run-reminders')).toBeNull();
    expect(useWelcome.getState().remindersAsked).toBe(true);
  });

  it('says reminders are blocked when the phone refuses, and switches nothing on', async () => {
    mockAllow.mockResolvedValue(false);
    await render(<FirstRunReminders />);
    await fireEvent.press(screen.getByTestId('first-run-location'));
    expect(usePrayerSettings.getState().notificationsEnabled).toBe(false);
    expect(portionOn('L1')).toBeFalsy();
    expect(screen.getByText(copy.firstRunBlocked)).toBeTruthy();
  });

  it('with both switched off it asks for no notifications', async () => {
    await render(<FirstRunReminders />);
    await fireEvent(screen.getByTestId('first-run-salah'), 'valueChange', false);
    await fireEvent(screen.getByTestId('first-run-portion'), 'valueChange', false);
    await fireEvent.press(screen.getByTestId('first-run-location'));
    expect(mockAllow).not.toHaveBeenCalled();
    expect(screen.getByText(text.donePlaceReady)).toBeTruthy();
  });

  it('when location is refused it opens the city step with the reason', async () => {
    mockLocate.mockResolvedValue(false);
    await render(<FirstRunReminders />);
    await fireEvent.press(screen.getByTestId('first-run-location'));
    expect(screen.getByTestId('first-run-city-step')).toBeTruthy();
    expect(screen.getByText(text.cityNoteDenied)).toBeTruthy();
    expect(mockAllow).not.toHaveBeenCalled();
  });

  it('Choose my city: search, pick, Use <city> saves the city and lists it on the done sheet', async () => {
    await render(<FirstRunReminders />);
    await fireEvent.press(screen.getByTestId('first-run-city'));
    expect(screen.getByTestId('first-run-city-use').props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId('first-run-city-search'), 'lond');
    expect(screen.queryByTestId('first-run-city-mecca')).toBeNull();
    await fireEvent.press(screen.getByTestId('first-run-city-london'));
    expect(screen.getByText(text.cityUse('London'))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('first-run-city-use'));
    expect(usePrayerSettings.getState().cityId).toBe('london');
    expect(usePrayerSettings.getState().useDeviceLocation).toBe(false);
    expect(mockLocate).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByText(text.cityName('London', 'UK'))).toBeTruthy());
  });

  it('the city step goes back to the three choices', async () => {
    await render(<FirstRunReminders />);
    await fireEvent.press(screen.getByTestId('first-run-city'));
    await fireEvent.press(screen.getByTestId('first-run-city-back'));
    expect(screen.getByTestId('first-run-location')).toBeTruthy();
  });

  it('a guest keeps the daily portion wish for when they have a profile', async () => {
    mockLearner = null;
    await render(<FirstRunReminders />);
    await fireEvent.press(screen.getByTestId('first-run-location'));
    expect(useWelcome.getState().portionWish).toBe(true);
  });

  it('Not now asks the phone nothing, switches nothing on, and shows the done sheet', async () => {
    await render(<FirstRunReminders />);
    await fireEvent.press(screen.getByTestId('first-run-skip'));
    expect(useWelcome.getState().remindersAsked).toBe(true);
    expect(mockAllow).not.toHaveBeenCalled();
    expect(mockLocate).not.toHaveBeenCalled();
    expect(usePrayerSettings.getState().notificationsEnabled).toBe(false);
    expect(screen.getByText(copy.firstRunNone)).toBeTruthy();
    expect(screen.getByText(text.placeNotSet)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('first-run-start'));
    expect(screen.queryByTestId('first-run-reminders')).toBeNull();
  });
});

describe('adhkar of the day on the first-open pop-up', () => {
  it('is offered, off, and stays off when left alone', async () => {
    await render(<FirstRunReminders />);
    expect(screen.getByTestId('adhkar-of-day-card')).toBeTruthy();
    expect(screen.getByTestId('adhkar-of-day-switch').props.value).toBe(false);
    await fireEvent.press(screen.getByTestId('first-run-location'));
    expect(useAdhkarOfDay.getState().enabled).toBe(false);
    expect(useAdhkarOfDay.getState().asked).toBe(true);
  });

  it('switched on, it is turned on once the phone allows notifications, and the summary says so', async () => {
    await render(<FirstRunReminders />);
    await fireEvent(screen.getByTestId('adhkar-of-day-switch'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('first-run-location'));
    expect(useAdhkarOfDay.getState().enabled).toBe(true);
    expect(screen.getByLabelText(`${copy.adhkarOfDay.name}, ${copy.adhkarOfDay.rowOn}`)).toBeTruthy();
  });

  it('alone, it still asks the phone for notifications', async () => {
    await render(<FirstRunReminders />);
    await fireEvent(screen.getByTestId('first-run-salah'), 'valueChange', false);
    await fireEvent(screen.getByTestId('first-run-portion'), 'valueChange', false);
    await fireEvent(screen.getByTestId('adhkar-of-day-switch'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('first-run-location'));
    expect(mockAllow).toHaveBeenCalledWith({ ask: true });
    expect(useAdhkarOfDay.getState().enabled).toBe(true);
    expect(usePrayerSettings.getState().notificationsEnabled).toBe(false);
  });

  it('stays off when the phone refuses notifications', async () => {
    mockAllow.mockResolvedValue(false);
    await render(<FirstRunReminders />);
    await fireEvent(screen.getByTestId('adhkar-of-day-switch'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('first-run-location'));
    expect(useAdhkarOfDay.getState().enabled).toBe(false);
  });

  it('Not now leaves it off and never asks about it again', async () => {
    await render(<FirstRunReminders />);
    await fireEvent(screen.getByTestId('adhkar-of-day-switch'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('first-run-skip'));
    expect(useAdhkarOfDay.getState().enabled).toBe(false);
    expect(useAdhkarOfDay.getState().asked).toBe(true);
  });
});
