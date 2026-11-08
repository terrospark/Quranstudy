import { ApiError, api } from '../client';
import { supabase } from '../supabase';
import { resetSignedOutState } from '../../state/reset';

jest.mock('../../state/reset', () => ({ resetSignedOutState: jest.fn() }));
jest.mock('../supabase', () => ({
  supabase: {
    auth: { getSession: jest.fn(), refreshSession: jest.fn(), signOut: jest.fn() },
  },
}));

const auth = supabase.auth as unknown as {
  getSession: jest.Mock;
  refreshSession: jest.Mock;
  signOut: jest.Mock;
};
const fetchMock = jest.fn();

function reply(status: number, body?: unknown) {
  return { status, ok: status >= 200 && status < 300, json: async () => body };
}

beforeEach(() => {
  jest.resetAllMocks();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  auth.getSession.mockResolvedValue({ data: { session: { access_token: 'tok1' } } });
  auth.signOut.mockResolvedValue({ error: null });
});

const headerOf = (call: number) => fetchMock.mock.calls[call][1].headers.Authorization;

describe('api()', () => {
  it('sends the bearer token and parses JSON', async () => {
    fetchMock.mockResolvedValue(reply(200, { ok: 1 }));
    await expect(api('/v1/me')).resolves.toEqual({ ok: 1 });
    expect(headerOf(0)).toBe('Bearer tok1');
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/v1\/me$/);
  });

  it('refreshes once on 401 and retries with the new token', async () => {
    auth.refreshSession.mockResolvedValue({ data: { session: { access_token: 'tok2' } }, error: null });
    fetchMock.mockResolvedValueOnce(reply(401, {})).mockResolvedValueOnce(reply(200, { ok: 2 }));
    await expect(api('/v1/me')).resolves.toEqual({ ok: 2 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(auth.refreshSession).toHaveBeenCalledTimes(1);
    expect(headerOf(1)).toBe('Bearer tok2');
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('signs out and throws 401 when the retry is also 401', async () => {
    auth.refreshSession.mockResolvedValue({ data: { session: { access_token: 'tok2' } }, error: null });
    fetchMock.mockResolvedValue(reply(401, {}));
    await expect(api('/v1/me')).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(auth.refreshSession).toHaveBeenCalledTimes(1);
    expect(auth.signOut).toHaveBeenCalledTimes(1);
    expect(resetSignedOutState).toHaveBeenCalledTimes(1);
  });

  it('signs out once when the refresh token is rejected (400)', async () => {
    auth.refreshSession.mockResolvedValue({
      data: { session: null },
      error: { name: 'AuthApiError', status: 400, message: 'Invalid Refresh Token: Refresh Token Not Found' },
    });
    fetchMock.mockResolvedValue(reply(401, {}));
    await expect(api('/v1/me')).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(auth.signOut).toHaveBeenCalledTimes(1);
  });

  it('keeps the session when the refresh fails with a retryable error', async () => {
    auth.refreshSession.mockResolvedValue({
      data: { session: null },
      error: { name: 'AuthRetryableFetchError', status: 0, message: 'fetch failed' },
    });
    fetchMock.mockResolvedValue(reply(401, {}));
    await expect(api('/v1/me')).rejects.toMatchObject({ status: 0, code: 'offline' });
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('keeps the session when the auth server answers 5xx', async () => {
    auth.refreshSession.mockResolvedValue({
      data: { session: null },
      error: { name: 'AuthApiError', status: 503, message: 'unavailable' },
    });
    fetchMock.mockResolvedValue(reply(401, {}));
    await expect(api('/v1/me')).rejects.toMatchObject({ status: 0, code: 'offline' });
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('retries with the newer token without refreshing if another request refreshed', async () => {
    auth.getSession
      .mockResolvedValueOnce({ data: { session: { access_token: 'old' } } })
      .mockResolvedValueOnce({ data: { session: { access_token: 'new' } } });
    fetchMock.mockResolvedValueOnce(reply(401, {})).mockResolvedValueOnce(reply(200, { ok: 3 }));
    await expect(api('/v1/me')).resolves.toEqual({ ok: 3 });
    expect(auth.refreshSession).not.toHaveBeenCalled();
    expect(headerOf(0)).toBe('Bearer old');
    expect(headerOf(1)).toBe('Bearer new');
  });

  it('turns a network failure into an offline ApiError', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    const err = await api('/v1/me').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 0,
      code: 'offline',
      message: "Can't reach Jariya. Check your Wi-Fi and try again.",
    });
  });

  it('uses the server message for 4xx (nested shape)', async () => {
    fetchMock.mockResolvedValue(
      reply(400, { error: { code: 'bad_input', message: 'Amount too large' } }),
    );
    await expect(api('/x', { method: 'PUT', body: { a: 1 } })).rejects.toMatchObject({
      status: 400,
      code: 'bad_input',
      message: 'Amount too large',
    });
    expect(fetchMock.mock.calls[0][1].body).toBe('{"a":1}');
  });

  it('accepts the flat error shape as a fallback', async () => {
    fetchMock.mockResolvedValue(reply(400, { error: 'bad_input', message: 'Amount too large' }));
    await expect(api('/x')).rejects.toMatchObject({ code: 'bad_input', message: 'Amount too large' });
  });

  it('uses a generic message for 5xx', async () => {
    fetchMock.mockResolvedValue(reply(500, { error: { code: 'boom', message: 'stack trace' } }));
    await expect(api('/x')).rejects.toMatchObject({
      status: 500,
      message: 'Something went wrong. Please try again.',
    });
  });
});
