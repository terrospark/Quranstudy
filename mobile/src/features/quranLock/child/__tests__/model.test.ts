import {
  localOverrideEndMs,
  parseChildLockState,
  phoneStartMinutes,
  planChildSync,
  startMinutesOf,
  type ChildLockServerState,
} from '../model';

const answer = {
  enabled: true,
  locked: true,
  lockFromMs: 1,
  lockUntilMs: 2,
  unlockedUntilMs: null,
  serverNowMs: 1_000_000,
  reason: null,
  lockStartTime: '16:00',
  doneToday: false,
  goalReady: true,
  requireAdhkar: false,
  adhkarDone: false,
  today: '2026-11-25',
  allowlist: [],
};

describe('parseChildLockState', () => {
  it('reads requireAdhkar and adhkarDone, and takes them as false when missing', () => {
    const on = parseChildLockState({ ...answer, requireAdhkar: true, adhkarDone: true });
    expect(on?.requireAdhkar).toBe(true);
    expect(on?.adhkarDone).toBe(true);
    const { requireAdhkar: _r, adhkarDone: _d, ...old } = answer;
    const off = parseChildLockState(old);
    expect(off?.requireAdhkar).toBe(false);
    expect(off?.adhkarDone).toBe(false);
  });

  it('reads the server answer', () => {
    expect(parseChildLockState(answer)).toEqual({
      enabled: true,
      locked: true,
      lockFromMs: 1,
      lockUntilMs: 2,
      unlockedUntilMs: null,
      serverNowMs: 1_000_000,
      reason: null,
      lockStartTime: '16:00',
      doneToday: false,
      goalReady: true,
      requireAdhkar: false,
      adhkarDone: false,
      timezone: null,
      today: '2026-11-25',
    });
  });

  it('reads the zone the start time and day are in', () => {
    expect(parseChildLockState({ ...answer, timezone: 'Africa/Lagos' })?.timezone).toBe('Africa/Lagos');
    expect(parseChildLockState({ ...answer, timezone: '' })?.timezone).toBeNull();
    expect(parseChildLockState({ ...answer, timezone: 5 })?.timezone).toBeNull();
  });

  it('reads an older answer with no goalReady or today as ready, day unknown', () => {
    const { goalReady: _g, today: _t, ...old } = answer;
    expect(parseChildLockState(old)).toMatchObject({ goalReady: true, today: null });
    expect(parseChildLockState({ ...answer, goalReady: false })?.goalReady).toBe(false);
  });

  it('keeps reason moved and an override end', () => {
    const s = parseChildLockState({ ...answer, reason: 'moved', unlockedUntilMs: 5 });
    expect(s?.reason).toBe('moved');
    expect(s?.unlockedUntilMs).toBe(5);
  });

  it('rejects a missing doneToday or a lock start time that is not HH:MM', () => {
    const { doneToday: _d, ...noDone } = answer;
    expect(parseChildLockState(noDone)).toBeNull();
    expect(parseChildLockState({ ...answer, lockStartTime: '9:00' })).toBeNull();
  });

  it('never throws on garbage', () => {
    for (const junk of [undefined, null, 3, 'x', [], { enabled: 'yes' }]) {
      expect(parseChildLockState(junk)).toBeNull();
    }
  });
});

describe('startMinutesOf', () => {
  it('turns HH:MM into minutes', () => {
    expect(startMinutesOf('16:30')).toBe(990);
    expect(startMinutesOf('00:00')).toBe(0);
  });
});

describe('phoneStartMinutes', () => {
  // 2026-11-25 12:00 UTC; the zones below have no change of clocks around it.
  const now = Date.UTC(2026, 10, 25, 12, 0);

  it('reads the time as it is when the server said no zone', () => {
    expect(phoneStartMinutes('16:00', null, now, 'Asia/Singapore')).toBe(960);
  });

  it('keeps the time when the phone is in the same zone', () => {
    expect(phoneStartMinutes('16:00', 'Africa/Lagos', now, 'Africa/Lagos')).toBe(960);
  });

  it('moves it by the zone difference: a zone 8 hours ahead of the phone', () => {
    // 16:00 in Singapore (UTC+8) is 08:00 UTC.
    expect(phoneStartMinutes('16:00', 'Asia/Singapore', now, 'UTC')).toBe(8 * 60);
    // And a phone 8 hours behind the zone (Los Angeles, UTC-8 in November): 00:00.
    expect(phoneStartMinutes('16:00', 'Asia/Singapore', now, 'America/Los_Angeles')).toBe(0);
  });

  it('works with fixed offsets that never change clocks', () => {
    expect(phoneStartMinutes('09:30', 'Etc/GMT-3', now, 'Etc/GMT+5')).toBe(60 + 30); // 06:30Z -> 01:30
    expect(phoneStartMinutes('22:00', 'Etc/GMT+2', now, 'UTC')).toBe(0); // 00:00Z next day: a time of day
  });

  it("uses today's offset in the zone, summer or winter", () => {
    const summer = Date.UTC(2026, 6, 15, 12, 0);
    // New York is UTC-5 in November and UTC-4 in July.
    expect(phoneStartMinutes('16:00', 'America/New_York', now, 'UTC')).toBe(21 * 60);
    expect(phoneStartMinutes('16:00', 'America/New_York', summer, 'UTC')).toBe(20 * 60);
  });

  it('holds the result to the latest start, 23:00', () => {
    expect(phoneStartMinutes('23:44', null, now)).toBe(23 * 60);
    expect(phoneStartMinutes('23:30', 'Africa/Lagos', now, 'Africa/Lagos')).toBe(23 * 60);
  });

  it('uses the phone zone when none is given and falls back to the time as is for an unknown zone', () => {
    const offset = -new Date(Date.UTC(2026, 10, 25, 15, 0)).getTimezoneOffset();
    const wrapped = (((15 * 60 + offset) % 1440) + 1440) % 1440; // 16:00 Lagos is 15:00Z
    expect(phoneStartMinutes('16:00', 'Africa/Lagos', now)).toBe(Math.min(wrapped, 23 * 60));
    expect(phoneStartMinutes('16:00', 'Not/AZone', now, 'UTC')).toBe(960);
  });
});

