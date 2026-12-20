import {
  localOverrideEndMs,
  parseChildLockState,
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
  today: '2026-11-25',
  allowlist: [],
};

describe('parseChildLockState', () => {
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
      today: '2026-11-25',
    });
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

  it("counts the server's done only for the phone's own date", () => {
    const done = { ...server, doneToday: true, today: '2026-11-24' };
    expect(planChildSync({ ...base, server: done })).toMatchObject({ doneToday: false });
    expect(planChildSync({ ...base, server: done, nativeDoneToday: true })).toMatchObject({ doneToday: true });
    expect(planChildSync({ ...base, server: { ...done, today: '2026-11-25' } })).toMatchObject({ doneToday: true });
    expect(planChildSync({ ...base, server: { ...done, today: null } })).toMatchObject({ doneToday: false });
  });
});
