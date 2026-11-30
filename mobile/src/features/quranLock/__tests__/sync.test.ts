import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../../../api/client';
import { quranLockNative } from '../../../native/quranLock';
import { drainOutbox } from '../../../sync/drain';
import { syncQuranLock, unlockForToday } from '../sync';

jest.mock('../../../api/client', () => {
  const { ApiError } = jest.requireActual<typeof import('../../../api/errors')>('../../../api/errors');
  return { api: jest.fn(), ApiError };
});
jest.mock('../../../api/supabase', () => ({}));
jest.mock('../../../sync/drain', () => ({ drainOutbox: jest.fn(async () => ({})) }));
jest.mock('../../../sync/identity', () => ({ currentUserId: jest.fn(async () => 'user-1') }));
jest.mock('../../../native/quranLock', () => ({
  quranLockNative: {
    isSupported: jest.fn(() => true),
    getPermissions: jest.fn(),
    openUsageAccessSettings: jest.fn(),
    openOverlaySettings: jest.fn(),
    configure: jest.fn(async () => undefined),
    clear: jest.fn(async () => undefined),
    unlockUntil: jest.fn(async () => undefined),
    drainTamper: jest.fn(async () => []),
    listLaunchableApps: jest.fn(),
  },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const { ApiError } = jest.requireActual<typeof import('../../../api/errors')>('../../../api/errors');
const apiMock = api as jest.Mock;
const native = quranLockNative as jest.Mocked<typeof quranLockNative>;
const drain = drainOutbox as jest.Mock;

const NOW = 1_800_000_000_000;
const state = {
  enabled: true,
  locked: true,
  lockFromMs: NOW - 3_600_000,
  lockUntilMs: NOW + 3_600_000,
  unlockedUntilMs: null,
  serverNowMs: NOW - 5,
  allowlist: [{ package: 'com.whatsapp', label: 'WhatsApp' }],
  reason: null,
};
const STATE_PATH = '/v1/learners/kid/quran-lock/state';
const TAMPER_PATH = '/v1/learners/kid/quran-lock/tamper';

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  native.drainTamper.mockResolvedValue([]);
  apiMock.mockReset();
});

describe('syncQuranLock', () => {
  it('applies server state to configure()', async () => {
    apiMock.mockResolvedValue(state);
    await expect(syncQuranLock('kid', () => NOW)).resolves.toBe('applied');
    expect(apiMock).toHaveBeenCalledWith(STATE_PATH, expect.anything());
    expect(native.configure).toHaveBeenCalledWith({
      enabled: true,
      lockFromMs: state.lockFromMs,
      lockUntilMs: state.lockUntilMs,
      unlockedUntilMs: null,
      allowlist: ['com.whatsapp'],
      lastCheckinMs: state.serverNowMs,
      failOpenAfterMs: 86_400_000,
      openAppUri: 'jariya://today',
    });
    expect(native.clear).not.toHaveBeenCalled();
  });

  describe('goal-completion unlock survives syncs', () => {
    const configured = () => native.configure.mock.calls[0][0];

    it('locked:false inside the window yields unlockedUntilMs = lockUntilMs', async () => {
      apiMock.mockResolvedValue({ ...state, locked: false, unlockedUntilMs: null });
      await syncQuranLock('kid', () => NOW);
      expect(configured().unlockedUntilMs).toBe(state.lockUntilMs);
    });

    it('a later parent override wins over lockUntilMs', async () => {
      const later = state.lockUntilMs + 600_000;
      apiMock.mockResolvedValue({ ...state, locked: false, unlockedUntilMs: later });
      await syncQuranLock('kid', () => NOW);
      expect(configured().unlockedUntilMs).toBe(later);
    });

    it('an earlier override does not shorten the unlock', async () => {
      apiMock.mockResolvedValue({ ...state, locked: false, unlockedUntilMs: NOW + 60_000 });
      await syncQuranLock('kid', () => NOW);
      expect(configured().unlockedUntilMs).toBe(state.lockUntilMs);
    });

    it('locked:true passes state.unlockedUntilMs through', async () => {
      apiMock.mockResolvedValue({ ...state, locked: true, unlockedUntilMs: null });
      await syncQuranLock('kid', () => NOW);
      expect(configured().unlockedUntilMs).toBeNull();
    });

    it('locked:false outside the window is unchanged', async () => {
      const before = { ...state, locked: false, lockFromMs: NOW + 1000, lockUntilMs: NOW + 5000, serverNowMs: NOW };
      apiMock.mockResolvedValue(before);
      await syncQuranLock('kid', () => NOW);
      expect(configured().unlockedUntilMs).toBeNull();
      native.configure.mockClear();
      apiMock.mockResolvedValue({ ...before, lockFromMs: NOW - 5000, lockUntilMs: NOW - 1000 });
      await syncQuranLock('kid', () => NOW);
      expect(configured().unlockedUntilMs).toBeNull();
    });
  });

  it('clears on enabled false', async () => {
    apiMock.mockResolvedValue({ ...state, enabled: false, locked: false });
    await expect(syncQuranLock('kid', () => NOW)).resolves.toBe('cleared');
    expect(native.clear).toHaveBeenCalledTimes(1);
    expect(native.configure).not.toHaveBeenCalled();
  });

  it('clears on reason moved', async () => {
    apiMock.mockResolvedValue({ ...state, enabled: false, reason: 'moved' });
    await expect(syncQuranLock('kid', () => NOW)).resolves.toBe('cleared');
    expect(native.clear).toHaveBeenCalledTimes(1);
  });

  it('clears on 401', async () => {
    apiMock.mockRejectedValue(new ApiError(401, 'unauthorized', 'Please sign in again.'));
    await expect(syncQuranLock('kid', () => NOW)).resolves.toBe('cleared');
    expect(native.clear).toHaveBeenCalledTimes(1);
  });

  it('offline leaves config untouched and returns offline', async () => {
    apiMock.mockRejectedValue(new ApiError(0, 'offline', 'offline'));
    await expect(syncQuranLock('kid', () => NOW)).resolves.toBe('offline');
    expect(native.configure).not.toHaveBeenCalled();
    expect(native.clear).not.toHaveBeenCalled();
  });

  it('treats a server error like offline rather than unlocking', async () => {
    apiMock.mockRejectedValue(new ApiError(503, 'unavailable', 'x'));
    await expect(syncQuranLock('kid', () => NOW)).resolves.toBe('offline');
    expect(native.clear).not.toHaveBeenCalled();
  });

  it('drains outbox before fetching', async () => {
    const order: string[] = [];
    drain.mockImplementation(async () => {
      order.push('drain');
      return {};
    });
    apiMock.mockImplementation(async () => {
      order.push('state');
      return state;
    });
    await syncQuranLock('kid', () => NOW);
    expect(order).toEqual(['drain', 'state']);
    expect(drain).toHaveBeenCalledWith('user-1');
  });

  it('still fetches state when the outbox drain throws', async () => {
    drain.mockRejectedValueOnce(new Error('boom'));
    apiMock.mockResolvedValue(state);
    await expect(syncQuranLock('kid', () => NOW)).resolves.toBe('applied');
  });

  it('does nothing natively when the module is unsupported', async () => {
    native.isSupported.mockReturnValueOnce(false);
    await expect(syncQuranLock('kid', () => NOW)).resolves.toBe('offline');
    expect(apiMock).not.toHaveBeenCalled();
    expect(native.configure).not.toHaveBeenCalled();
  });

  describe('tamper events', () => {
    it('are posted after the state sync', async () => {
      apiMock.mockImplementation(async (path: string) => (path === STATE_PATH ? state : undefined));
      native.drainTamper.mockResolvedValue(['usage_access_revoked', 'service_stopped']);
      await syncQuranLock('kid', () => NOW);
      expect(apiMock).toHaveBeenCalledWith(TAMPER_PATH, {
        method: 'POST',
        body: { type: 'usage_access_revoked' },
      });
      expect(apiMock).toHaveBeenCalledWith(TAMPER_PATH, {
        method: 'POST',
        body: { type: 'service_stopped' },
      });
    });

    it('are re-queued on failure and retried on the next sync', async () => {
      native.drainTamper.mockResolvedValueOnce(['overlay_revoked']);
      apiMock.mockImplementation(async (path: string) => {
        if (path === STATE_PATH) return state;
        throw new ApiError(0, 'offline', 'offline');
      });
      await syncQuranLock('kid', () => NOW);

      apiMock.mockReset();
      apiMock.mockImplementation(async (path: string) => (path === STATE_PATH ? state : undefined));
      await syncQuranLock('kid', () => NOW);
      const posts = apiMock.mock.calls.filter((c) => c[0] === TAMPER_PATH);
      expect(posts).toHaveLength(1);
      expect(posts[0][1]).toEqual({ method: 'POST', body: { type: 'overlay_revoked' } });

      apiMock.mockClear();
      await syncQuranLock('kid', () => NOW);
      expect(apiMock.mock.calls.filter((c) => c[0] === TAMPER_PATH)).toHaveLength(0);
    });

    it('are dropped on a 4xx refusal (not the lock device) instead of retried forever', async () => {
      native.drainTamper.mockResolvedValueOnce(['overlay_revoked']);
      apiMock.mockImplementation(async (path: string) => {
        if (path === STATE_PATH) return state;
        throw new ApiError(403, 'not_lock_device', 'no');
      });
      await syncQuranLock('kid', () => NOW);
      apiMock.mockReset();
      apiMock.mockResolvedValue(state);
      await syncQuranLock('kid', () => NOW);
      expect(apiMock.mock.calls.filter((c) => c[0] === TAMPER_PATH)).toHaveLength(0);
    });

    it('are still collected while offline so they are not lost', async () => {
      native.drainTamper.mockResolvedValueOnce(['service_stopped']);
      apiMock.mockRejectedValue(new ApiError(0, 'offline', 'offline'));
      await syncQuranLock('kid', () => NOW);
      apiMock.mockReset();
      apiMock.mockImplementation(async (path: string) => (path === STATE_PATH ? state : undefined));
      await syncQuranLock('kid', () => NOW);
      expect(apiMock).toHaveBeenCalledWith(TAMPER_PATH, {
        method: 'POST',
        body: { type: 'service_stopped' },
      });
    });
  });
});

describe('unlockForToday', () => {
  it('calls unlockUntil with cached lockUntilMs', async () => {
    apiMock.mockResolvedValue(state);
    await syncQuranLock('kid', () => NOW);
    await unlockForToday(() => NOW);
    expect(native.unlockUntil).toHaveBeenCalledWith(state.lockUntilMs);
  });

  it('is a no-op when Quran Lock is not active on this device', async () => {
    await unlockForToday(() => NOW);
    expect(native.unlockUntil).not.toHaveBeenCalled();
  });

  it('is a no-op for a different learner than the locked one', async () => {
    apiMock.mockResolvedValue(state);
    await syncQuranLock('kid', () => NOW);
    await unlockForToday(() => NOW, 'someone-else');
    expect(native.unlockUntil).not.toHaveBeenCalled();
  });

  it('is a no-op after the lock was cleared', async () => {
    apiMock.mockResolvedValueOnce(state);
    await syncQuranLock('kid', () => NOW);
    apiMock.mockResolvedValueOnce({ ...state, enabled: false });
    await syncQuranLock('kid', () => NOW);
    await unlockForToday(() => NOW);
    expect(native.unlockUntil).not.toHaveBeenCalled();
  });

  it('does not unlock for a window that already ended', async () => {
    apiMock.mockResolvedValue(state);
    await syncQuranLock('kid', () => NOW);
    await unlockForToday(() => state.lockUntilMs + 1);
    expect(native.unlockUntil).not.toHaveBeenCalled();
  });

  it('never throws when the native call fails', async () => {
    apiMock.mockResolvedValue(state);
    await syncQuranLock('kid', () => NOW);
    native.unlockUntil.mockRejectedValueOnce(new Error('native boom'));
    await expect(unlockForToday(() => NOW)).resolves.toBeUndefined();
  });
});
