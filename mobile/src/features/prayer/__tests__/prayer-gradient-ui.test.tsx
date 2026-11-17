import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { PrayerCard } from '../PrayerCard';
import { usePrayerSettings } from '../settings';
import { usePrayerData } from '../usePrayerData';
import { PrayerSettingsPanel } from '../../settings/PrayerSettings';

jest.mock('../usePrayerData', () => ({ usePrayerData: jest.fn() }));
jest.mock('../usePrayerNotificationSync', () => ({ usePrayerNotificationSync: jest.fn() }));
jest.mock('../location', () => ({
  usePrayerLocation: () => ({ status: 'denied', request: jest.fn() }),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeEach(() => {
  usePrayerSettings.setState({ gradient: 'default' });
  (usePrayerData as jest.Mock).mockReturnValue({
    currentPrayer: 'Asr',
    city: 'London',
    hijri: { formatted: '12 Ramadan 1447' },
    times: {
      Fajr: new Date('2026-11-17T05:00:00'),
      Dhuhr: new Date('2026-11-17T12:00:00'),
      Asr: new Date('2026-11-17T15:00:00'),
      Maghrib: new Date('2026-11-17T18:00:00'),
      Isha: new Date('2026-11-17T20:00:00'),
    },
    nextPrayer: 'Maghrib',
    countdown: '1h 0m',
    nextPrayerTime: new Date('2026-11-17T18:00:00'),
  });
});

describe('prayer gradient UI', () => {
  it('renders the selected gradient and readable preset text on the prayer card', async () => {
    usePrayerSettings.setState({ gradient: 'ocean' });
    await render(<PrayerCard />);

    const card = screen.getByTestId('prayer-card');
    expect(StyleSheet.flatten(card.props.style).backgroundColor).toBe('transparent');
    expect(StyleSheet.flatten(screen.getByText('Prayer times').props.style).color).toBe('#101820');
    expect(screen.getByRole('button', { name: 'Open Qibla compass' })).toBeTruthy();
    expect(screen.getByText(/Maghrib in 1h 0m/)).toBeTruthy();
  });

  it('updates the persisted settings store when a gradient swatch is pressed', async () => {
    await render(<PrayerSettingsPanel />);
    const ocean = screen.getByRole('radio', { name: 'Ocean gradient' });

    await fireEvent.press(ocean);

    expect(usePrayerSettings.getState().gradient).toBe('ocean');
    expect(screen.getByTestId('prayer-gradient-ocean').props.accessibilityState).toEqual({ selected: true });
  });
});
