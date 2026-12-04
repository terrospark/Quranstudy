import { act, renderHook } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { AppState } from 'react-native';
import { useReminderDueCounts } from '../../../api/reminderDue';
import { useActiveLearnerId, useDailyPortion } from '../../../api/queries';
import { useIsGuest } from '../../../state/auth';
import { useIsChildDevice } from '../../../state/childDevice';
import { rescheduleReminders } from '../notifications';
import { DEFAULT_REMINDERS, useReminderPrefs } from '../prefs';
import { useReminderSync, useReminderTaps } from '../useReminderSync';
import type { PlannedReminder } from '../plan';

jest.mock('expo-notifications', () => ({
  addNotificationResponseReceivedListener: jest.fn(),
  getLastNotificationResponseAsync: jest.fn(),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../notifications', () => ({ rescheduleReminders: jest.fn() }));
jest.mock('../../../api/queries', () => ({ useActiveLearnerId: jest.fn(), useDailyPortion: jest.fn() }));
jest.mock('../../../api/reminderDue', () => ({ useReminderDueCounts: jest.fn() }));
jest.mock('../../prayer/location', () => ({ useCurrentPrayerLocation: jest.fn(() => null) }));
jest.mock('../../../state/childDevice', () => ({ useIsChildDevice: jest.fn() }));
jest.mock('../../../state/auth', () => ({ useIsGuest: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const notifications = Notifications as jest.Mocked<typeof Notifications>;
const reschedule = rescheduleReminders as jest.Mock;
const portionQuery = useDailyPortion as jest.Mock;

// 08:00 on a device-local day; the portion reminder is anchored at 20:00, still ahead today.
const NOW = new Date(2026, 11, 4, 8, 0);
const portionOn = {
  ...DEFAULT_REMINDERS,
  portion: { enabled: true, anchor: { kind: 'time' as const, time: '20:00' } },
};
const portionState = (completed: boolean) => ({ data: { settings: { id: 'S' }, today: { completed } } });
const noDue = { today: null, tomorrow: null };
const plan = () => reschedule.mock.calls.at(-1)![0].plan as PlannedReminder[];
const isToday = (r: PlannedReminder) => r.fireAt.toDateString() === NOW.toDateString();

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({
    now: NOW,
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask'],
  });
  useReminderPrefs.setState({ byLearner: { L1: portionOn } });
  (useIsGuest as jest.Mock).mockReturnValue(false);
  (useIsChildDevice as jest.Mock).mockReturnValue(false);
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  portionQuery.mockReturnValue(portionState(false));
  (useReminderDueCounts as jest.Mock).mockReturnValue(noDue);
  reschedule.mockResolvedValue(undefined);
});
afterEach(() => jest.useRealTimers());

describe('useReminderSync', () => {
  it('clears reminders for a guest', async () => {
    (useIsGuest as jest.Mock).mockReturnValue(true);
    await renderHook(() => useReminderSync());
    expect(reschedule).toHaveBeenLastCalledWith(null);
  });

  it('clears reminders on a child device', async () => {
    (useIsChildDevice as jest.Mock).mockReturnValue(true);
    await renderHook(() => useReminderSync());
    expect(reschedule).toHaveBeenLastCalledWith(null);
  });

  it('clears reminders when both kinds are off', async () => {
    useReminderPrefs.setState({ byLearner: {} });
    await renderHook(() => useReminderSync());
    expect(reschedule).toHaveBeenLastCalledWith(null);
  });

  it('plans no reminder dated today once the portion is done', async () => {
    portionQuery.mockReturnValue(portionState(true));
    await renderHook(() => useReminderSync());
    expect(reschedule).toHaveBeenCalledTimes(1);
    expect(reschedule.mock.calls[0][0].learnerId).toBe('L1');
    expect(plan().length).toBeGreaterThan(0);
    expect(plan().some(isToday)).toBe(false);
  });

  it('plans again, without today, when the portion goes from not done to done', async () => {
    const hook = await renderHook(() => useReminderSync());
    expect(plan().some(isToday)).toBe(true);
    portionQuery.mockReturnValue(portionState(true));
    await hook.rerender({});
    expect(reschedule).toHaveBeenCalledTimes(2);
    expect(plan().some(isToday)).toBe(false);
  });

  it('does not reschedule when re-rendered with identical inputs', async () => {
    const hook = await renderHook(() => useReminderSync());
    portionQuery.mockReturnValue(portionState(false));
    await hook.rerender({});
    await hook.rerender({});
    expect(reschedule).toHaveBeenCalledTimes(1);
  });

  it('reschedules when the app returns to the foreground', async () => {
    let onChange: (s: string) => void = () => undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, cb: (s: string) => void) => {
      onChange = cb;
      return { remove: jest.fn() };
    }) as never);
    await renderHook(() => useReminderSync());
    await act(async () => onChange('active'));
    expect(reschedule).toHaveBeenCalledTimes(2);
  });

  it('swallows a rejected reschedule', async () => {
    reschedule.mockRejectedValue(new Error('boom'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await renderHook(() => useReminderSync());
    await act(async () => undefined);
    warn.mockRestore();
  });
});

describe('useReminderTaps', () => {
  const response = (data: Record<string, unknown>, identifier = 'n1') =>
    ({ notification: { date: 1, request: { identifier, content: { data } } } }) as never;
  const reminder = { jariyaReminder: true, kind: 'review', learnerId: 'L1', route: '/review' };
  let listener: (r: never) => void;

  beforeEach(() => {
    notifications.addNotificationResponseReceivedListener.mockImplementation(((cb: (r: never) => void) => {
      listener = cb;
      return { remove: jest.fn() };
    }) as never);
    notifications.getLastNotificationResponseAsync.mockResolvedValue(null);
  });

  it('opens the reminder route on tap', async () => {
    await renderHook(() => useReminderTaps());
    await act(async () => listener(response(reminder)));
    expect(router.push).toHaveBeenCalledWith('/review');
  });

  it('ignores a prayer notification', async () => {
    await renderHook(() => useReminderTaps());
    await act(async () => listener(response({ prayerTimes: true })));
    expect(router.push).not.toHaveBeenCalled();
  });

  it('opens the tap that launched the app, once', async () => {
    notifications.getLastNotificationResponseAsync.mockResolvedValue(response(reminder));
    await renderHook(() => useReminderTaps());
    await act(async () => undefined);
    await act(async () => listener(response(reminder)));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/review');
  });

  it('waits until ready before opening the launching tap, and removes the listener on unmount', async () => {
    const remove = jest.fn();
    notifications.addNotificationResponseReceivedListener.mockReturnValue({ remove } as never);
    notifications.getLastNotificationResponseAsync.mockResolvedValue(response(reminder));
    const hook = await renderHook(({ ready }: { ready: boolean }) => useReminderTaps(ready), { initialProps: { ready: false } });
    expect(notifications.getLastNotificationResponseAsync).not.toHaveBeenCalled();
    await hook.rerender({ ready: true });
    await act(async () => undefined);
    expect(router.push).toHaveBeenCalledWith('/review');
    await hook.unmount();
    expect(remove).toHaveBeenCalled();
  });
});
