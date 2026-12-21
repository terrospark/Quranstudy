import AsyncStorage from '@react-native-async-storage/async-storage';
import { quranSelfLockNative } from '../../../../native/quranSelfLock';
import {
  CHILD_LEARNER_KEY,
  CHILD_REQUIRE_ADHKAR_KEY,
  CHILD_REVOKED_KEY,
  CHILD_TAMPER_KEY,
  childLockLearner,
  clearChildLockDone,
  clearChildLockLocal,
  markChildLockDone,
  setChildLockLearner,
} from '../bridge';

jest.mock('../../../../native/quranSelfLock', () => ({
  quranSelfLockNative: {
    markDoneToday: jest.fn(async () => undefined),
    clearDoneToday: jest.fn(async () => undefined),
    clearAll: jest.fn(async () => undefined),
    giveBackAuthorization: jest.fn(async () => true),
  },
}));

const native = quranSelfLockNative as unknown as Record<'markDoneToday' | 'clearDoneToday' | 'clearAll' | 'giveBackAuthorization', jest.Mock>;
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

describe('child lock learner', () => {
  it('is saved, read back and forgotten', async () => {
    expect(await childLockLearner()).toBeNull();
    await setChildLockLearner('C1');
    expect(await AsyncStorage.getItem(CHILD_LEARNER_KEY)).toBe('C1');
    expect(await childLockLearner()).toBe('C1');
    await setChildLockLearner(null);
    expect(await childLockLearner()).toBeNull();
  });
});

describe('markChildLockDone', () => {
  it('marks today done for the Learner the lock is for', async () => {
    await setChildLockLearner('C1');
    await markChildLockDone('C1', new Date(2026, 11, 20, 18, 0));
    expect(native.markDoneToday).toHaveBeenCalledWith('2026-12-20');
  });

  it('does nothing for another Learner or when no Learner is stored', async () => {
    await markChildLockDone('C1');
    await setChildLockLearner('C1');
    await markChildLockDone('C2');
    await markChildLockDone(null);
    expect(native.markDoneToday).not.toHaveBeenCalled();
  });

  describe('when the Parent requires the adhkar too', () => {
    beforeEach(async () => {
      await setChildLockLearner('C1');
      await AsyncStorage.setItem(CHILD_REQUIRE_ADHKAR_KEY, '1');
    });

    it('does not mark the day while the adhkar is not done', async () => {
      await markChildLockDone('C1', new Date(2026, 11, 20, 18, 0));
      await markChildLockDone('C1', new Date(2026, 11, 20, 18, 0), { adhkarDone: false });
      expect(native.markDoneToday).not.toHaveBeenCalled();
    });

    it('marks it once the adhkar is done, however the portion and the adhkar came in order', async () => {
      await markChildLockDone('C1', new Date(2026, 11, 20, 18, 0), { adhkarDone: true });
      expect(native.markDoneToday).toHaveBeenCalledTimes(1);
      expect(native.markDoneToday).toHaveBeenCalledWith('2026-12-20');
    });
  });

  it('marks the day without the adhkar when the Parent does not require it', async () => {
    await setChildLockLearner('C1');
    await AsyncStorage.setItem(CHILD_REQUIRE_ADHKAR_KEY, '0');
    await markChildLockDone('C1', new Date(2026, 11, 20, 18, 0), { adhkarDone: false });
    expect(native.markDoneToday).toHaveBeenCalledWith('2026-12-20');
  });

  it('swallows native errors', async () => {
    await setChildLockLearner('C1');
    native.markDoneToday.mockRejectedValueOnce(new Error('boom'));
    await expect(markChildLockDone('C1')).resolves.toBeUndefined();
  });
});

describe('clearChildLockDone', () => {
  it("takes today's done mark back for the Learner the lock is for", async () => {
    await setChildLockLearner('C1');
    await clearChildLockDone('C1', new Date(2026, 11, 20, 18, 0));
    expect(native.clearDoneToday).toHaveBeenCalledWith('2026-12-20');
  });

  it('does nothing for another Learner or when no Learner is stored, and swallows native errors', async () => {
    await clearChildLockDone('C1');
    await setChildLockLearner('C1');
    await clearChildLockDone('C2');
    await clearChildLockDone(null);
    expect(native.clearDoneToday).not.toHaveBeenCalled();
    native.clearDoneToday.mockRejectedValueOnce(new Error('boom'));
    await expect(clearChildLockDone('C1')).resolves.toBeUndefined();
  });
});

describe('clearChildLockLocal', () => {
  it('clears the blocking, gives the permission back and removes the keys', async () => {
    for (const k of [CHILD_LEARNER_KEY, CHILD_REVOKED_KEY, CHILD_TAMPER_KEY, CHILD_REQUIRE_ADHKAR_KEY]) await AsyncStorage.setItem(k, 'x');
    clearChildLockLocal();
    await flush();
    expect(native.clearAll).toHaveBeenCalledTimes(1);
    expect(native.giveBackAuthorization).toHaveBeenCalledTimes(1);
    for (const k of [CHILD_LEARNER_KEY, CHILD_REVOKED_KEY, CHILD_TAMPER_KEY, CHILD_REQUIRE_ADHKAR_KEY]) {
      expect(await AsyncStorage.getItem(k)).toBeNull();
    }
  });

  it('leaves a phone without a child lock alone (the Self-lock handles its own)', async () => {
    clearChildLockLocal();
    await flush();
    expect(native.clearAll).not.toHaveBeenCalled();
    expect(native.giveBackAuthorization).not.toHaveBeenCalled();
  });

  it('never throws when the native module fails', async () => {
    await setChildLockLearner('C1');
    native.clearAll.mockRejectedValueOnce(new Error('boom'));
    expect(() => clearChildLockLocal()).not.toThrow();
    await flush();
  });
});
