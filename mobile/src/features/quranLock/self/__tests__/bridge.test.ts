import AsyncStorage from '@react-native-async-storage/async-storage';
import { isSelfLockAvailable, quranSelfLockNative } from '../../../../native/quranSelfLock';
import {
  OWNER_KEY,
  clearSelfLockDone,
  clearSelfLockLocal,
  disableSelfLock,
  localDateKey,
  markSelfLockDone,
  selfLockOwner,
  setSelfLockOwner,
} from '../bridge';

jest.mock('../../../../native/quranSelfLock', () => ({
  isSelfLockAvailable: jest.fn(() => true),
  quranSelfLockNative: {
    markDoneToday: jest.fn(async () => undefined),
    clearDoneToday: jest.fn(async () => undefined),
    disable: jest.fn(async () => undefined),
    clearAll: jest.fn(async () => undefined),
  },
}));

const native = quranSelfLockNative as unknown as Record<'markDoneToday' | 'clearDoneToday' | 'disable' | 'clearAll', jest.Mock>;
const available = isSelfLockAvailable as jest.Mock;
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

beforeEach(async () => {
  jest.clearAllMocks();
  available.mockReturnValue(true);
  await AsyncStorage.clear();
});

describe('localDateKey', () => {
  it('is the phone-local yyyy-mm-dd', () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(localDateKey(new Date(2026, 11, 19, 0, 0))).toBe('2026-12-19');
  });
});

describe('owner', () => {
  it('is saved, read back and forgotten', async () => {
    expect(await selfLockOwner()).toBeNull();
    await setSelfLockOwner('L1');
    expect(await AsyncStorage.getItem(OWNER_KEY)).toBe('L1');
    expect(await selfLockOwner()).toBe('L1');
    await setSelfLockOwner(null);
    expect(await selfLockOwner()).toBeNull();
  });
});

describe('markSelfLockDone', () => {
  const day = new Date(2026, 11, 19, 10, 0);

  it("tells the phone today's portion is read when the owner finishes it", async () => {
    await setSelfLockOwner('L1');
    await markSelfLockDone('L1', day);
    expect(native.markDoneToday).toHaveBeenCalledWith('2026-12-19');
  });

  it("does not open the owner's lock for another Learner on the same account", async () => {
    await setSelfLockOwner('L1');
    await markSelfLockDone('child-1', day);
    expect(native.markDoneToday).not.toHaveBeenCalled();
  });

  it('does nothing when no self-lock is set up or none is available', async () => {
    await markSelfLockDone('L1', day);
    await setSelfLockOwner('L1');
    available.mockReturnValue(false);
    await markSelfLockDone('L1', day);
    await markSelfLockDone(null, day);
    expect(native.markDoneToday).not.toHaveBeenCalled();
  });
});

describe('clearSelfLockDone', () => {
  it("takes today's done mark back for the owner only, where the lock exists", async () => {
    const day = new Date(2026, 11, 19, 9, 0);
    await clearSelfLockDone('L1', day);
    await setSelfLockOwner('L1');
    await clearSelfLockDone('child-1', day);
    await clearSelfLockDone(null, day);
    expect(native.clearDoneToday).not.toHaveBeenCalled();
    available.mockReturnValue(false);
    await clearSelfLockDone('L1', day);
    expect(native.clearDoneToday).not.toHaveBeenCalled();
    available.mockReturnValue(true);
    await clearSelfLockDone('L1', day);
    expect(native.clearDoneToday).toHaveBeenCalledWith('2026-12-19');
  });
});

describe('disableSelfLock', () => {
  it('turns the native lock off only where it exists', async () => {
    await disableSelfLock();
    expect(native.disable).toHaveBeenCalledTimes(1);
    available.mockReturnValue(false);
    await disableSelfLock();
    expect(native.disable).toHaveBeenCalledTimes(1);
  });
});

describe('clearSelfLockLocal', () => {
  it('clears the native lock and forgets the owner, without throwing', async () => {
    await setSelfLockOwner('L1');
    native.clearAll.mockImplementationOnce(() => {
      throw new Error('native boom');
    });
    expect(() => clearSelfLockLocal()).not.toThrow();
    await flush();
    expect(await selfLockOwner()).toBeNull();
    clearSelfLockLocal();
    expect(native.clearAll).toHaveBeenCalledTimes(2);
  });
});
