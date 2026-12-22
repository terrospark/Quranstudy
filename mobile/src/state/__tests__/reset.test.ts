import AsyncStorage from '@react-native-async-storage/async-storage';
import { quranLockNative } from '../../native/quranLock';
import { resetSignedOutState } from '../reset';
import { useHeardInSalah } from '../../features/fatihah/heardInSalah';
import { wipeAll } from '../../sync/outbox';
import { rescheduleReminders } from '../../features/reminders/notifications';

jest.mock('../../api/supabase', () => ({}));
jest.mock('../../sync/outbox', () => ({ wipeAll: jest.fn(async () => undefined) }));
jest.mock('../../features/reminders/notifications', () => ({ rescheduleReminders: jest.fn(async () => undefined) }));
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

describe('resetSignedOutState and unsynced writes', () => {
  beforeEach(() => jest.clearAllMocks());

  it('keeps the queue on sign-out, so reading done offline still counts at the next sign-in', () => {
    resetSignedOutState();
    expect(wipeAll).not.toHaveBeenCalled();
  });

  it('wipes the queue when the account is deleted', () => {
    resetSignedOutState({ accountDeleted: true });
    expect(wipeAll).toHaveBeenCalledTimes(1);
  });
});

describe('resetSignedOutState and the answer about salah', () => {
  it('is kept on sign-out and erased with the account', () => {
    const last = { L1: { day: '2026-12-21', heard: true } };
    useHeardInSalah.setState({ last });
    resetSignedOutState();
    expect(useHeardInSalah.getState().last).toEqual(last);
    resetSignedOutState({ accountDeleted: true });
    expect(useHeardInSalah.getState().last).toEqual({});
  });
});

describe('resetSignedOutState reminders', () => {
  it('cancels the signed-out Learner\'s reminders', () => {
    (rescheduleReminders as jest.Mock).mockClear();
    resetSignedOutState();
    expect(rescheduleReminders).toHaveBeenCalledWith(null);
  });

  it('never throws when cancelling fails', () => {
    (rescheduleReminders as jest.Mock).mockImplementationOnce(() => {
      throw new Error('boom');
    });
    expect(() => resetSignedOutState()).not.toThrow();
  });

  it('swallows an async cancel failure', async () => {
    const onUnhandled = jest.fn();
    process.on('unhandledRejection', onUnhandled);
    (rescheduleReminders as jest.Mock).mockRejectedValueOnce(new Error('async boom'));
    resetSignedOutState();
    await new Promise<void>((r) => setTimeout(r, 0));
    process.off('unhandledRejection', onUnhandled);
    expect(onUnhandled).not.toHaveBeenCalled();
  });
});
