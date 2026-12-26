import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { PrayerCard } from '../PrayerCard';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('../../../state/childDevice', () => ({ useIsChildDevice: () => true }));
let mockClosed = true;
jest.mock('../../../state/childPhone', () => ({ useSettingsClosed: () => mockClosed }));
beforeEach(() => {
  mockClosed = true;
});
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

it("on a younger child's phone the city row is plain text: nothing to press, nowhere to go", async () => {
  (router.navigate as jest.Mock).mockClear();
  await render(<PrayerCard />);
  expect(screen.getByText(/^London, next is Asr at .+$/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: /change prayer settings/ })).toBeNull();
  await fireEvent.press(screen.getByText(/^London, next is Asr at .+$/));
  expect(router.navigate).not.toHaveBeenCalled();
});

it("does not offer the mosque finder on a child's phone", async () => {
  await render(<PrayerCard />);
  expect(screen.queryByText('Mosques nearby')).toBeNull();
});

it("a teenager's city row opens prayer settings, and the mosque finder stays away", async () => {
  mockClosed = false;
  (router.navigate as jest.Mock).mockClear();
  await render(<PrayerCard />);
  await fireEvent.press(screen.getByRole('button', { name: /change prayer settings/ }));
  expect(router.navigate).toHaveBeenCalledWith('/prayer-settings');
  expect(screen.queryByText('Mosques nearby')).toBeNull();
});
