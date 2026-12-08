import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { PrayerCard } from '../PrayerCard';
import { usePrayerSettings } from '../settings';
import { contrastRatio } from '../colours';
import { palette } from '../../../theme/palettes';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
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

it('fills the NEXT prayer with the custom accent, readable on it', async () => {
  usePrayerSettings.setState({
    colours: { accent: { h: 120, s: 1, b: 1 }, highlight: null, text: null },
  });
  await render(<PrayerCard />);

  const tile = screen.getByLabelText(/^Asr, next prayer, .+, in 1h$/);
  expect(StyleSheet.flatten(tile.props.style).backgroundColor).toBe('#00ff00');
  const ink = StyleSheet.flatten(screen.getByText('Asr').props.style).color;
  expect(contrastRatio(ink, '#00ff00')).toBeGreaterThanOrEqual(4.5);

  usePrayerSettings.setState({ colours: { accent: null, highlight: null, text: null } });
});

it('is titled Prayer times, says the city and the next prayer, and keeps the five times on one line each', async () => {
  await render(<PrayerCard />);
  expect(screen.getByText('Prayer times')).toBeTruthy();
  expect(screen.getByText(/^London, next is Asr at .+$/)).toBeTruthy();
  for (const name of ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']) expect(screen.getByText(name).props.numberOfLines).toBe(1);
  // The board has no countdown pill, hijri date or method footnote on the card.
  expect(screen.queryByText('in 1h')).toBeNull();
  expect(screen.queryByText(/1 Ramadan/)).toBeNull();
});

it('the title opens the prayer settings', async () => {
  await render(<PrayerCard />);
  await fireEvent.press(screen.getByRole('button', { name: 'Prayer times for London, change prayer settings' }));
  expect(router.navigate).toHaveBeenCalledWith('/settings');
});

it('tints every prayer and fills the next one, as the board draws them', async () => {
  await render(<PrayerCard />);
  const j = palette('lapis', false);
  const next = screen.getByLabelText(/^Asr, next prayer/);
  expect(StyleSheet.flatten(next.props.style).backgroundColor).toBe(j.buttonFill);
  expect(StyleSheet.flatten(screen.getByText('Asr').props.style).color).toBe(j.buttonInk);
  const current = screen.getByLabelText(/^Dhuhr, /);
  expect(StyleSheet.flatten(current.props.style).backgroundColor).toBe(j.tintFill);
  expect(contrastRatio(StyleSheet.flatten(screen.getByText('Fajr').props.style).color, j.tintFill)).toBeGreaterThanOrEqual(4.5);
});

it('Qibla link opens the Qibla screen', async () => {
  await render(<PrayerCard />);
  const link = screen.getByRole('button', { name: 'Qibla' });
  expect(StyleSheet.flatten(link.props.style).minHeight).toBeGreaterThanOrEqual(44);
  await fireEvent.press(link);
  expect(router.navigate).toHaveBeenCalledWith('/prayer/qibla');
});
