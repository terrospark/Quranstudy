import { act, renderHook } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { AppState } from 'react-native';
import { useReminderDueCounts } from '../../../api/reminderDue';
import { useActiveLearnerId, useDailyPortion, useMe } from '../../../api/queries';
import { useAuth } from '../../../state/auth';
import { useChildPhone } from '../../../state/childPhone';
import { useInterfaceLanguage } from '../../../i18n/store';
import * as prayerSchedule from '../../prayer/schedule';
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
jest.mock('../../../api/queries', () => ({
  useActiveLearnerId: jest.fn(),
  useDailyPortion: jest.fn(),
  useMe: jest.fn(),
}));
jest.mock('../../../api/reminderDue', () => ({ useReminderDueCounts: jest.fn() }));
jest.mock('../../prayer/location', () => ({ useCurrentPrayerLocation: jest.fn(() => null) }));
jest.mock('../../../state/childPhone', () => ({ useChildPhone: jest.fn() }));
jest.mock('../../../state/auth', () => ({ useAuth: jest.fn() }));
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
const portionState = (completed: boolean) => ({
  isSuccess: true,
  dataUpdatedAt: NOW.getTime(),
  data: { settings: { id: 'S' }, today: { completed } },
});
const authIs = (state: 'unknown' | 'in' | 'out') => (useAuth as unknown as jest.Mock).mockImplementation((sel: (s: unknown) => unknown) => sel({ state }));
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
  authIs('in');
  (useMe as jest.Mock).mockReturnValue({ data: { learners: [] } });
  (useChildPhone as jest.Mock).mockReturnValue('no');
  (useActiveLearnerId as jest.Mock).mockReturnValue('L1');
  portionQuery.mockReturnValue(portionState(false));
  (useReminderDueCounts as jest.Mock).mockReturnValue(noDue);
  reschedule.mockResolvedValue(undefined);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('useReminderSync', () => {
  it('leaves the schedule alone when auth reads out (offline with an expired token reads out too)', async () => {
    // A real sign-out clears the reminders in resetSignedOutState instead.
    authIs('out');
    await renderHook(() => useReminderSync());
    expect(reschedule).not.toHaveBeenCalled();
  });

  it('keeps today\'s reminder when the cached portion was fetched on an earlier day', async () => {
    // Read last night, app resumed this morning offline: yesterday's "completed" must not drop today's reminder.
    portionQuery.mockReturnValue({
      isSuccess: true,
      dataUpdatedAt: new Date(2026, 11, 3, 22, 0).getTime(),
      data: { settings: { id: 'S' }, today: { date: '2026-12-03', completed: true } },
    });
    await renderHook(() => useReminderSync());
    expect(reschedule).toHaveBeenCalledTimes(1);
    expect(plan().some(isToday)).toBe(true);
  });

  it('uses the portion settings time zone for both dates', async () => {
    // 08:00 device time; fetched 07:00 the same device day. Even in a zone where the day differs, both sides agree.
    portionQuery.mockReturnValue({
      isSuccess: true,
      dataUpdatedAt: new Date(2026, 11, 4, 7, 0).getTime(),
      data: { settings: { id: 'S', timezone: 'Pacific/Kiritimati' }, today: { date: 'x', completed: true } },
    });
    await renderHook(() => useReminderSync());
    expect(plan().some(isToday)).toBe(false);
  });

  it("clears reminders on a younger child's phone", async () => {
    (useChildPhone as jest.Mock).mockReturnValue('younger');
    await renderHook(() => useReminderSync());
    expect(reschedule).toHaveBeenLastCalledWith(null);
  });

  it("plans a teenager's own reminders on their phone", async () => {
    (useChildPhone as jest.Mock).mockReturnValue('teen');
    await renderHook(() => useReminderSync());
    expect(plan().some(isToday)).toBe(true);
  });

  it("leaves the schedule alone on a child's phone until the age is known", async () => {
    (useChildPhone as jest.Mock).mockReturnValue('unknown');
    await renderHook(() => useReminderSync());
    expect(reschedule).not.toHaveBeenCalled();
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

  it('plans no reminder today when the last ayah was read offline (completed not set yet)', async () => {
    // useMarkDone's offline patch only moves portion.done / remaining; today.completed stays false.
    portionQuery.mockReturnValue({
      isSuccess: true,
  dataUpdatedAt: NOW.getTime(),
      data: {
        settings: { id: 'S', unit: 'ayahs', amount: 3 },
        today: { completed: false, amountDone: 0 },
        portion: { total: 3, remaining: 0, done: ['1:1', '1:2', '1:3'], keys: ['1:1', '1:2', '1:3'] },
      },
    });
    await renderHook(() => useReminderSync());
    expect(plan().some(isToday)).toBe(false);
    expect(plan().length).toBeGreaterThan(0);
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

  it('swallows a rejected reschedule and logs it', async () => {
    reschedule.mockRejectedValue(new Error('boom'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    await renderHook(() => useReminderSync());
    await act(async () => undefined);
    expect(reschedule).toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('Could not update reminders', expect.any(Error));
  });

  describe('unknown is not off', () => {
    it('leaves the schedule alone while the session is unknown', async () => {
      authIs('unknown');
      await renderHook(() => useReminderSync());
      expect(reschedule).not.toHaveBeenCalled();
    });

    it('leaves the schedule alone while me is pending', async () => {
      (useMe as jest.Mock).mockReturnValue({ data: undefined, isPending: true });
      (useActiveLearnerId as jest.Mock).mockReturnValue(null);
      await renderHook(() => useReminderSync());
      expect(reschedule).not.toHaveBeenCalled();
    });

    it('leaves the schedule alone when me errored', async () => {
      (useMe as jest.Mock).mockReturnValue({ data: undefined, isError: true });
      (useActiveLearnerId as jest.Mock).mockReturnValue(null);
      await renderHook(() => useReminderSync());
      expect(reschedule).not.toHaveBeenCalled();
    });

    it('clears when me has loaded with no learner', async () => {
      (useActiveLearnerId as jest.Mock).mockReturnValue(null);
      await renderHook(() => useReminderSync());
      expect(reschedule).toHaveBeenLastCalledWith(null);
    });

    it('does not clear when auth goes from in to out (resetSignedOutState clears on a real sign-out)', async () => {
      const hook = await renderHook(() => useReminderSync());
      expect(reschedule).toHaveBeenCalledTimes(1);
      authIs('out');
      await hook.rerender({});
      expect(reschedule).toHaveBeenCalledTimes(1);
    });

    it('plans nothing while the portion is loading or errored, then plans once it has loaded', async () => {
      portionQuery.mockReturnValue({ isSuccess: false, isPending: true, data: undefined });
      const hook = await renderHook(() => useReminderSync());
      expect(reschedule).not.toHaveBeenCalled();
      portionQuery.mockReturnValue({ isSuccess: false, isError: true, data: undefined });
      await hook.rerender({});
      expect(reschedule).not.toHaveBeenCalled();
      portionQuery.mockReturnValue(portionState(false));
      await hook.rerender({});
      expect(reschedule).toHaveBeenCalledTimes(1);
      expect(plan().some(isToday)).toBe(true);
    });

    const reviewOnly = () => useReminderPrefs.setState({
      byLearner: { L1: { ...DEFAULT_REMINDERS, review: { enabled: true, anchor: { kind: 'time', time: '20:00' } } } },
    });

    it('replans when the interface language changes, so the notification text follows it', async () => {
      useInterfaceLanguage.setState({ account: 'en' });
      await renderHook(() => useReminderSync());
      expect(reschedule).toHaveBeenCalledTimes(1);
      await act(async () => useInterfaceLanguage.setState({ account: 'ar' }));
      expect(reschedule).toHaveBeenCalledTimes(2);
      useInterfaceLanguage.setState({ account: null });
    });

    it('plans without prayer slots when working out prayer times throws', async () => {
      jest.spyOn(prayerSchedule, 'prayerDays').mockImplementation(() => { throw new Error('bad date'); });
      useReminderPrefs.setState({
        byLearner: {
          L1: {
            portion: { enabled: true, anchor: { kind: 'prayer', prayer: 'Fajr', after: 15 } },
            review: { enabled: true, anchor: { kind: 'time', time: '20:00' } },
          },
        },
      });
      (useReminderDueCounts as jest.Mock).mockReturnValue({ today: { total: 2, hifz: 0 }, tomorrow: { total: 2, hifz: 0 } });
      await renderHook(() => useReminderSync());
      expect(reschedule).toHaveBeenCalledTimes(1);
      // The prayer-anchored portion reminders have nothing to anchor to; the set-time review ones still plan.
      expect(plan().length).toBeGreaterThan(0);
      expect(plan().every((r) => r.kind === 'review')).toBe(true);
    });

    it('plans a review-only schedule without waiting on the portion', async () => {
      reviewOnly();
      portionQuery.mockReturnValue({ isSuccess: false, isPending: true, data: undefined });
      (useReminderDueCounts as jest.Mock).mockReturnValue({ today: { total: 3, hifz: 1 }, tomorrow: { total: 0, hifz: 0 } });
      await renderHook(() => useReminderSync());
      expect(plan()).toEqual([expect.objectContaining({ kind: 'review', due: 3 })]);
      expect(reschedule.mock.calls.at(-1)![0].keep).toBeUndefined();
    });

    it('leaves the review reminders as they are while their counts are unknown', async () => {
      reviewOnly();
      // Opening offline after midnight: the new day's counts are not cached and the fetch fails.
      (useReminderDueCounts as jest.Mock).mockReturnValue(noDue);
      await renderHook(() => useReminderSync());
      expect(reschedule).toHaveBeenCalledTimes(1);
      expect(reschedule.mock.calls[0][0]).toEqual({ learnerId: 'L1', plan: [], keep: ['review'] });
    });

    it('also keeps them when only one of the two counts is known', async () => {
      reviewOnly();
      (useReminderDueCounts as jest.Mock).mockReturnValue({ today: { total: 3, hifz: 1 }, tomorrow: null });
      await renderHook(() => useReminderSync());
      expect(reschedule.mock.calls[0][0]).toMatchObject({ plan: [], keep: ['review'] });
    });

    it('still plans the portion while the review counts are unknown', async () => {
      useReminderPrefs.setState({
        byLearner: { L1: { ...portionOn, review: { enabled: true, anchor: { kind: 'time', time: '20:00' } } } },
      });
      await renderHook(() => useReminderSync());
      expect(plan().every((r) => r.kind === 'portion')).toBe(true);
      expect(plan().length).toBeGreaterThan(0);
      expect(reschedule.mock.calls[0][0].keep).toEqual(['review']);
    });

    it('does not keep the review reminders once the review reminder is off', async () => {
      await renderHook(() => useReminderSync());
      expect(reschedule.mock.calls[0][0].keep).toBeUndefined();
    });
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

  it('opens the adhkar chapter an adhkar-of-the-day notification points to', async () => {
    await renderHook(() => useReminderTaps());
    await act(async () => listener(response({ jariyaAdhkar: true, route: '/adhkar/27?slot=evening' })));
    expect(router.push).toHaveBeenCalledWith('/adhkar/27?slot=evening');
  });

  it('ignores an adhkar notification whose route is not one of its own', async () => {
    await renderHook(() => useReminderTaps());
    await act(async () => listener(response({ jariyaAdhkar: true, route: '/settings' })));
    expect(router.push).not.toHaveBeenCalled();
  });

  it('opens Today from the iPhone self-lock shield notification', async () => {
    await renderHook(() => useReminderTaps());
    await act(async () => listener(response({ jariyaQuranLock: true, route: '/today' })));
    expect(router.push).toHaveBeenCalledWith('/today');
  });

  it('ignores a self-lock notification pointing anywhere but Today', async () => {
    await renderHook(() => useReminderTaps());
    await act(async () => listener(response({ jariyaQuranLock: true, route: '/settings' })));
    expect(router.push).not.toHaveBeenCalled();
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

  it('holds a tap that arrives before ready and opens it once when ready', async () => {
    const hook = await renderHook(({ ready }: { ready: boolean }) => useReminderTaps(ready), {
      initialProps: { ready: false },
    });
    await act(async () => listener(response(reminder)));
    expect(router.push).not.toHaveBeenCalled();
    await hook.rerender({ ready: true });
    await act(async () => undefined);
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
