import { renderHook, waitFor } from '@testing-library/react-native';
import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { supabase } from '../../api/supabase';
import { rescheduleReminders } from '../../features/reminders/notifications';
import { useSession } from '../session';

jest.mock('../../api/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
      onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
    },
  },
}));
jest.mock('../reset', () => ({ resetSignedOutState: jest.fn() }));
jest.mock('../../features/reminders/notifications', () => ({ rescheduleReminders: jest.fn(async () => undefined) }));

const getSession = supabase.auth.getSession as jest.Mock;

beforeEach(() => jest.clearAllMocks());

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
