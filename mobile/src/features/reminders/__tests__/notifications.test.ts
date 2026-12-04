import * as Notifications from 'expo-notifications';
import { rescheduleReminders } from '../notifications';
import { reminderContent } from '../content';
import { resetPermissionForTests } from '../../../notifications/permission';
import type { PlannedReminder } from '../plan';

jest.mock('expo-notifications', () => ({
  SchedulableTriggerInputTypes: { DATE: 'date' },
  getAllScheduledNotificationsAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn().mockResolvedValue('scheduled-id'),
}));

const mocked = Notifications as jest.Mocked<typeof Notifications>;

const plan: PlannedReminder[] = [
  { kind: 'portion', fireAt: new Date(2026, 11, 5, 6, 0), catchUp: false },
  { kind: 'review', fireAt: new Date(2026, 11, 5, 20, 30), due: 4, hifzFirst: true },
];

beforeEach(() => {
  jest.clearAllMocks();
  resetPermissionForTests();
  mocked.getAllScheduledNotificationsAsync.mockResolvedValue([
    { identifier: 'r1', content: { data: { jariyaReminder: true } } },
    { identifier: 'p1', content: { data: { prayerTimes: true } } },
  ] as never);
  mocked.getPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true } as never);
  mocked.requestPermissionsAsync.mockResolvedValue({ granted: true } as never);
});

describe('rescheduleReminders', () => {
  it('null clears only our reminders and schedules nothing', async () => {
    await rescheduleReminders(null);
    expect(mocked.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);
    expect(mocked.cancelScheduledNotificationAsync).toHaveBeenCalledWith('r1');
    expect(mocked.scheduleNotificationAsync).not.toHaveBeenCalled();
  });

  it('cancels ours then schedules each planned reminder at its time', async () => {
    await rescheduleReminders({ learnerId: 'L1', plan });
    expect(mocked.cancelScheduledNotificationAsync).toHaveBeenCalledWith('r1');
    expect(mocked.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith('p1');
    expect(mocked.scheduleNotificationAsync).toHaveBeenCalledTimes(2);
    plan.forEach((r) => {
      expect(mocked.scheduleNotificationAsync).toHaveBeenCalledWith({
        content: reminderContent(r, 'L1'),
        trigger: { type: 'date', date: r.fireAt },
      });
    });
    const cancelOrder = mocked.cancelScheduledNotificationAsync.mock.invocationCallOrder[0];
    const scheduleOrder = mocked.scheduleNotificationAsync.mock.invocationCallOrder[0];
    expect(cancelOrder).toBeLessThan(scheduleOrder);
  });

  it('leaves the kinds it is told to keep, for the same Learner, and replaces the rest', async () => {
    mocked.getAllScheduledNotificationsAsync.mockResolvedValue([
      { identifier: 'port', content: { data: { jariyaReminder: true, kind: 'portion', learnerId: 'L1' } } },
      { identifier: 'rev', content: { data: { jariyaReminder: true, kind: 'review', learnerId: 'L1' } } },
      { identifier: 'other', content: { data: { jariyaReminder: true, kind: 'review', learnerId: 'L2' } } },
    ] as never);
    await rescheduleReminders({ learnerId: 'L1', plan: [plan[0]], keep: ['review'] });
    expect(mocked.cancelScheduledNotificationAsync).toHaveBeenCalledWith('port');
    expect(mocked.cancelScheduledNotificationAsync).toHaveBeenCalledWith('other');
    expect(mocked.cancelScheduledNotificationAsync).not.toHaveBeenCalledWith('rev');
    expect(mocked.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  });

  it('without permission cancels ours, schedules nothing and never prompts', async () => {
    mocked.getPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true } as never);
    await rescheduleReminders({ learnerId: 'L1', plan });
    expect(mocked.cancelScheduledNotificationAsync).toHaveBeenCalledWith('r1');
    expect(mocked.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(mocked.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('runs consecutive calls in order', async () => {
    const live: { identifier: string; content: { data: Record<string, unknown> } }[] = [];
    mocked.getAllScheduledNotificationsAsync.mockImplementation((async () => [...live]) as never);
    mocked.cancelScheduledNotificationAsync.mockImplementation((async (id: string) => {
      const i = live.findIndex((n) => n.identifier === id);
      if (i >= 0) live.splice(i, 1);
    }) as never);
    let n = 0;
    mocked.scheduleNotificationAsync.mockImplementation((async (req: { content: { data: Record<string, unknown> } }) => {
      await Promise.resolve();
      n += 1;
      live.push({ identifier: `s${n}`, content: { data: req.content.data } });
      return `s${n}`;
    }) as never);

    const first = rescheduleReminders({ learnerId: 'L1', plan });
    const second = rescheduleReminders({ learnerId: 'L1', plan: [plan[0]] });
    await Promise.all([first, second]);

    expect(mocked.cancelScheduledNotificationAsync).toHaveBeenCalledWith('s1');
    expect(mocked.cancelScheduledNotificationAsync).toHaveBeenCalledWith('s2');
    expect(live).toHaveLength(1);
  });

  it('cancels the ones that registered when a schedule call rejects, then rejects', async () => {
    mocked.scheduleNotificationAsync
      .mockResolvedValueOnce('ok-1' as never)
      .mockRejectedValueOnce(new Error('boom'));
    await expect(rescheduleReminders({ learnerId: 'L1', plan })).rejects.toThrow('boom');
    expect(mocked.cancelScheduledNotificationAsync).toHaveBeenCalledWith('ok-1');
  });

  it('still runs the next call after a failed one', async () => {
    mocked.scheduleNotificationAsync.mockRejectedValueOnce(new Error('boom'));
    const failed = rescheduleReminders({ learnerId: 'L1', plan });
    const next = rescheduleReminders({ learnerId: 'L1', plan: [plan[0]] });
    await expect(failed).rejects.toThrow('boom');
    await expect(next).resolves.toBeUndefined();
    expect(mocked.scheduleNotificationAsync).toHaveBeenCalledTimes(plan.length + 1);
  });
});
