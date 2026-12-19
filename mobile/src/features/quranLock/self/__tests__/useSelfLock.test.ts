import { clampStart, formatStart, pickedSummary, shieldColors, shieldCopy, statusLine } from '../useSelfLock';

jest.mock('../../../../native/quranSelfLock', () => ({ quranSelfLockNative: {} }));

describe('self-lock screen helpers', () => {
  it('keeps the Lock Start Time between 00:00 and 23:00 and formats it HH:MM', () => {
    expect(clampStart(-30)).toBe(0);
    expect(clampStart(23 * 60 + 30)).toBe(23 * 60);
    expect(formatStart(9 * 60)).toBe('09:00');
    expect(formatStart(16 * 60 + 30)).toBe('16:30');
    expect(formatStart(24 * 60)).toBe('23:00');
  });

  it('sums up what was picked, leaving out empty kinds', () => {
    expect(pickedSummary(null)).toBe('None chosen');
    expect(pickedSummary({ apps: 0, categories: 0, websites: 0 })).toBe('None chosen');
    expect(pickedSummary({ apps: 8, categories: 1, websites: 0 })).toBe('8 apps, 1 category');
    expect(pickedSummary({ apps: 1, categories: 0, websites: 2 })).toBe('1 app, 2 websites');
  });

  it('says whether the apps are locked, open because read, or open until the start time', () => {
    expect(statusLine({ lockedNow: true, doneToday: false, startMinutes: 540 })).toMatch(/^Locked now/);
    expect(statusLine({ lockedNow: false, doneToday: true, startMinutes: 540 })).toMatch(/is read$/);
    expect(statusLine({ lockedNow: false, doneToday: false, startMinutes: 540 })).toBe('Open until 09:00');
  });

  it('gives the shield every word it shows, one early-unlock label per unlock left', () => {
    const c = shieldCopy();
    for (const k of [
      'title',
      'subtitleLocked',
      'subtitleNoNotifications',
      'primary',
      'wait',
      'noneLeft',
      'notifyTitle',
      'notifyBody',
    ])
      expect(c[k]).toBeTruthy();
    expect(c.early1).toBe('Open for 15 minutes (1 left)');
    expect(c.early3).toBe('Open for 15 minutes (3 left)');
    expect(c.early4).toBeUndefined();
  });

  it('passes only plain #RRGGBB colours to the shield', () => {
    const colors = shieldColors({
      bg: '#FFFFFF',
      ink: '#111111',
      muted: 'rgba(0,0,0,0.5)',
      buttonFill: '#0A6B4F',
      buttonInk: '#fff',
      accent: '#0A6B4F',
    });
    expect(colors).toEqual({ background: '#FFFFFF', title: '#111111', primaryBg: '#0A6B4F', secondaryText: '#0A6B4F' });
  });
});
