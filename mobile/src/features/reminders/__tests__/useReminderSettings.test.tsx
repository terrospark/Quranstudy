import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { AppState, Linking } from 'react-native';
import { useActiveLearnerId } from '../../../api/queries';
import { resetPermissionForTests } from '../../../notifications/permission';
import { useIsGuest } from '../../../state/auth';
import { useReminderPrefs } from '../prefs';
import { useReminderSettings } from '../useReminderSettings';

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
}));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn() }));
jest.mock('../../../state/auth', () => ({ useIsGuest: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const notifications = Notifications as jest.Mocked<typeof Notifications>;
const stored = () => useReminderPrefs.getState().byLearner.L1;

let appStateChange: (state: string) => void = () => {};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, handler: (s: string) => void) => {
    appStateChange = handler;
    return { remove: jest.fn() };
  }) as never);
  resetPermissionForTests();
  useReminderPrefs.setState({ byLearner: {} });
  (useIsGuest as jest.Mock).mockReturnValue(false);
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  notifications.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true } as never);
  notifications.requestPermissionsAsync.mockResolvedValue({ granted: true } as never);
});

async function setup() {
  const hook = await renderHook(() => useReminderSettings());
  await waitFor(() => expect(notifications.getPermissionsAsync).toHaveBeenCalled());
  return hook;
}
const row = (hook: Awaited<ReturnType<typeof setup>>, kind: 'portion' | 'review') =>
  hook.result.current.rows.find((r) => r.kind === kind)!;

