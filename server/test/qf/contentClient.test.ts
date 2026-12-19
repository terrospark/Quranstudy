import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { QfContentClient, UpstreamError } from '../../src/qf/contentClient.js';
import type { TokenSource } from '../../src/qf/contentClient.js';
import { createFakeFetch, json } from '../helpers/fakeFetch.js';

function tokens(): TokenSource & { invalidations: number } {
  let n = 0;
  const t = {
    clientId: 'client-abc',
    invalidations: 0,
    getToken: async () => `tok-${n + 1}`,
    invalidate: () => {
      n += 1;
      t.invalidations += 1;
    },
  };
  return t;
}

describe('QfContentClient', () => {
  it('sends x-auth-token and x-client-id and builds the URL', async () => {
    const fake = createFakeFetch(() => json({ chapters: [] }));
    const client = new QfContentClient({
      baseUrl: 'https://api.example/content/api/v4',
      tokens: tokens(),
      fetch: fake.fetch,
    });
    await client.get('/verses/by_page/1', { words: 'true', translations: '20,131' });
    const call = fake.calls[0]!;
    expect(call.url).toBe(
      'https://api.example/content/api/v4/verses/by_page/1?translations=20%2C131&words=true',
    );
    expect(call.headers['x-auth-token']).toBe('tok-1');
    expect(call.headers['x-client-id']).toBe('client-abc');
  });

  it('refreshes the token once and retries when upstream answers 401', async () => {
    const t = tokens();
    let first = true;
    const fake = createFakeFetch(() => {
      if (first) {
        first = false;
        return json({ message: 'expired' }, 401);
      }
      return json({ ok: true });
    });
    const client = new QfContentClient({ baseUrl: 'https://x', tokens: t, fetch: fake.fetch });
    await expect(client.get('/chapters')).resolves.toEqual({ ok: true });
    expect(t.invalidations).toBe(1);
    expect(fake.calls[1]!.headers['x-auth-token']).toBe('tok-2');
  });

  it('does not retry forever on repeated 401s', async () => {
    const fake = createFakeFetch(() => json({}, 401));
    const client = new QfContentClient({
      baseUrl: 'https://x',
      tokens: tokens(),
      fetch: fake.fetch,
    });
    await expect(client.get('/chapters')).rejects.toBeInstanceOf(UpstreamError);
    expect(fake.calls).toHaveLength(2);
  });

  it('maps upstream errors to UpstreamError with the status', async () => {
    const fake = createFakeFetch(() => json({ message: 'not found' }, 404));
    const client = new QfContentClient({
      baseUrl: 'https://x',
      tokens: tokens(),
      fetch: fake.fetch,
    });
    const err = (await client.get('/chapters/999').catch((e) => e)) as UpstreamError;
    expect(err).toBeInstanceOf(UpstreamError);
    expect(err.status).toBe(404);
  });

  it('never follows a redirect, so the token is not resent to another host', async () => {
    const seen: (string | undefined)[] = [];
    const server = createServer((req, res) => {
      seen.push(req.headers['x-auth-token'] as string | undefined);
      if (req.url?.startsWith('/content')) {
        res.writeHead(302, { location: '/elsewhere' }).end();
      } else {
        res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
      }
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    try {
      const { port } = server.address() as AddressInfo;
      const client = new QfContentClient({
        baseUrl: `http://127.0.0.1:${port}/content`,
        tokens: tokens(),
      });
      await expect(client.get('/chapters')).rejects.toThrow();
      expect(seen).toHaveLength(1);
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});
