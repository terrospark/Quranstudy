// Review Focus 5: signing in as a child on a phone with a Self-lock leaves no Self-lock behind.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { OWNER_KEY } from '../../features/quranLock/self/bridge';
import { quranSelfLockNative } from '../../native/quranSelfLock';
import { joinWithPairing } from '../childSession';

jest.mock('../supabase', () => ({ supabase: { auth: { setSession: jest.fn(async () => ({ error: null })) } } }));
jest.mock('../../config', () => ({ config: { apiBaseUrl: 'http://api.test' } }));
jest.mock('../queryClient', () => ({ queryClient: { clear: jest.fn() } }));
jest.mock('../client', () => {
  const { ApiError } = jest.requireActual<typeof import('../errors')>('../errors');
  return { api: jest.fn(), ApiError };
});
jest.mock('../../native/quranSelfLock', () => ({ quranSelfLockNative: { clearAll: jest.fn(async () => undefined) } }));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

it('removes the Self-lock owner key and the saved lock when a child signs in', async () => {
  await AsyncStorage.setItem(OWNER_KEY, 'adult-learner');
  global.fetch = jest.fn(async () => ({
    ok: true,
    json: async () => ({ session: { accessToken: 'a', refreshToken: 'r' }, learnerId: 'kid' }),
  })) as never;
  await joinWithPairing('tok');
  await new Promise((r) => setTimeout(r, 10));
  expect(await AsyncStorage.getItem(OWNER_KEY)).toBeNull();
  expect(quranSelfLockNative.clearAll).toHaveBeenCalled();
});