describe('useReminderSettings', () => {
  it('a guest gets no rows to schedule', async () => {
    (useIsGuest as jest.Mock).mockReturnValue(true);
    const { result } = await renderHook(() => useReminderSettings());
    expect(result.current.available).toBe('guest');
    expect(result.current.rows).toEqual([]);
  });

  it('is loading, with no rows, while the learner id is unknown', async () => {
    (useActiveLearnerId as jest.Mock).mockReturnValue(null);
    const { result } = await renderHook(() => useReminderSettings());
    expect(result.current.available).toBe('loading');
    expect(result.current.rows).toEqual([]);
  });

  it('keeps the same option objects across renders', async () => {
    const hook = await setup();
    const first = row(hook, 'portion').whenOptions;
    await hook.rerender({});
    expect(row(hook, 'portion').whenOptions).toBe(first);
    expect(row(hook, 'review').whenOptions).toBe(first);
  });

  it('lists a portion row and a review row, off by default', async () => {
    const hook = await setup();
    expect(hook.result.current.available).toBe('ready');
    expect(hook.result.current.rows.map((r) => [r.kind, r.enabled])).toEqual([['portion', false], ['review', false]]);
    expect(row(hook, 'portion').whenValue).toBe('Fajr:15');
    expect(row(hook, 'review').whenValue).toBe('Isha:15');
  });

  it('offers each prayer at 15, 30 and 60 minutes, then a set time', async () => {
    const hook = await setup();
    const options = row(hook, 'portion').whenOptions;
    expect(options).toHaveLength(5 * 3 + 1);
    expect(options[0]).toEqual({ value: 'Fajr:15', label: '15 min after Fajr' });
    expect(options[14].value).toBe('Isha:60');
    expect(options[15]).toEqual({ value: 'time', label: 'At a set time' });
  });

  it('turning on with permission granted stores it on', async () => {
    const hook = await setup();
    await act(() => row(hook, 'portion').toggle(true));
    expect(stored().portion.enabled).toBe(true);
    expect(hook.result.current.permissionOff).toBe(false);
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('turning on with the request denied leaves it off and flags permissionOff', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true } as never);
    notifications.requestPermissionsAsync.mockResolvedValue({ granted: false } as never);
    const hook = await setup();
    await act(() => row(hook, 'review').toggle(true));
    expect(stored()).toBeUndefined();
    expect(hook.result.current.permissionOff).toBe(true);
  });

  it('asks at most once for two quick toggles', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true } as never);
    const hook = await setup();
    await act(() => Promise.all([row(hook, 'portion').toggle(true), row(hook, 'review').toggle(true)]));
    expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(stored().portion.enabled).toBe(true);
    expect(stored().review.enabled).toBe(true);
  });

  it('turning off never asks', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true } as never);
    useReminderPrefs.getState().setEnabled('L1', 'portion', true);
    const hook = await setup();
    await act(() => row(hook, 'portion').toggle(false));
    expect(stored().portion.enabled).toBe(false);
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('permissionOff is true on mount when a reminder is on but permission is not granted', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false } as never);
    useReminderPrefs.getState().setEnabled('L1', 'review', true);
    const hook = await setup();
    await waitFor(() => expect(hook.result.current.permissionOff).toBe(true));
  });

  it('keeps permissionOff after a denied request when the app foregrounds', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true } as never);
    notifications.requestPermissionsAsync.mockResolvedValue({ granted: false } as never);
    const hook = await setup();
    await act(() => row(hook, 'review').toggle(true));
    expect(hook.result.current.permissionOff).toBe(true);
    await act(async () => { appStateChange('active'); });
    expect(notifications.getPermissionsAsync).toHaveBeenCalledTimes(3);
    expect(hook.result.current.permissionOff).toBe(true);
  });

  it('clears permissionOff when a later check finds permission granted', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true } as never);
    notifications.requestPermissionsAsync.mockResolvedValue({ granted: false } as never);
    const hook = await setup();
    await act(() => row(hook, 'review').toggle(true));
    expect(hook.result.current.permissionOff).toBe(true);
    notifications.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true } as never);
    await act(async () => { appStateChange('active'); });
    expect(hook.result.current.permissionOff).toBe(false);
  });

  it('follows prefs that hydrate after the first check', async () => {
    notifications.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false } as never);
    const hook = await setup();
    expect(hook.result.current.permissionOff).toBe(false);
    await act(async () => { useReminderPrefs.getState().setEnabled('L1', 'portion', true); });
    expect(hook.result.current.permissionOff).toBe(true);
  });

  it('setWhen stores a prayer anchor', async () => {
    const hook = await setup();
    await act(() => row(hook, 'review').setWhen('Isha:30'));
    expect(stored().review.anchor).toEqual({ kind: 'prayer', prayer: 'Isha', after: 30 });
    expect(row(hook, 'review').whenValue).toBe('Isha:30');
  });

  it('choosing a set time seeds 07:00 for the portion and 20:00 for review', async () => {
    const hook = await setup();
    await act(() => { row(hook, 'portion').setWhen('time'); row(hook, 'review').setWhen('time'); });
    expect(stored().portion.anchor).toEqual({ kind: 'time', time: '07:00' });
    expect(stored().review.anchor).toEqual({ kind: 'time', time: '20:00' });
    expect(row(hook, 'portion').time).toBe('07:00');
  });

  it('ignores a value it does not offer', async () => {
    const hook = await setup();
    await act(() => row(hook, 'portion').setWhen('Fajr:7'));
    expect(stored()).toBeUndefined();
  });

  it('earlier and later move the time by 15 minutes and wrap at midnight', async () => {
    useReminderPrefs.getState().setAnchor('L1', 'portion', { kind: 'time', time: '23:45' });
    const hook = await setup();
    await act(() => row(hook, 'portion').later());
    expect(stored().portion.anchor).toEqual({ kind: 'time', time: '00:00' });
    await act(() => row(hook, 'portion').earlier());
    expect(stored().portion.anchor).toEqual({ kind: 'time', time: '23:45' });
  });

  it('time is null and earlier/later do nothing for a prayer anchor', async () => {
    const hook = await setup();
    expect(row(hook, 'portion').time).toBeNull();
    await act(() => { row(hook, 'portion').later(); row(hook, 'portion').earlier(); });
    expect(stored()).toBeUndefined();
  });

  it('openSystemSettings opens the system settings', async () => {
    const spy = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    const hook = await setup();
    hook.result.current.openSystemSettings();
    expect(spy).toHaveBeenCalled();
  });
});
