import { renderHook } from '@testing-library/react-native';
import { usePrayerSettings } from '../../prayer/settings';
import { useOwnPrayer } from '../useAdhkarCard';

// Prayer times in the shape the prayer feature gives them: the city's clock in a Date's UTC fields.
const day = (h: number, m = 0) => new Date(Date.UTC(2026, 11, 15, h, m));
const mockWall = { Fajr: day(5, 30), Dhuhr: day(12, 15), Asr: day(15, 0), Maghrib: day(17, 40), Isha: day(19, 10) };
const mockNow = new Date(2026, 11, 15, 8);

jest.mock('../../prayer/usePrayerData', () => ({
  usePrayerData: () => ({ times: mockWall, location: { timeZone: 'Asia/Dubai' }, now: mockNow }),
}));
let mockFix = false;
jest.mock('../../prayer/location', () => ({ usePrayerLocation: () => ({ deviceLocationActive: mockFix }) }));
let mockZoneCity = true;
jest.mock('../../prayer/cities', () => ({
  ...jest.requireActual('../../prayer/cities'),
  cityForTimeZone: () => (mockZoneCity ? { id: 'abu-dhabi' } : undefined),
}));

beforeEach(() => {
  mockFix = false;
  mockZoneCity = true;
  usePrayerSettings.setState({ useDeviceLocation: true, cityId: 'london' });
});

it('a chosen city gives real times', async () => {
  usePrayerSettings.setState({ useDeviceLocation: false, cityId: 'abu-dhabi' });
  const { result } = await renderHook(() => useOwnPrayer());
  expect(result.current.times).not.toBeNull();
  expect(result.current.approx).toBe(false);
  expect(result.current.now).toBe(mockNow);
});

it('a live device fix gives real times', async () => {
  mockFix = true;
  const { result } = await renderHook(() => useOwnPrayer());
  expect(result.current.times).not.toBeNull();
  expect(result.current.approx).toBe(false);
});

it('device location on with no fix gives the time-zone city\'s times, marked approximate', async () => {
  const { result } = await renderHook(() => useOwnPrayer());
  expect(result.current.times).not.toBeNull();
  expect(result.current.approx).toBe(true);
});

it('device location on with no fix and a city once chosen still gives approximate times', async () => {
  mockZoneCity = false;
  usePrayerSettings.setState({ useDeviceLocation: true, cityId: 'kano' });
  const { result } = await renderHook(() => useOwnPrayer());
  expect(result.current.times).not.toBeNull();
  expect(result.current.approx).toBe(true);
});

it('device location on, no fix, no city for the time zone: the bare London default is no one\'s, so no times', async () => {
  mockZoneCity = false;
  const { result } = await renderHook(() => useOwnPrayer());
  expect(result.current.times).toBeNull();
  expect(result.current.approx).toBe(false);
});
