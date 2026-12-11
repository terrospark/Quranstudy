import * as AppleAuthentication from 'expo-apple-authentication';
import { supabase } from '../../../api/supabase';
import { appleCodeForDeletion } from '../appleSignIn';

jest.mock('expo-apple-authentication', () => ({
  isAvailableAsync: jest.fn(async () => true),
  signInAsync: jest.fn(),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}));
jest.mock('expo-crypto', () => ({}));
jest.mock('../../../api/supabase', () => ({ supabase: { auth: { getSession: jest.fn() } } }));

const getSession = supabase.auth.getSession as jest.Mock;
const signInAsync = AppleAuthentication.signInAsync as jest.Mock;
const isAvailable = AppleAuthentication.isAvailableAsync as jest.Mock;
const session = (app_metadata: object | null) => ({ data: { session: app_metadata && { user: { app_metadata } } } });

beforeEach(() => {
  jest.clearAllMocks();
  isAvailable.mockResolvedValue(true);
});

describe('appleCodeForDeletion', () => {
  it('asks Apple for a fresh code when the account signs in with Apple', async () => {
    getSession.mockResolvedValue(session({ provider: 'apple', providers: ['apple'] }));
    signInAsync.mockResolvedValue({ authorizationCode: 'c1' });
    await expect(appleCodeForDeletion()).resolves.toEqual({ status: 'code', code: 'c1' });
    expect(signInAsync).toHaveBeenCalledWith({ requestedScopes: [] });
  });

  it('also when Apple is a linked provider, not the first one', async () => {
    getSession.mockResolvedValue(session({ provider: 'email', providers: ['email', 'apple'] }));
    signInAsync.mockResolvedValue({ authorizationCode: 'c2' });
    await expect(appleCodeForDeletion()).resolves.toEqual({ status: 'code', code: 'c2' });
  });

  it('skips Apple for email accounts', async () => {
    getSession.mockResolvedValue(session({ provider: 'email', providers: ['email'] }));
    await expect(appleCodeForDeletion()).resolves.toEqual({ status: 'none' });
    expect(signInAsync).not.toHaveBeenCalled();
  });

  it('skips Apple where there is no Apple sheet (browser)', async () => {
    getSession.mockResolvedValue(session({ provider: 'apple' }));
    isAvailable.mockResolvedValue(false);
    await expect(appleCodeForDeletion()).resolves.toEqual({ status: 'none' });
    expect(signInAsync).not.toHaveBeenCalled();
  });

  it('reports a closed sheet as cancelled, so nothing is deleted', async () => {
    getSession.mockResolvedValue(session({ provider: 'apple' }));
    signInAsync.mockRejectedValue(Object.assign(new Error('x'), { code: 'ERR_REQUEST_CANCELED' }));
    await expect(appleCodeForDeletion()).resolves.toEqual({ status: 'cancelled' });
  });

  it('deletes without the code when Apple fails for another reason', async () => {
    getSession.mockResolvedValue(session({ provider: 'apple' }));
    signInAsync.mockRejectedValue(new Error('network'));
    await expect(appleCodeForDeletion()).resolves.toEqual({ status: 'none' });
  });
});
