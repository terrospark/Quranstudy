import { useInterfaceLanguage } from '../../../i18n/store';
import { isReminderData, reminderContent } from '../content';
import type { PlannedReminder } from '../plan';

const at = new Date(2026, 11, 5, 6, 0);

beforeEach(() => useInterfaceLanguage.setState({ account: 'en', byLearner: {} }));
afterEach(() => useInterfaceLanguage.setState({ account: null, byLearner: {} }));

describe('reminderContent', () => {
  it('words a portion reminder and opens Today', () => {
    const c = reminderContent({ kind: 'portion', fireAt: at, catchUp: false }, 'L1');
    expect(c.title).toBe('Your Daily Portion');
    expect(c.body).toBe('A few quiet minutes with the Quran, whenever suits you.');
    expect(c.sound).toBe('default');
    expect(c.data).toEqual({ jariyaReminder: true, kind: 'portion', learnerId: 'L1', route: '/today' });
  });

  it('uses the gentle catch-up body', () => {
    const c = reminderContent({ kind: 'portion', fireAt: at, catchUp: true }, 'L1');
    expect(c.body).toBe("Your place is saved. A few ayat whenever you're ready.");
    expect(c.data.route).toBe('/today');
  });

  it('opens Review when Hifz is due', () => {
    const c = reminderContent({ kind: 'review', fireAt: at, due: 12, hifzFirst: true }, 'L1');
    expect(c.title).toBe('Review');
    expect(c.body).toBe('12 items are ready to review.');
    expect(c.data).toEqual({ jariyaReminder: true, kind: 'review', learnerId: 'L1', route: '/review' });
  });

  it('opens the word path when nothing in Hifz is due', () => {
    const c = reminderContent({ kind: 'review', fireAt: at, due: 1, hifzFirst: false }, 'L1');
    expect(c.body).toBe('1 item is ready to review.');
    expect(c.data.route).toBe('/practice/word-path');
  });

  it('never counts missed days or pressures', () => {
    const inputs: PlannedReminder[] = [
      { kind: 'portion', fireAt: at, catchUp: false },
      { kind: 'portion', fireAt: at, catchUp: true },
      ...[1, 2, 12, 99].flatMap((due) => [
        { kind: 'review' as const, fireAt: at, due, hifzFirst: true },
        { kind: 'review' as const, fireAt: at, due, hifzFirst: false },
      ]),
    ];
    for (const r of inputs) {
      const c = reminderContent(r, 'L1');
      expect(c.body).not.toMatch(/miss|streak|don't forget|behind|late/i);
      expect(c.title).not.toMatch(/miss|streak|don't forget|behind|late/i);
    }
  });
});

describe('isReminderData', () => {
  it('accepts our payload', () => {
    const { data } = reminderContent({ kind: 'portion', fireAt: at, catchUp: false }, 'L1');
    expect(isReminderData(data)).toBe(true);
  });

  it('rejects other notifications and malformed payloads', () => {
    expect(isReminderData({ prayerTimes: true })).toBe(false);
    expect(isReminderData(null)).toBe(false);
    expect(isReminderData(undefined)).toBe(false);
    expect(isReminderData('x')).toBe(false);
    expect(isReminderData({ jariyaReminder: true, kind: 'portion', learnerId: 'L1', route: '/elsewhere' })).toBe(false);
    expect(isReminderData({ jariyaReminder: true, kind: 'nope', learnerId: 'L1', route: '/today' })).toBe(false);
    expect(isReminderData({ jariyaReminder: true, kind: 'review', route: '/review' })).toBe(false);
  });
});
