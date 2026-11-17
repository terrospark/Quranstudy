import { render, screen } from '@testing-library/react-native';
import { PrayerCard } from '../PrayerCard';
import { usePrayerSettings } from '../settings';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../usePrayerData', () => ({
  usePrayerData: () => ({
    city: 'London',
    hijri: { formatted: '1 Ramadan' },
    currentPrayer: 'Dhuhr',
    times: {
      Fajr: new Date('2025-01-01T05:00:00Z'),
      Dhuhr: new Date('2025-01-01T12:00:00Z'),
      Asr: new Date('2025-01-01T15:00:00Z'),
      Maghrib: new Date('2025-01-01T18:00:00Z'),
      Isha: new Date('2025-01-01T20:00:00Z'),
    },
    nextPrayer: 'Asr',
    countdown: '1h',
    nextPrayerTime: new Date('2025-01-01T15:00:00Z'),
  }),
}));
jest.mock('../usePrayerNotificationSync', () => ({ usePrayerNotificationSync: jest.fn() }));

it('uses the custom accent for the current prayer and Qibla label', async () => {
  usePrayerSettings.setState({
    colours: { accent: { h: 120, s: 1, b: 1 }, highlight: null, text: null },
  });
  await render(<PrayerCard />);

  const activePrayer = screen.getByText('Dhuhr');
  const qibla = screen.getByText('Qibla');
  expect(activePrayer.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ color: '#00ff00' })]));
  expect(qibla.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ color: '#00ff00' })]));

  usePrayerSettings.setState({ colours: { accent: null, highlight: null, text: null } });
});
