import { ApiError, api } from '../client';
import { queryClient, shouldRetry } from '../queryClient';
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

  it('a wrong parent PIN (401 wrong_pin) is an error to show, not a lost session', async () => {
    fetchMock.mockResolvedValue(
      reply(401, { error: { code: 'wrong_pin', message: 'Wrong parent PIN' } }),
    );
    await expect(api('/v1/learners/l1/quran-lock', { method: 'PUT', body: {} })).rejects.toMatchObject({
      status: 401,
      code: 'wrong_pin',
      message: 'Wrong parent PIN',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(auth.refreshSession).not.toHaveBeenCalled();
    expect(auth.signOut).not.toHaveBeenCalled();
    expect(resetSignedOutState).not.toHaveBeenCalled();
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

  describe('timeout', () => {
    /** A fetch that never answers on its own and rejects like RN's fetch when aborted. */
    const hang = (_url: string, init: { signal: AbortSignal }) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      });

    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('gives up on a hung request after 10 s as offline', async () => {
      fetchMock.mockImplementation(hang);
      const result = api('/v1/me').catch((e: unknown) => e);
      await jest.advanceTimersByTimeAsync(9_999);
      expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false);
      await jest.advanceTimersByTimeAsync(1);
      const err = await result;
      expect(err).toBeInstanceOf(ApiError);
      expect(err).toMatchObject({ status: 0, code: 'offline', message: "Can't reach Jariya. Check your Wi-Fi and try again." });
    });

    it('waits longer when the request asks for its own timeout', async () => {
      fetchMock.mockImplementation(hang);
      const result = api('/v1/x', { method: 'POST', timeoutMs: 30_000 }).catch((e: unknown) => e);
      await jest.advanceTimersByTimeAsync(29_999);
      expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false);
      expect(fetchMock.mock.calls[0][1]).not.toHaveProperty('timeoutMs');
      await jest.advanceTimersByTimeAsync(1);
      await expect(result).resolves.toMatchObject({ status: 0, code: 'offline' });
    });

    it('still reports a caller abort as an abort, not offline', async () => {
      fetchMock.mockImplementation(hang);
      const caller = new AbortController();
      const result = api('/v1/me', { signal: caller.signal }).catch((e: unknown) => e);
      await jest.advanceTimersByTimeAsync(0);
      caller.abort();
      const err = await result;
      expect(err).not.toBeInstanceOf(ApiError);
      expect(err).toMatchObject({ name: 'AbortError' });
    });
  });
});

describe('query retry policy', () => {
  it('never retries a 4xx', () => {
    expect(shouldRetry(0, new ApiError(400, 'bad_input'))).toBe(false);
    expect(shouldRetry(0, new ApiError(404))).toBe(false);
    expect(shouldRetry(0, new ApiError(401, 'unauthorized'))).toBe(false);
  });

  it('retries offline and 5xx twice, then stops', () => {
    for (const e of [new ApiError(0, 'offline'), new ApiError(503), new Error('boom')]) {
      expect(shouldRetry(0, e)).toBe(true);
      expect(shouldRetry(1, e)).toBe(true);
      expect(shouldRetry(2, e)).toBe(false);
    }
  });

  it('is the default for queries', async () => {
    const run = async (error: Error) => {
      const fn = jest.fn(async () => {
        throw error;
      });
      await queryClient
        .fetchQuery({ queryKey: ['retry', error.message, Math.random()], queryFn: fn, retryDelay: 0 })
        .catch(() => undefined);
      return fn.mock.calls.length;
    };
    expect(await run(new ApiError(422, 'invalid', 'four'))).toBe(1);
    expect(await run(new ApiError(500, 'boom', 'five'))).toBe(3);
    expect(await run(new ApiError(0, 'offline', 'off'))).toBe(3);
    queryClient.clear();
  });
});
