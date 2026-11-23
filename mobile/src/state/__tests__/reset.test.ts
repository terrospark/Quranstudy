import AsyncStorage from '@react-native-async-storage/async-storage';
import { quranLockNative } from '../../native/quranLock';
import { resetSignedOutState } from '../reset';

jest.mock('../../api/supabase', () => ({}));
jest.mock('../../sync/outbox', () => ({ wipeAll: jest.fn(async () => undefined) }));
jest.mock('../../native/quranLock', () => ({
  quranLockNative: { clear: jest.fn(async () => undefined) },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

describe('resetSignedOutState quran lock', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('stops the native guard and removes the local lock keys', async () => {
    await AsyncStorage.setItem('jariya.quran-lock.cache', '{"learnerId":"a","lockUntilMs":1}');
    await AsyncStorage.setItem('jariya.quran-lock.tamper-pending', '["service_stopped"]');
    resetSignedOutState();
    expect(quranLockNative.clear).toHaveBeenCalledTimes(1);
    await new Promise<void>((r) => setTimeout(r, 0));
    expect(await AsyncStorage.getItem('jariya.quran-lock.cache')).toBeNull();
    expect(await AsyncStorage.getItem('jariya.quran-lock.tamper-pending')).toBeNull();
  });

  it('never throws when the native clear fails', () => {
    (quranLockNative.clear as jest.Mock).mockImplementationOnce(() => {
      throw new Error('native boom');
    });
    expect(() => resetSignedOutState()).not.toThrow();
    (quranLockNative.clear as jest.Mock).mockRejectedValueOnce(new Error('async boom'));
    expect(() => resetSignedOutState()).not.toThrow();
  });
});
