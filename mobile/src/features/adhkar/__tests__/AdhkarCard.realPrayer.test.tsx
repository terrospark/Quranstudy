import { render, screen } from '@testing-library/react-native';
import { useInterfaceLanguage } from '../../../i18n/store';
import { useAdhkar } from '../../../state/adhkar';
import { resetPrayerClockForTests } from '../../prayer/prayerClock';
import { usePrayerSettings } from '../../prayer/settings';
import { AdhkarCard } from '../AdhkarCard';

// The card against the real prayer times, not a stand-in: the prayer feature keeps a city's clock
// reading in a Date's UTC fields, and the card once set those against the real clock as they were.
// East of Greenwich that made the morning read as before Fajr, and the card offered sleep.

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: false })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: false })),
  getCurrentPositionAsync: jest.fn(),
  Accuracy: { Balanced: 3 },
}));

const notTimers = ['nextTick', 'setImmediate', 'clearImmediate', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'performance', 'hrtime'] as const;

async function cardAt(cityId: string, instant: string): Promise<string> {
  jest.useFakeTimers({ doNotFake: [...notTimers], now: new Date(instant) });
  resetPrayerClockForTests();
  usePrayerSettings.setState({ useDeviceLocation: false, cityId });
  const view = await render(<AdhkarCard />);
  // The card's label is the book's name, then its one line.
  const line = String(screen.getByTestId('adhkar-card').props.accessibilityLabel).replace(/^Fortress of the Muslim, /, '');
  await view.unmount();
  return line;
}

beforeEach(() => {
  useAdhkar.setState({ progress: {}, lastOpened: null });
  useInterfaceLanguage.setState({ account: 'en', byLearner: {} });
});
afterEach(() => {
  resetPrayerClockForTests();
  jest.useRealTimers();
});

// Each row: a chosen city, a moment, the city's own clock at that moment, and what the card offers.
it.each([
  ['abu-dhabi', '2026-12-16T05:21:00Z', '09:21', /^Morning adhkar · /],
  ['abu-dhabi', '2026-12-16T03:00:00Z', '07:00', /^Morning adhkar · /],
  ['abu-dhabi', '2026-12-16T12:30:00Z', '16:30', /^Evening adhkar · /],
  ['abu-dhabi', '2026-12-16T18:00:00Z', '22:00', /^Before sleep · /],
  ['abu-dhabi', '2026-12-16T22:30:00Z', '02:30 next day', /^Before sleep · /],
  ['kano', '2026-12-16T08:00:00Z', '09:00', /^Morning adhkar · /],
  ['kano', '2026-12-16T21:30:00Z', '22:30', /^Before sleep · /],
  ['new-york', '2026-12-16T14:00:00Z', '09:00', /^Morning adhkar · /],
  ['new-york', '2026-12-16T21:00:00Z', '16:00', /^Evening adhkar · /],
  ['new-york', '2026-12-17T03:00:00Z', '22:00', /^Before sleep · /],
  ['london', '2026-06-16T08:00:00Z', '09:00 in summer time', /^Morning adhkar · /],
])('in %s at %s (%s on its clock)', async (cityId, instant, _clock, expected) => {
  expect(await cardAt(cityId, instant)).toMatch(expected);
});
