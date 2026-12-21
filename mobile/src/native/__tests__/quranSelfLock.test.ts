import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

jest.mock('expo-modules-core', () => ({ requireOptionalNativeModule: jest.fn() }));
jest.mock('../../config', () => ({ config: { quranLockEnabled: true } }));

const requireMock = requireOptionalNativeModule as jest.Mock;

function load() {
  let m!: typeof import('../quranSelfLock');
  jest.isolateModules(() => {
    m = require('../quranSelfLock');
  });
  return m;
}

const setOS = (os: string) => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
const realOS = Platform.OS;
afterEach(() => {
  setOS(realOS);
  requireMock.mockReset();
});

describe('quranSelfLock wrapper', () => {
  it('is unavailable and harmless without the native module', async () => {
    setOS('ios');
    requireMock.mockReturnValue(null);
    const { isSelfLockAvailable, quranSelfLockNative } = load();
    expect(isSelfLockAvailable()).toBe(false);
    expect(await quranSelfLockNative.state()).toBeNull();
    expect(await quranSelfLockNative.pickJariya({ title: '', done: '', cancel: '' })).toBe(false);
    await expect(quranSelfLockNative.markDoneToday('2026-12-19')).resolves.toBeUndefined();
    await expect(quranSelfLockNative.clearDoneToday('2026-12-19')).resolves.toBeUndefined();
  });

  it('never asks for the module on Android', () => {
    setOS('android');
    requireMock.mockReturnValue({ isSupported: () => true });
    expect(load().isSelfLockAvailable()).toBe(false);
    expect(requireMock).not.toHaveBeenCalled();
  });

  it('passes calls through on iOS and turns a native rejection into the fallback', async () => {
    setOS('ios');
    const native = {
      isSupported: () => true,
      markDoneToday: jest.fn(async () => undefined),
      clearDoneToday: jest.fn(async () => undefined),
      requestAuthorization: jest.fn(async () => {
        throw new Error('boom');
      }),
    };
    requireMock.mockReturnValue(native);
    const { isSelfLockAvailable, quranSelfLockNative } = load();
    expect(isSelfLockAvailable()).toBe(true);
    await quranSelfLockNative.markDoneToday('2026-12-19');
    expect(native.markDoneToday).toHaveBeenCalledWith('2026-12-19');
    await quranSelfLockNative.clearDoneToday('2026-12-19');
    expect(native.clearDoneToday).toHaveBeenCalledWith('2026-12-19');
    expect(await quranSelfLockNative.requestAuthorization()).toBe('denied');
  });

  it('reapply is a safe no-op without the module and calls through with it', async () => {
    setOS('android');
    requireMock.mockReturnValue(null);
    await expect(load().quranSelfLockNative.reapply()).resolves.toBeUndefined();
    setOS('ios');
    const native = { isSupported: () => true, reapply: jest.fn(async () => undefined) };
    requireMock.mockReturnValue(native);
    await load().quranSelfLockNative.reapply();
    expect(native.reapply).toHaveBeenCalledTimes(1);
  });
});

describe('quranSelfLock child mode', () => {
  it('asks as an individual by default and as a child on request', async () => {
    setOS('ios');
    const native = {
      isSupported: () => true,
      requestAuthorization: jest.fn(async (member: string) => (member === 'child' ? 'not_child' : 'approved')),
    };
    requireMock.mockReturnValue(native);
    const { quranSelfLockNative } = load();
    expect(await quranSelfLockNative.requestAuthorization()).toBe('approved');
    expect(native.requestAuthorization).toHaveBeenLastCalledWith('individual');
    expect(await quranSelfLockNative.requestAuthorization('child')).toBe('not_child');
    expect(native.requestAuthorization).toHaveBeenLastCalledWith('child');
  });

  it('gives the permission back, and says false when it cannot', async () => {
    setOS('ios');
    const native = { isSupported: () => true, giveBackAuthorization: jest.fn(async () => true) };
    requireMock.mockReturnValue(native);
    expect(await load().quranSelfLockNative.giveBackAuthorization()).toBe(true);
    requireMock.mockReturnValue(null);
    expect(await load().quranSelfLockNative.giveBackAuthorization()).toBe(false);
  });

  it('passes the child rules to configure untouched', async () => {
    setOS('ios');
    const native = { isSupported: () => true, configure: jest.fn(async () => undefined) };
    requireMock.mockReturnValue(native);
    const c = { enabled: true, startMinutes: 960, mode: 'child' as const, openUntilMs: null, lastSyncMs: 1, doneToday: false };
    await load().quranSelfLockNative.configure(c);
    expect(native.configure).toHaveBeenCalledWith(c);
  });

  it('every new call is a harmless no-op without the module', async () => {
    setOS('ios');
    requireMock.mockReturnValue(null);
    const { quranSelfLockNative } = load();
    expect(await quranSelfLockNative.requestAuthorization('child')).toBe('denied');
    expect(await quranSelfLockNative.giveBackAuthorization()).toBe(false);
    await expect(
      quranSelfLockNative.configure({ enabled: true, startMinutes: 960, mode: 'child', lastSyncMs: 1 }),
    ).resolves.toBeUndefined();
  });
});

describe('quranSelfLock feature flag', () => {
  it('is unavailable with EXPO_PUBLIC_QURAN_LOCK off, even with the module', () => {
    setOS('ios');
    requireMock.mockReturnValue({ isSupported: () => true });
    let m!: typeof import('../quranSelfLock');
    jest.isolateModules(() => {
      jest.doMock('../../config', () => ({ config: { quranLockEnabled: false } }));
      m = require('../quranSelfLock');
    });
    expect(m.isSelfLockAvailable()).toBe(false);
  });
});
