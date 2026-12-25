import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { AppState, Linking } from 'react-native';
import { api, ApiError } from '../../../api/client';
import { MosquesScreen } from '../MosquesScreen';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(async () => true),
}));
jest.mock('../../prayer/location', () => ({
  // As the real one: the phone's last position unless told to leave it out.
  selectedPrayerLocation: (current?: null) =>
    current === null ? { latitude: 51.5074, longitude: -0.1278, name: 'London (approx.)' } : { latitude: 52.2053, longitude: 0.1218, name: 'Cambridge' },
}));
jest.mock('../../../api/client', () => ({ ...jest.requireActual('../../../api/client'), api: jest.fn() }));

const loc = Location as jest.Mocked<typeof Location>;
const mockApi = api as jest.Mock;
const allowed = (granted: boolean, canAskAgain = true) => ({ granted, canAskAgain }) as Location.LocationPermissionResponse;
const phoneAt = (latitude: number, longitude: number) => loc.getCurrentPositionAsync.mockResolvedValue({ coords: { latitude, longitude } } as Location.LocationObject);

const EAST = { id: 'n1', name: 'East Mosque', address: '1 High Street', lat: 51.5, lon: 0.02 };
const NORTH = { id: 'w2', name: null, address: null, lat: 51.51, lon: 0 };

let client: QueryClient;
const open = () =>
  render(
    <QueryClientProvider client={client}>
      <MosquesScreen />
    </QueryClientProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  loc.getForegroundPermissionsAsync.mockResolvedValue(allowed(true));
  loc.hasServicesEnabledAsync.mockResolvedValue(true);
  phoneAt(51.500123, 0.000456);
  mockApi.mockResolvedValue({ mosques: [EAST, NORTH] });
});
afterEach(() => client.clear());

it('lists the nearest first, measured on the phone, and never invents a name', async () => {
  await open();
  await screen.findByText('East Mosque');
  const names = screen.getAllByText(/^(East Mosque|Mosque \(name not on the map\))$/).map((n) => n.props.children);
  expect(names).toEqual(['Mosque (name not on the map)', 'East Mosque']);
  expect(screen.getByText('1.1 km north')).toBeTruthy();
  expect(screen.getByText('1.4 km east')).toBeTruthy();
  expect(screen.getByText(/OpenStreetMap contributors/)).toBeTruthy();
});

it('names Geoapify beside the list only when the list came from it', async () => {
  await open();
  await screen.findByText('East Mosque');
  expect(screen.queryByText('Powered by Geoapify')).toBeNull();
  await screen.unmount();
  client.clear();
  mockApi.mockResolvedValue({ mosques: [EAST], credit: 'geoapify' });
  await open();
  await fireEvent.press(await screen.findByText('Powered by Geoapify'));
  expect(Linking.openURL).toHaveBeenCalledWith('https://www.geoapify.com/');
});

it('sends only the rough place, and does not say who is asking', async () => {
  await open();
  await screen.findByText('East Mosque');
  expect(mockApi).toHaveBeenCalledTimes(1);
  expect(mockApi).toHaveBeenCalledWith('/v1/mosques/nearby', expect.objectContaining({ body: { lat: 51.5, lon: 0 }, anonymous: true, method: 'POST' }));
});

it('opens the way to a mosque', async () => {
  await open();
  await fireEvent.press(await screen.findByLabelText('Directions to East Mosque'));
  expect(Linking.openURL).toHaveBeenCalledWith(expect.stringContaining('51.5,0.02'));
});

it('without permission, searches from the prayer city and asks only when tapped', async () => {
  loc.getForegroundPermissionsAsync.mockResolvedValue(allowed(false));
  await open();
  expect(await screen.findByText('Distances are from the middle of London, in a straight line.')).toBeTruthy();
  expect(loc.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  loc.requestForegroundPermissionsAsync.mockResolvedValue(allowed(true));
  await fireEvent.press(screen.getByText('Use my location'));
  expect(await screen.findByText('Distances are from where you are, in a straight line.')).toBeTruthy();
  expect(screen.queryByText('Use my location')).toBeNull();
});

it('sends a Learner who refused for good to the settings', async () => {
  loc.getForegroundPermissionsAsync.mockResolvedValue(allowed(false, false));
  await open();
  await waitFor(() => expect(screen.getByText(/middle of London/)).toBeTruthy());
  expect(screen.queryByText('Use my location')).toBeNull();
  await fireEvent.press(screen.getAllByRole('button').find((b) => b.props.accessibilityLabel !== 'Back')!);
  expect(Linking.openSettings).toHaveBeenCalled();
});

it('falls back to the city when the phone cannot be found', async () => {
  loc.getCurrentPositionAsync.mockRejectedValue(new Error('location services are off'));
  await open();
  expect(await screen.findByText(/middle of London/)).toBeTruthy();
  expect(await screen.findByText('East Mosque')).toBeTruthy();
});

it.each([
  ['none listed', () => mockApi.mockResolvedValue({ mosques: [] }), /No mosque is listed on OpenStreetMap/],
  ['the map is down', () => mockApi.mockRejectedValue(new ApiError(503, 'mosques_unavailable', 'x')), /can't be looked up right now/],
  ['offline', () => mockApi.mockRejectedValue(new ApiError(0, 'offline', 'x')), /Connect to the internet/],
])('says which it is: %s, and offers another try and the maps app', async (_name, set, words) => {
  set();
  await open();
  expect(await screen.findByText(words)).toBeTruthy();
  await fireEvent.press(screen.getByText('Search in Maps'));
  expect(Linking.openURL).toHaveBeenCalledWith(expect.stringContaining('q'));
  mockApi.mockResolvedValue({ mosques: [EAST] });
  await fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText('East Mosque')).toBeTruthy();
});

it("never shows one city's mosques as another's while the new list loads", async () => {
  loc.getForegroundPermissionsAsync.mockResolvedValue(allowed(false));
  await open();
  await screen.findByText('East Mosque');
  phoneAt(9.0765, 7.3986);
  loc.requestForegroundPermissionsAsync.mockResolvedValue(allowed(true));
  mockApi.mockReturnValue(new Promise(() => undefined));
  await fireEvent.press(screen.getByText('Use my location'));
  await screen.findByText('Distances are from where you are, in a straight line.');
  expect(screen.queryByText('East Mosque')).toBeNull();
});

it('stops waiting for a position that never comes', async () => {
  jest.useFakeTimers();
  try {
    loc.getCurrentPositionAsync.mockReturnValue(new Promise(() => undefined));
    await open();
    await act(async () => { await jest.advanceTimersByTimeAsync(16_000); });
    expect(screen.getByText(/middle of London/)).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});

it.each([
  ['keeps the place it found when a new position does not come', true, /from where you are/],
  ['goes back to the city once location is switched off', false, /middle of London/],
])('on coming back, %s', async (_name, on, words) => {
  // Already a stand-in in React Native's own Jest setup.
  const listen = jest.mocked(AppState.addEventListener);
  await open();
  await screen.findByText(/from where you are/);
  loc.getCurrentPositionAsync.mockRejectedValue(new Error('no position'));
  loc.hasServicesEnabledAsync.mockResolvedValue(on);
  const back = listen.mock.calls.filter(([type]) => type === 'change').map(([, heard]) => heard);
  await act(async () => { back.forEach((heard) => heard('active')); });
  expect(await screen.findByText(words)).toBeTruthy();
});
