import { Platform } from 'react-native';
import { clearSelfLockLocal } from '../../features/quranLock/self/bridge';
import { joinWithPairing, joinWithPin } from '../childSession';
import { supabase } from '../supabase';

jest.mock('../supabase', () => ({ supabase: { auth: { setSession: jest.fn(async () => ({ error: null })) } } }));
jest.mock('../../config', () => ({ config: { apiBaseUrl: 'http://api.test' } }));
jest.mock('../queryClient', () => ({ queryClient: { clear: jest.fn() } }));
jest.mock('../../features/quranLock/self/bridge', () => ({ clearSelfLockLocal: jest.fn() }));
jest.mock('../client', () => {
  const { ApiError } = jest.requireActual<typeof import('../errors')>('../errors');
  return { api: jest.fn(), ApiError };
});

const setOS = (os: string) => Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
const realOS = Platform.OS;
const fetchMock = jest.fn();
const body = () => JSON.parse(fetchMock.mock.calls[fetchMock.mock.calls.length - 1][1].body);

beforeEach(() => {
  jest.clearAllMocks();
  global.fetch = fetchMock as never;
  fetchMock.mockResolvedValue({
    ok: true,
    json: async () => ({ session: { accessToken: 'a', refreshToken: 'r' }, learnerId: 'kid' }),
  });
});
afterAll(() => setOS(realOS));

describe('child sign-in bodies', () => {
  it('say platform ios on an iPhone, for both ways in', async () => {
    setOS('ios');
    await joinWithPairing('tok');
    expect(body()).toEqual({ token: 'tok', deviceLabel: 'iPhone or iPad', platform: 'ios' });
    await joinWithPin(' Mum@Example.COM ', '  Yusuf   Ali ', '123456');
    expect(body()).toEqual({ parentEmail: 'mum@example.com', username: 'Yusuf Ali', pin: '123456', deviceLabel: 'iPhone or iPad', platform: 'ios' });
  });

  it('stay as they were on Android', async () => {
    setOS('android');
    await joinWithPairing('tok');
    expect(body()).toEqual({ token: 'tok', deviceLabel: 'Android device' });
    await joinWithPin('mum@example.com', 'Star_1', '123456');
    expect(body()).toEqual({ parentEmail: 'mum@example.com', username: 'Star_1', pin: '123456', deviceLabel: 'Android device' });
  });
});

describe('adopt', () => {
  it('clears a Self-lock on this phone before it stores the child session', async () => {
    setOS('ios');
    await joinWithPairing('tok');
    expect(clearSelfLockLocal).toHaveBeenCalledTimes(1);
    expect((clearSelfLockLocal as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
      (supabase.auth.setSession as jest.Mock).mock.invocationCallOrder[0],
    );
  });
});
