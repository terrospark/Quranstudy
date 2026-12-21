import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { DailyPortionState } from '../../../api/types';
import { CHILD_REQUIRE_ADHKAR_KEY } from '../../quranLock/child/bridge';
import { useChildDevice } from '../../../state/childDevice';
import { useInterfaceLanguage } from '../../../i18n/store';
import { usePrayerSettings } from '../../prayer/settings';
import { AdhkarStep } from '../AdhkarStep';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn() } }));

const at = (h: number, m = 0) => new Date(2026, 11, 15, h, m);
const mockHere = { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
// The prayer feature gives each time as the city's clock reading in a Date's UTC fields.
const wallClock = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()));
const mockTimes = {
  Fajr: wallClock(at(5, 30)),
  Dhuhr: wallClock(at(12, 15)),
  Asr: wallClock(at(15)),
  Maghrib: wallClock(at(17, 40)),
  Isha: wallClock(at(19, 10)),
};
let mockNow = at(8);
let mockBroken = false;
jest.mock('../../prayer/usePrayerData', () => ({
  usePrayerData: () => {
    if (mockBroken) throw new Error('no prayer data');
    return { times: mockTimes, location: mockHere, now: mockNow };
  },
}));
jest.mock('../../prayer/location', () => ({ usePrayerLocation: () => ({ deviceLocationActive: true }) }));

function state(over: { includeAdhkar?: boolean; morning?: boolean; evening?: boolean; old?: boolean; date?: string } = {}): DailyPortionState {
  const today = { date: over.date ?? '2026-12-15', amountDone: 0, completed: false, completedBy: null, memorizeDone: 0, adhkarMorning: !!over.morning, adhkarEvening: !!over.evening };
  if (over.old) {
    delete (today as Partial<typeof today>).adhkarMorning;
    delete (today as Partial<typeof today>).adhkarEvening;
  }
  return {
    settings: { unit: 'ayahs', amount: 5, reminderTime: null, ways: 'read', memorizeUnit: null, memorizeAmount: null, memorizeStartPosition: null, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, includeAdhkar: over.includeAdhkar ?? true },
    today,
    streak: { current: 0, longest: 0, graceAvailable: true, graceUsedOn: null },
    portion: null,
    memorize: null,
    portionError: null,
  } as DailyPortionState;
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  useChildDevice.setState({ learnerId: null });
  mockNow = at(8);
  mockBroken = false;
  useInterfaceLanguage.setState({ account: 'en', byLearner: {} });
  usePrayerSettings.setState({ useDeviceLocation: true });
});

describe('AdhkarStep', () => {
  it('is hidden when the adhkar are not part of the day', async () => {
    await render(<AdhkarStep state={state({ includeAdhkar: false })} />);
    expect(screen.queryByTestId('adhkar-step')).toBeNull();
  });

  it('is hidden with no portion state yet', async () => {
    await render(<AdhkarStep state={undefined} />);
    expect(screen.queryByTestId('adhkar-step')).toBeNull();
  });

  it('at 08:00 shows the morning adhkar for today and opens them', async () => {
    await render(<AdhkarStep state={state()} />);
    expect(screen.getByText('Morning adhkar')).toBeTruthy();
    expect(screen.getByText('Today')).toBeTruthy();
    fireEvent.press(screen.getByTestId('adhkar-step'));
    expect(router.navigate).toHaveBeenCalledWith('/adhkar/27?slot=morning');
  });

  it('with the morning adhkar done says so', async () => {
    await render(<AdhkarStep state={state({ morning: true })} />);
    expect(screen.getByText('Morning adhkar done')).toBeTruthy();
  });

  it('at 13:00 shows the evening adhkar as later today', async () => {
    mockNow = at(13);
    await render(<AdhkarStep state={state()} />);
    expect(screen.getByText('Evening adhkar')).toBeTruthy();
    expect(screen.getByText('Later today')).toBeTruthy();
    fireEvent.press(screen.getByTestId('adhkar-step'));
    expect(router.navigate).toHaveBeenCalledWith('/adhkar/27?slot=evening');
  });

  it('after Isha shows tomorrow\'s morning adhkar', async () => {
    mockNow = at(21);
    await render(<AdhkarStep state={state({ morning: true, evening: true })} />);
    expect(screen.getByText('Morning adhkar')).toBeTruthy();
    expect(screen.getByText('Tomorrow')).toBeTruthy();
  });

  it('reads a cache from before the adhkar marks existed as not done', async () => {
    await render(<AdhkarStep state={state({ old: true })} />);
    expect(screen.getByText('Morning adhkar')).toBeTruthy();
  });

  it('falls back to the clock when the prayer data cannot be read', async () => {
    mockBroken = true;
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await render(<AdhkarStep state={state()} />);
    expect(screen.getByTestId('adhkar-step')).toBeTruthy();
  });

  it('shows nothing from yesterday: a cache of an earlier day does not count its ticks', async () => {
    await render(<AdhkarStep state={state({ morning: true, date: '2026-12-14' })} />);
    expect(screen.getByText('Morning adhkar')).toBeTruthy();
    expect(screen.queryByText('Morning adhkar done')).toBeNull();
  });

  describe('when the parent\'s Quran Lock waits for the adhkar', () => {
    it('on a child phone shows the step although the portion does not include it', async () => {
      useChildDevice.setState({ learnerId: 'c1' });
      await AsyncStorage.setItem(CHILD_REQUIRE_ADHKAR_KEY, '1');
      await render(<AdhkarStep state={state({ includeAdhkar: false })} />);
      expect(await screen.findByTestId('adhkar-step')).toBeTruthy();
      fireEvent.press(screen.getByTestId('adhkar-step'));
      expect(router.navigate).toHaveBeenCalledWith('/adhkar/27?slot=morning');
    });

    it('on a child phone with no flag shows no step', async () => {
      useChildDevice.setState({ learnerId: 'c1' });
      await render(<AdhkarStep state={state({ includeAdhkar: false })} />);
      await new Promise((r) => setTimeout(r, 0));
      expect(screen.queryByTestId('adhkar-step')).toBeNull();
    });

    it('on any other phone ignores the flag', async () => {
      await AsyncStorage.setItem(CHILD_REQUIRE_ADHKAR_KEY, '1');
      await render(<AdhkarStep state={state({ includeAdhkar: false })} />);
      await new Promise((r) => setTimeout(r, 0));
      expect(screen.queryByTestId('adhkar-step')).toBeNull();
    });
  });
});
