import { describe, expect, it } from 'vitest';
import {
  FAIL_OPEN_AFTER_MS,
  MAX_OVERRIDE_MINUTES,
  computeLockState,
  dayCountsForLock,
  isGoalCompletable,
  isStale,
  type LockInputs,
} from '../../src/quranLock/state.js';

const LAGOS = 'Africa/Lagos'; // UTC+1, no DST
const NY = 'America/New_York';

// Lagos local time -> Date (UTC+1)
const lagos = (iso: string) => new Date(`${iso}+01:00`);

function inputs(over: Partial<LockInputs> = {}): LockInputs {
  return {
    enabled: true,
    lockStartTime: '16:00',
    timezone: LAGOS,
    now: lagos('2026-11-25T17:00:00'),
    completedToday: false,
    goalCompletable: true,
    overrideUntil: null,
    ...over,
  };
}

describe('constants', () => {
  it('exports the agreed limits', () => {
    expect(MAX_OVERRIDE_MINUTES).toBe(240);
    expect(FAIL_OPEN_AFTER_MS).toBe(86_400_000);
  });
});

describe('computeLockState', () => {
  it('locked before Lock Start Time is false', () => {
    expect(computeLockState(inputs({ now: lagos('2026-11-25T15:59:59') })).locked).toBe(false);
  });

  it('locked at exactly Lock Start Time is true', () => {
    const s = computeLockState(inputs({ now: lagos('2026-11-25T16:00:00') }));
    expect(s.locked).toBe(true);
    expect(s.lockFromMs).toBe(lagos('2026-11-25T16:00:00').getTime());
  });

  it('locked at 23:59 local is true', () => {
    expect(computeLockState(inputs({ now: lagos('2026-11-25T23:59:00') })).locked).toBe(true);
  });

  it('completedToday unlocks', () => {
    expect(computeLockState(inputs({ completedToday: true })).locked).toBe(false);
  });

  it('locked again next local day at Lock Start Time even if yesterday completed', () => {
    const day1 = computeLockState(
      inputs({ completedToday: true, now: lagos('2026-11-25T17:00:00') }),
    );
    expect(day1.locked).toBe(false);
    const justAfterMidnight = computeLockState(
      inputs({ completedToday: false, now: lagos('2026-11-26T00:00:00') }),
    );
    expect(justAfterMidnight.localDate).toBe('2026-11-26');
    expect(justAfterMidnight.locked).toBe(false); // before 16:00
    const next = computeLockState(
      inputs({ completedToday: false, now: lagos('2026-11-26T16:00:00') }),
    );
    expect(next.localDate).toBe('2026-11-26');
    expect(next.locked).toBe(true);
    expect(day1.localDate).toBe('2026-11-25');
    expect(next.lockUntilMs - day1.lockUntilMs).toBe(86_400_000);
    expect(day1.lockUntilMs).toBe(lagos('2026-11-26T00:00:00').getTime());
  });

  it('lockUntilMs is exclusive: at exactly next midnight the new day is not yet locked', () => {
    const s = computeLockState(inputs({ now: lagos('2026-11-26T00:00:00') }));
    expect(s.localDate).toBe('2026-11-26');
    expect(s.locked).toBe(false);
  });

  it('disabled is never locked', () => {
    expect(computeLockState(inputs({ enabled: false })).locked).toBe(false);
  });

  it('goalCompletable false is never locked', () => {
    expect(computeLockState(inputs({ goalCompletable: false })).locked).toBe(false);
  });

  it('override active at now < overrideUntil unlocks and sets unlockedUntilMs', () => {
    const until = lagos('2026-11-25T18:00:00');
    const s = computeLockState(inputs({ overrideUntil: until }));
    expect(s.locked).toBe(false);
    expect(s.unlockedUntilMs).toBe(until.getTime());
  });

  it('override at exactly overrideUntil is expired', () => {
    const now = lagos('2026-11-25T18:00:00');
    const s = computeLockState(inputs({ now, overrideUntil: now }));
    expect(s.locked).toBe(true);
    expect(s.unlockedUntilMs).toBeNull();
  });

  it('unlockedUntilMs is null with no override', () => {
    expect(computeLockState(inputs()).unlockedUntilMs).toBeNull();
  });

  it('lockFromMs/lockUntilMs use the timezone', () => {
    // 2026-11-25T21:30Z is 16:30 in New York (EST, UTC-5)
    const s = computeLockState(inputs({ timezone: NY, now: new Date('2026-11-25T21:30:00Z') }));
    expect(s.localDate).toBe('2026-11-25');
    expect(s.lockFromMs).toBe(Date.parse('2026-11-25T21:00:00Z'));
    expect(s.lockUntilMs).toBe(Date.parse('2026-11-26T05:00:00Z'));
    expect(s.locked).toBe(true);
  });

  it('uses the local date, not the UTC date', () => {
    // 2026-11-26T02:00Z is still 21:00 on 25 Nov in New York
    const s = computeLockState(inputs({ timezone: NY, now: new Date('2026-11-26T02:00:00Z') }));
    expect(s.localDate).toBe('2026-11-25');
    expect(s.locked).toBe(true);
  });

  it('is DST-safe: the next midnight is the real instant on a 23h or 25h day', () => {
    // US fall back: Sun 2026-11-01, local day is 25h. Midnight is EDT (UTC-4), next midnight EST (UTC-5).
    const fall = computeLockState(inputs({ timezone: NY, now: new Date('2026-11-01T22:00:00Z') }));
    expect(fall.localDate).toBe('2026-11-01');
    expect(fall.lockFromMs).toBe(Date.parse('2026-11-01T21:00:00Z')); // 16:00 EST
    expect(fall.locked).toBe(true);
    expect(fall.lockUntilMs).toBe(Date.parse('2026-11-02T05:00:00Z'));
    // US spring forward: Sun 2026-03-08, local day is 23h.
    const spring = computeLockState(
      inputs({ timezone: NY, now: new Date('2026-03-08T21:00:00Z') }),
    );
    expect(spring.localDate).toBe('2026-03-08');
    expect(spring.lockFromMs).toBe(Date.parse('2026-03-08T20:00:00Z')); // 16:00 EDT
    expect(spring.lockUntilMs).toBe(Date.parse('2026-03-09T04:00:00Z')); // 00:00 EDT
    expect(spring.locked).toBe(true);
  });
});

