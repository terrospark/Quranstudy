import { describe, expect, it } from 'vitest';
import { QfTokenProvider } from '../../src/qf/tokenProvider.js';
import { createFakeFetch, json } from '../helpers/fakeFetch.js';

function setup(opts: { expiresIn?: number; status?: number } = {}) {
  let n = 0;
  let now = 1_000_000;
  const fake = createFakeFetch(() => {
    n += 1;
    if (opts.status && opts.status !== 200) return json({ error: 'invalid_client' }, opts.status);
    return json({
      access_token: `tok-${n}`,
      token_type: 'bearer',
      expires_in: opts.expiresIn ?? 3600,
    });
  });
  const provider = new QfTokenProvider({
    clientId: 'client-abc',
    clientSecret: 's3cret',
    oauthBaseUrl: 'https://oauth.example',
    scope: 'content',
    fetch: fake.fetch,
    now: () => now,
  });
  return { provider, fake, advance: (ms: number) => (now += ms) };
}

describe('QfTokenProvider', () => {
  it('requests a client-credentials token with HTTP Basic auth', async () => {
    const { provider, fake } = setup();
    await expect(provider.getToken()).resolves.toBe('tok-1');
    const call = fake.calls[0]!;
    expect(call.url).toBe('https://oauth.example/oauth2/token');
    expect(call.method).toBe('POST');
    expect(call.headers['authorization']).toBe(
      `Basic ${Buffer.from('client-abc:s3cret').toString('base64')}`,
    );
    expect(call.headers['content-type']).toBe('application/x-www-form-urlencoded');
    const body = new URLSearchParams(call.body);
    expect(body.get('grant_type')).toBe('client_credentials');
    expect(body.get('scope')).toBe('content');
  });

  it('caches the token until shortly before it expires', async () => {
    const { provider, fake, advance } = setup({ expiresIn: 3600 });
    await provider.getToken();
    advance(3600_000 - 61_000);
    await expect(provider.getToken()).resolves.toBe('tok-1');
    expect(fake.calls).toHaveLength(1);
    advance(2_000); // now inside the 60s safety window
    await expect(provider.getToken()).resolves.toBe('tok-2');
    expect(fake.calls).toHaveLength(2);
  });

  it('shares one in-flight request between concurrent callers', async () => {
    const { provider, fake } = setup();
    const tokens = await Promise.all([
      provider.getToken(),
      provider.getToken(),
      provider.getToken(),
    ]);
    expect(tokens).toEqual(['tok-1', 'tok-1', 'tok-1']);
    expect(fake.calls).toHaveLength(1);
  });

  it('fetches a new token after invalidate()', async () => {
    const { provider } = setup();
    await provider.getToken();
    provider.invalidate();
    await expect(provider.getToken()).resolves.toBe('tok-2');
  });

  it('throws a clear error (without the secret) when the token request fails', async () => {
    const { provider } = setup({ status: 401 });
    const err = await provider.getToken().catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toMatch(/401/);
    expect((err as Error).message).not.toContain('s3cret');
  });

  it('recovers after a failed request', async () => {
    let fail = true;
    const fake = createFakeFetch(() =>
      fail ? json({}, 500) : json({ access_token: 'ok', expires_in: 3600 }),
    );
    const provider = new QfTokenProvider({
      clientId: 'a',
      clientSecret: 'b',
      oauthBaseUrl: 'https://oauth.example',
      scope: 'content',
      fetch: fake.fetch,
    });
    await expect(provider.getToken()).rejects.toThrow();
    fail = false;
    await expect(provider.getToken()).resolves.toBe('ok');
  });
});
