import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { useActiveLearnerId, useDailyPortion } from '../../../api/queries';
import { hasWidgets, publishWidgets } from '../../../native/jariyaWidgets';
import { useAdhkar } from '../../../state/adhkar';
import { useAuth } from '../../../state/auth';
import { useIsChildDevice } from '../../../state/childDevice';
import { cityForTimeZone } from '../../prayer/cities';
import { usePrayerSettings } from '../../prayer/settings';
import { useCurrentPrayerLocation, usePrayerLocationStatus } from '../../prayer/location';
import { usePortionHero } from '../../today/usePortionHero';
import { neutralPortion } from '../faces';
import { useLiveTimes } from '../liveTimes';
import { SETTLE_MS, useWidgetSync } from '../useWidgetSync';

jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn(), useDailyPortion: jest.fn() }));
jest.mock('../../../native/jariyaWidgets', () => ({ hasWidgets: jest.fn(), publishWidgets: jest.fn() }));
jest.mock('../../../state/childDevice', () => ({ useIsChildDevice: jest.fn() }));
jest.mock('../../prayer/cities', () => {
  const actual = jest.requireActual('../../prayer/cities');
  return { ...actual, cityForTimeZone: jest.fn(actual.cityForTimeZone) };
});
jest.mock('../../prayer/location', () => ({
  useCurrentPrayerLocation: jest.fn(() => null),
  usePrayerLocationStatus: jest.fn(),
  // Asks for the permission when it is mounted, so the app root must never call it.
  usePrayerLocation: () => { throw new Error('asks for the location'); },
}));
jest.mock('../../today/usePortionHero', () => ({ usePortionHero: jest.fn(() => ({ kind: 'hidden' })) }));

const learner = useActiveLearnerId as jest.Mock;
const portion = useDailyPortion as jest.Mock;
const publish = publishWidgets as jest.Mock;
const has = hasWidgets as jest.Mock;
const child = useIsChildDevice as jest.Mock;
const last = () => publish.mock.calls.at(-1)![0];
const settle = () => act(async () => jest.advanceTimersByTime(SETTLE_MS));

let appChanged: () => void;
const place = (status: string, fix: object | null = null) => {
  (useCurrentPrayerLocation as jest.Mock).mockReturnValue(fix);
  (usePrayerLocationStatus as jest.Mock).mockReturnValue(status);
};
const tunis = { latitude: 36.8, longitude: 10.18, elevation: 0, timeZone: 'Africa/Tunis', name: 'Tunis' };

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-24T10:00:00Z') });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    appChanged = () => listener('background');
    return { remove: jest.fn() } as never;
  });
  publish.mockClear();
  has.mockReturnValue(true);
  child.mockReturnValue(false);
  learner.mockReturnValue('L1');
  portion.mockReturnValue({ data: undefined });
  useAuth.setState({ state: 'in' } as never);
  usePrayerSettings.setState({ useDeviceLocation: false, cityId: 'london' } as never);
  useAdhkar.setState({ progress: {} });
  place('denied');
  useLiveTimes.setState({ held: null, ready: true });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('waits for the saved settings', async () => {
  const hook = await renderHook(({ ready }: { ready: boolean }) => useWidgetSync(ready), { initialProps: { ready: false } });
  await settle();
  await act(async () => appChanged());
  expect(publish).not.toHaveBeenCalled();
  await hook.rerender({ ready: true });
  await settle();
  expect(publish).toHaveBeenCalledTimes(1);
});

test('does nothing on a build without widgets', async () => {
  has.mockReturnValue(false);
  await renderHook(() => useWidgetSync(true));
  await settle();
  expect(publish).not.toHaveBeenCalled();
});

test('sends the look, a week of prayers and the adhkar, and leaves an unknown portion alone', async () => {
  await renderHook(() => useWidgetSync(true));
  await settle();
  const sent = last();
  expect(sent.look.rtl).toBe(false);
  expect(sent.prayer.length).toBeGreaterThan(30);
  expect(sent.adhkar.length).toBeGreaterThan(5);
  expect(sent.portion).toBeNull();
});

test('a burst of bead taps publishes once, and leaving the app does not wait', async () => {
  await renderHook(() => useWidgetSync(true));
  await settle();
  publish.mockClear();
  for (let i = 1; i <= 5; i++) await act(async () => useAdhkar.setState({ progress: { x: { 0: i } } }));
  expect(publish).not.toHaveBeenCalled();
  await act(async () => appChanged());
  expect(publish).toHaveBeenCalledTimes(1);
  await settle();
  expect(publish).toHaveBeenCalledTimes(2);
});

