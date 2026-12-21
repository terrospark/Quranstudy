// The self-lock rules are written once as cases in
// modules/quran-lock/ios/Shared/lock-rules-cases.json. The Swift copy (LockRules.swift) is run
// over the same file by ios/Tests/check-lock-rules.swift, a step in the iOS workflows of
// codemagic.yaml (not run by jest, and it cannot run on Linux).
import cases from '../../../../../modules/quran-lock/ios/Shared/lock-rules-cases.json';
import {
  EARLY_UNLOCKS_PER_DAY,
  EARLY_UNLOCK_MS,
  EARLY_WAIT_EXPIRES_MS,
  EARLY_WAIT_MS,
  FAIL_OPEN_AFTER_MS,
  nextWakeMs,
  shouldShield,
  tapEarlyUnlock,
  unlocksLeft,
  type EarlyTap,
  type Now,
  type SelfLockState,
} from '../rules';

interface Case {
  name: string;
  state: SelfLockState;
  now: Now;
  expect: {
    shouldShield: boolean;
    unlocksLeft: number;
    nextWakeMs?: number | null;
    tap?: { result: EarlyTap; state: SelfLockState };
  };
}

const all = cases.cases as Case[];

describe('self-lock rules (shared cases)', () => {
  it('uses the agreed values', () => {
    expect(EARLY_UNLOCK_MS).toBe(15 * 60_000);
    expect(EARLY_WAIT_MS).toBe(30_000);
    expect(EARLY_WAIT_EXPIRES_MS).toBe(10 * 60_000);
    expect(EARLY_UNLOCKS_PER_DAY).toBe(3);
  });

  it('child mode uses the agreed values', () => {
    expect(FAIL_OPEN_AFTER_MS).toBe(86_400_000);
  });

  it.each(all.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    expect(shouldShield(c.state, c.now)).toBe(c.expect.shouldShield);
    expect(unlocksLeft(c.state, c.now)).toBe(c.expect.unlocksLeft);
    if (c.expect.nextWakeMs !== undefined) {
      expect(nextWakeMs(c.state, c.now)).toBe(c.expect.nextWakeMs);
    }
    if (c.expect.tap) {
      const before = JSON.stringify(c.state);
      const out = tapEarlyUnlock(c.state, c.now);
      expect(out.result).toBe(c.expect.tap.result);
      expect(out.state).toEqual(c.expect.tap.state);
      expect(JSON.stringify(c.state)).toBe(before); // never mutates its input
    }
  });

  it('an unlocked tap opens the apps right away', () => {
    const c = all.find((x) => x.expect.tap?.result === 'unlocked')!;
    const { state } = tapEarlyUnlock(c.state, c.now);
    expect(shouldShield(state, c.now)).toBe(false);
    expect(shouldShield(state, { ...c.now, ms: c.now.ms + EARLY_UNLOCK_MS })).toBe(true);
  });
});
