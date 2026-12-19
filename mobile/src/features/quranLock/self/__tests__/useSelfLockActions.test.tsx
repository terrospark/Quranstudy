import { act, renderHook } from '@testing-library/react-native';
import { ensureNotificationPermission } from '../../../../notifications/permission';
import { quranSelfLockNative } from '../../../../native/quranSelfLock';
import { setSelfLockOwner } from '../bridge';
import { useSelfLock } from '../useSelfLock';

jest.mock('../../../../native/quranSelfLock', () => ({
  quranSelfLockNative: {
    state: jest.fn(async () => null),
    requestAuthorization: jest.fn(async () => 'approved'),
    pickApps: jest.fn(async () => ({ apps: 2, categories: 0, websites: 0 })),
    pickJariya: jest.fn(async () => true),
    configure: jest.fn(async () => undefined),
  },
}));
jest.mock('../../../../notifications/permission', () => ({ ensureNotificationPermission: jest.fn(async () => true) }));
jest.mock('../bridge', () => ({ setSelfLockOwner: jest.fn(async () => undefined) }));

const native = quranSelfLockNative as unknown as Record<string, jest.Mock>;

beforeEach(() => jest.clearAllMocks());

describe('useSelfLock turn-on steps', () => {
  it('needs a Daily Portion before asking for anything', async () => {
    const { result } = await renderHook(() => useSelfLock('L1', false));
    let step: string | undefined;
    await act(async () => {
      step = await result.current.turnOn();
    });
    expect(step).toBe('needsPortion');
    expect(native.requestAuthorization).not.toHaveBeenCalled();
  });

  it('stops when Screen Time is refused or the picker is cancelled', async () => {
    const { result } = await renderHook(() => useSelfLock('L1', true));
    native.requestAuthorization.mockResolvedValueOnce('denied');
    let step: string | undefined;
    await act(async () => {
      step = await result.current.turnOn();
    });
    expect(step).toBe('denied');
    native.pickApps.mockResolvedValueOnce(null);
    await act(async () => {
      step = await result.current.turnOn();
    });
    expect(step).toBe('cancelled');
    expect(native.configure).not.toHaveBeenCalled();
  });

  it('switches on only after Jariya is picked, and records who owns the lock', async () => {
    const { result } = await renderHook(() => useSelfLock('L1', true));
    let step: string | undefined;
    await act(async () => {
      step = await result.current.turnOn();
    });
    expect(step).toBe('jariya');
    expect(native.configure).not.toHaveBeenCalled();

    native.pickJariya.mockResolvedValueOnce(false);
    await act(async () => {
      step = await result.current.chooseJariya();
    });
    expect(step).toBe('jariyaRetry');
    expect(native.configure).not.toHaveBeenCalled();

    await act(async () => {
      step = await result.current.chooseJariya();
    });
    expect(step).toBe('done');
    expect(ensureNotificationPermission).toHaveBeenCalledWith({ ask: true });
    expect(native.configure).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: true, startMinutes: 540, notificationsAllowed: true }),
    );
    expect(native.configure.mock.calls[0][0].copy.title).toBe('Quran first');
    expect(setSelfLockOwner).toHaveBeenCalledWith('L1');
  });

  it('turning off switches the lock off and forgets the owner', async () => {
    const { result } = await renderHook(() => useSelfLock('L1', true));
    await act(async () => {
      await result.current.turnOff();
    });
    expect(native.configure).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
    expect(setSelfLockOwner).toHaveBeenCalledWith(null);
  });
});
