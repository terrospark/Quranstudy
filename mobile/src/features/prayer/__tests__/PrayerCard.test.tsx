import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { PrayerCard } from '../PrayerCard';
import { usePrayerSettings } from '../settings';
import { contrastRatio } from '../colours';
import { blend, withAlpha } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';
import { useInterfaceLanguage } from '../../../i18n/store';
import { useWelcome } from '../../../state/welcome';
import { latinWordsOn } from '../../../test-utils/spokenText';
import { PrayerCardSwift } from '../PrayerCardSwift';

jest.mock('../../../state/childPhone', () => ({ useSettingsClosed: () => false }));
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

it('washes the NEXT prayer with the custom accent, dimly, readable on it', async () => {
  usePrayerSettings.setState({
    colours: { accent: { h: 120, s: 1, b: 1 }, highlight: null, text: null },
  });
  await render(<PrayerCard />);

  const tile = screen.getByLabelText(/^Asr, next prayer, .+, in 1h$/);
  const wash = StyleSheet.flatten(tile.props.style).backgroundColor;
  expect(wash).toBe(blend('rgba(0,255,0,0.3)', palette('lapis', false).card));
  const ink = StyleSheet.flatten(screen.getByText('Asr').props.style).color;
  expect(contrastRatio(ink, wash)).toBeGreaterThanOrEqual(4.5);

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
  expect(router.navigate).toHaveBeenCalledWith('/prayer-settings');
});

it('fills only the next prayer; the others sit straight on the card', async () => {
  await render(<PrayerCard />);
  const j = palette('lapis', false);
  const next = screen.getByLabelText(/^Asr, next prayer/);
  expect(StyleSheet.flatten(next.props.style).backgroundColor).toBe(blend(withAlpha(j.gold, 0.3), j.card));
  expect(StyleSheet.flatten(screen.getByText('Asr').props.style).color).toBe(j.ink);
  const current = screen.getByLabelText(/^Dhuhr, /);
  expect(StyleSheet.flatten(current.props.style).backgroundColor).toBeUndefined();
  expect(contrastRatio(StyleSheet.flatten(screen.getByText('Fajr').props.style).color, j.card)).toBeGreaterThanOrEqual(4.5);
});

it('Qibla link opens the Qibla screen', async () => {
  await render(<PrayerCard />);
  const link = screen.getByRole('button', { name: 'Qibla' });
  expect(StyleSheet.flatten(link.props.style).minHeight).toBeGreaterThanOrEqual(44);
  await fireEvent.press(link);
  expect(router.navigate).toHaveBeenCalledWith('/prayer/qibla');
});

describe.each([
  ['native', PrayerCard],
  ['SwiftUI', PrayerCardSwift],
])('for someone who reads only Arabic (%s)', (_name, Card) => {
  beforeEach(() => {
    useWelcome.setState({ done: true });
    useInterfaceLanguage.setState({ account: 'ar', byLearner: {} });
  });
  afterEach(() => useInterfaceLanguage.setState({ account: null, byLearner: {} }));

  it('names the prayers and the times in Arabic, and leaves only the city as it is', async () => {
    await render(<Card />);
    for (const name of ['الفجر', 'الظهر', 'العصر', 'المغرب', 'العشاء']) expect(screen.getByText(name)).toBeTruthy();
    // The countdown in this test's data is written by hand.
    expect(latinWordsOn(screen.toJSON(), ['London', '1h'])).toEqual([]);
  });
});

it.each([['React Native', PrayerCard], ['SwiftUI', PrayerCardSwift]] as const)('%s card opens the mosque finder', async (_name, Card) => {
  (router.navigate as jest.Mock).mockClear();
  await render(<Card />);
  await fireEvent.press(screen.getByRole('button', { name: 'Mosques nearby' }));
  expect(router.navigate).toHaveBeenCalledWith('/prayer/mosques');
});