describe('localOverrideEndMs', () => {
  it('is the phone clock plus what the server says is left (clock skew changes nothing)', () => {
    expect(localOverrideEndMs(1_000_600, 1_000_000, 50)).toBe(650);
    expect(localOverrideEndMs(1_000_600, 1_000_000, 50 + 3_600_000)).toBe(650 + 3_600_000);
  });

  it('is null with no override or an end in the past', () => {
    expect(localOverrideEndMs(null, 1_000_000, 50)).toBeNull();
    expect(localOverrideEndMs(999_000, 1_000_000, 50)).toBeNull();
    expect(localOverrideEndMs(1_000_000, 1_000_000, 50)).toBeNull();
  });
});

describe('planChildSync', () => {
  const server = parseChildLockState(answer) as ChildLockServerState;
  const base = { server, authorization: 'approved' as const, nativeDoneToday: false, alreadyReportedRevoked: false, localNowMs: 50, localDateKey: '2026-11-25' };

  it('lets go when the lock moved to another phone', () => {
    expect(planChildSync({ ...base, server: { ...server, reason: 'moved' } })).toEqual({ kind: 'let_go' });
  });

  it('is off when the Parent turned it off, even with the permission gone (no report)', () => {
    expect(planChildSync({ ...base, server: { ...server, enabled: false }, authorization: 'denied' })).toEqual({ kind: 'off' });
  });

  it('is on with the start minutes, the local override end and no report', () => {
    expect(planChildSync({ ...base, server: { ...server, unlockedUntilMs: 1_000_600 } })).toEqual({
      kind: 'on',
      startMinutes: 960,
      openUntilMs: 650,
      doneToday: false,
      reportRevoked: false,
    });
  });

  it('reports a removed permission once', () => {
    const r1 = planChildSync({ ...base, authorization: 'denied' });
    expect(r1).toMatchObject({ kind: 'on', reportRevoked: true });
    const r2 = planChildSync({ ...base, authorization: 'denied', alreadyReportedRevoked: true });
    expect(r2).toMatchObject({ kind: 'on', reportRevoked: false });
  });

  it('keeps an optimistic done mark until the server confirms', () => {
    expect(planChildSync({ ...base, nativeDoneToday: true })).toMatchObject({ doneToday: true });
    expect(planChildSync({ ...base, server: { ...server, doneToday: true } })).toMatchObject({ doneToday: true });
  });

  it('is off, not shielding, when the Daily Portion cannot be completed (unit changed to minutes while on)', () => {
    expect(planChildSync({ ...base, server: { ...server, goalReady: false } })).toEqual({ kind: 'off' });
  });

  it('puts the server zone into the start minutes the phone gets', () => {
    expect(planChildSync({ ...base, server: { ...server, timezone: 'Asia/Singapore' }, phoneTimeZone: 'UTC', localNowMs: Date.UTC(2026, 10, 25, 12, 0) })).toMatchObject({ startMinutes: 480 });
  });

  it("opens this phone when the server's day (in its zone) is on and done, even if the phone's date differs", () => {
    // 2026-11-25 20:00 UTC: Singapore already reads 2026-11-26 04:00; the phone (UTC) still says the 25th.
    const nowMs = Date.UTC(2026, 10, 25, 20, 0);
    const done = { ...server, doneToday: true, timezone: 'Asia/Singapore', today: '2026-11-26' };
    expect(planChildSync({ ...base, server: done, localNowMs: nowMs, localDateKey: '2026-11-25' })).toMatchObject({ doneToday: true });
    // The same answer a day later is yesterday's: not counted.
    expect(planChildSync({ ...base, server: done, localNowMs: nowMs + 86_400_000, localDateKey: '2026-11-26' })).toMatchObject({ doneToday: false });
    // A zone date that is not "now" there never counts, whatever the phone says.
    expect(planChildSync({ ...base, server: { ...done, today: '2026-11-25' }, localNowMs: nowMs, localDateKey: '2026-11-25' })).toMatchObject({ doneToday: false });
  });

  it("counts the server's done only for the phone's own date", () => {
    const done = { ...server, doneToday: true, today: '2026-11-24' };
    expect(planChildSync({ ...base, server: done })).toMatchObject({ doneToday: false });
    expect(planChildSync({ ...base, server: done, nativeDoneToday: true })).toMatchObject({ doneToday: true });
    expect(planChildSync({ ...base, server: { ...done, today: '2026-11-25' } })).toMatchObject({ doneToday: true });
    expect(planChildSync({ ...base, server: { ...done, today: null } })).toMatchObject({ doneToday: false });
  });
});