describe('isStale', () => {
  const now = new Date('2026-11-25T12:00:00Z');
  it('true at exactly 24h, false at 24h minus 1ms, true when never checked in', () => {
    expect(isStale(new Date(now.getTime() - FAIL_OPEN_AFTER_MS), now)).toBe(true);
    expect(isStale(new Date(now.getTime() - FAIL_OPEN_AFTER_MS + 1), now)).toBe(false);
    expect(isStale(null, now)).toBe(true);
  });
});

describe('isGoalCompletable', () => {
  it('reading is completable in ayahs, pages or juz, not in minutes or with no goal', () => {
    for (const unit of ['ayahs', 'pages', 'juz'])
      expect(isGoalCompletable({ unit, ways: 'read' })).toBe(true);
    expect(isGoalCompletable({ unit: 'minutes', ways: 'read' })).toBe(false);
    expect(isGoalCompletable(undefined)).toBe(false);
    expect(isGoalCompletable(null)).toBe(false);
  });

  it('a Daily Portion that can be memorized is always completable', () => {
    expect(isGoalCompletable({ unit: 'minutes', ways: 'either' })).toBe(true);
    expect(isGoalCompletable({ unit: 'ayahs', ways: 'memorize' })).toBe(true);
  });
});

describe('dayCountsForLock', () => {
  const day = (completed: boolean, adhkar_morning = false, adhkar_evening = false) => ({
    completed,
    adhkar_morning,
    adhkar_evening,
  });
  it('with adhkar off, the finished portion alone counts', () => {
    expect(dayCountsForLock(day(true), false)).toBe(true);
    expect(dayCountsForLock(day(false), false)).toBe(false);
    expect(dayCountsForLock(undefined, false)).toBe(false);
  });
  it('with adhkar required, a finished portion with no adhkar does not count', () => {
    expect(dayCountsForLock(day(true), true)).toBe(false);
  });
  it('with adhkar required, the morning or the evening alone is enough', () => {
    expect(dayCountsForLock(day(true, true, false), true)).toBe(true);
    expect(dayCountsForLock(day(true, false, true), true)).toBe(true);
  });
  it('adhkar without the portion never counts', () => {
    expect(dayCountsForLock(day(false, true, true), true)).toBe(false);
    expect(dayCountsForLock(day(false, true, true), false)).toBe(false);
  });
});