test('another Learner never inherits the portion on the widget', async () => {
  const hook = await renderHook(() => useWidgetSync(true));
  await settle();
  learner.mockReturnValue('L2');
  await hook.rerender({});
  await settle();
  expect(last().portion).toEqual([neutralPortion()]);
});

test('reads no portion while signed out, unless this is a child phone', async () => {
  useAuth.setState({ state: 'out' } as never);
  const hook = await renderHook(() => useWidgetSync(true));
  expect(portion).toHaveBeenLastCalledWith(null);
  child.mockReturnValue(true);
  await hook.rerender({});
  expect(portion).toHaveBeenLastCalledWith('L1');
});

test('shows no prayer times for a place nobody chose', async () => {
  usePrayerSettings.setState({ useDeviceLocation: true, cityId: 'london' } as never);
  (cityForTimeZone as jest.Mock).mockReturnValue(undefined);
  await renderHook(() => useWidgetSync(true));
  await settle();
  expect(last().prayer).toHaveLength(1);
});

describe('with device location on', () => {
  beforeEach(() => {
    usePrayerSettings.setState({ useDeviceLocation: true, cityId: 'london' } as never);
    (cityForTimeZone as jest.Mock).mockReturnValue({ ...tunis, id: 'tunis', country: 'TN' });
  });
  const open = async () => {
    const hook = await renderHook(() => useWidgetSync(true));
    await settle();
    return hook;
  };

  const fixThenFail = async (status = 'unavailable') => {
    place('available', { ...tunis, name: 'Sfax' });
    const hook = await open();
    expect(last().prayer[0].label).toBe('Sfax');
    place(status);
    await hook.rerender({});
    await settle();
    return hook;
  };

  test.each(['idle', 'loading', 'unavailable'])('keeps the times of the last real fix while the new one is %s', async (status) => {
    await fixThenFail(status);
    expect(last().prayer[0].label).toBe('Sfax');
    expect(last().adhkar.length).toBeGreaterThan(5);
  });

  test('those times run out: then the guess, which says it is one', async () => {
    await fixThenFail();
    jest.setSystemTime(new Date('2026-12-28T10:00:00Z'));
    await act(async () => appChanged());
    expect(last().prayer[0].label).toBe('Sfax');
    expect(last().prayer[0].detail).toMatch(/^Mon /);
    jest.setSystemTime(new Date('2027-01-05T10:00:00Z'));
    await act(async () => appChanged());
    expect(last().prayer[0].label).toBe('Tunis (approx.)');
  });

  test('never waits for a fix that does not come', async () => {
    place('loading');
    await open();
    expect(last().prayer[0].label).toBe('Tunis (approx.)');
  });

  test('a changed calculation is not hidden behind the old times', async () => {
    const hook = await fixThenFail();
    const school = usePrayerSettings.getState().asrSchool;
    usePrayerSettings.setState({ asrSchool: school === 'hanafi' ? 'standard' : 'hanafi' } as never);
    await hook.rerender({});
    await settle();
    expect(last().prayer[0].label).toBe('Tunis (approx.)');
    usePrayerSettings.setState({ asrSchool: school } as never);
  });

  test.each([
    ['a chosen city', () => usePrayerSettings.setState({ useDeviceLocation: false } as never)],
    ['a refused permission', () => place('denied')],
  ])('%s forgets the old place', async (_name, change) => {
    const hook = await fixThenFail();
    await act(async () => change());
    await hook.rerender({});
    await settle();
    expect(last().prayer[0].label).not.toBe('Sfax');
    expect(useLiveTimes.getState().held).toBeNull();
  });

  test('waits until the held times are read back', async () => {
    useLiveTimes.setState({ ready: false });
    await open();
    expect(publish).not.toHaveBeenCalled();
    await act(async () => useLiveTimes.setState({ ready: true }));
    await settle();
    expect(publish).toHaveBeenCalledTimes(1);
  });
});

test('a time zone the phone does not know leaves a neutral portion, not a crash', async () => {
  portion.mockReturnValue({ data: { settings: { timezone: 'Nowhere/Unknown' }, today: { date: '2026-12-24' } } });
  (usePortionHero as jest.Mock).mockReturnValue({ kind: 'done', read: '5 ayat' });
  await renderHook(() => useWidgetSync(true));
  await settle();
  expect(last().portion).toEqual([neutralPortion()]);
  (usePortionHero as jest.Mock).mockReturnValue({ kind: 'hidden' });
});
