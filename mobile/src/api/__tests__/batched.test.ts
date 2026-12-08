import { api } from '../client';
import { expectBatched, forgetBatched, takeBatched } from '../batched';
import { supabase } from '../supabase';

jest.mock('../../state/reset', () => ({ resetSignedOutState: jest.fn() }));
jest.mock('../supabase', () => ({
  supabase: { auth: { getSession: jest.fn(), refreshSession: jest.fn(), signOut: jest.fn() } },
}));

const fetchMock = jest.fn();
const reply = (status: number, body?: unknown) => ({ status, ok: status >= 200 && status < 300, json: async () => body });

beforeEach(() => {
  jest.resetAllMocks();
  forgetBatched();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: { access_token: 't' } } });
});

describe('answers fetched in a batch', () => {
  it('are used by the GET that asks for them, once, without a request of its own', async () => {
    expectBatched(['/v1/me'], Promise.resolve({ '/v1/me': { status: 200, body: { learners: [] } } }));
    await expect(api('/v1/me')).resolves.toEqual({ learners: [] });
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValue(reply(200, { learners: ['again'] }));
    await expect(api('/v1/me')).resolves.toEqual({ learners: ['again'] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fall back to a request of its own when the batch failed or the path failed in it', async () => {
    expectBatched(['/v1/a'], Promise.reject(new Error('offline')));
    expectBatched(['/v1/b'], Promise.resolve({ '/v1/b': { status: 500, body: null } }));
    expectBatched(['/v1/c'], Promise.resolve(undefined));
    fetchMock.mockResolvedValue(reply(200, { fresh: true }));
    for (const p of ['/v1/a', '/v1/b', '/v1/c']) await expect(api(p)).resolves.toEqual({ fresh: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('are not used by writes', async () => {
    expectBatched(['/v1/me'], Promise.resolve({ '/v1/me': { status: 200, body: { old: true } } }));
    fetchMock.mockResolvedValue(reply(200, { written: true }));
    await expect(api('/v1/me', { method: 'POST', body: {} })).resolves.toEqual({ written: true });
  });

  it('go stale after a few seconds, so a later refetch asks the server', () => {
    expectBatched(['/v1/me'], Promise.resolve({}), 0);
    expect(takeBatched('/v1/me', 60_000)).toBeUndefined();
  });

  it('are forgotten on sign-out', () => {
    expectBatched(['/v1/me'], Promise.resolve({}));
    forgetBatched();
    expect(takeBatched('/v1/me')).toBeUndefined();
  });
});
