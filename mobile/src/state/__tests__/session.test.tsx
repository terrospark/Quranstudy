import { renderHook, waitFor } from '@testing-library/react-native';
import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { supabase } from '../../api/supabase';
import { rescheduleReminders } from '../../features/reminders/notifications';
import { readStoredSession } from '../../api/storedSession';
import { useAuth } from '../auth';
import { useSession } from '../session';

jest.mock('../../api/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
      onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
    },
  },
}));
jest.mock('../../api/storedSession', () => ({ readStoredSession: jest.fn(async () => null) }));
jest.mock('../reset', () => ({ resetSignedOutState: jest.fn() }));
jest.mock('../../features/reminders/notifications', () => ({ rescheduleReminders: jest.fn(async () => undefined) }));

const getSession = supabase.auth.getSession as jest.Mock;

const storedSession = readStoredSession as jest.Mock;
const saved = { access_token: 'old', refresh_token: 'r', user: { id: 'u' } };

beforeEach(() => {
  jest.clearAllMocks();
  storedSession.mockResolvedValue(null);
});

describe('useSession reminders at start-up', () => {
  it('clears reminders when nobody is signed in', async () => {
    getSession.mockResolvedValue({ data: { session: null }, error: null });
    const { result } = await renderHook(() => useSession());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(rescheduleReminders).toHaveBeenCalledWith(null);
  });

  it('clears reminders when the refresh token was rejected', async () => {
    getSession.mockResolvedValue({ data: { session: null }, error: new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found') });
    const { result } = await renderHook(() => useSession());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(rescheduleReminders).toHaveBeenCalledWith(null);
  });

  it('keeps reminders when offline with an expired token', async () => {
    getSession.mockResolvedValue({ data: { session: null }, error: new AuthRetryableFetchError('Failed to fetch', 0) });
    const { result } = await renderHook(() => useSession());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(rescheduleReminders).not.toHaveBeenCalled();
  });

  it('keeps reminders when signed in', async () => {
    getSession.mockResolvedValue({ data: { session: { user: { id: 'u' } } }, error: null });
    const { result } = await renderHook(() => useSession());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(rescheduleReminders).not.toHaveBeenCalled();
  });
});

describe('useSession with a session saved on the phone', () => {
  it('opens the app on it before the token refresh answers', async () => {
    storedSession.mockResolvedValue(saved);
    getSession.mockReturnValue(new Promise(() => {}));
    const { result } = await renderHook(() => useSession());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).toEqual(saved);
    expect(useAuth.getState().state).toBe('in');
  });

  it('takes the refreshed session when it comes', async () => {
    storedSession.mockResolvedValue(saved);
    const fresh = { ...saved, access_token: 'new' };
    getSession.mockResolvedValue({ data: { session: fresh }, error: null });
    const { result } = await renderHook(() => useSession());
    await waitFor(() => expect(result.current.session).toEqual(fresh));
  });

  it('signs out when the server rejects the refresh token', async () => {
    storedSession.mockResolvedValue(saved);
    getSession.mockResolvedValue({ data: { session: null }, error: new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found') });
    const { result } = await renderHook(() => useSession());
    await waitFor(() => expect(result.current.session).toBeNull());
    expect(result.current.loading).toBe(false);
    expect(useAuth.getState().state).toBe('out');
  });

  it('stays signed in when offline with an expired token', async () => {
    storedSession.mockResolvedValue(saved);
    getSession.mockResolvedValue({ data: { session: null }, error: new AuthRetryableFetchError('Failed to fetch', 0) });
    const { result } = await renderHook(() => useSession());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.session).toEqual(saved);
    expect(useAuth.getState().state).toBe('in');
  });
});
