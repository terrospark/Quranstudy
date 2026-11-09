import { describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

const app = () =>
  buildApp({ config: loadConfig({ NODE_ENV: 'test', RATE_LIMIT_PER_MINUTE: '5' }) });
const statuses = async (a: Awaited<ReturnType<typeof app>>, url: string, n: number) =>
  Promise.all(Array.from({ length: n }, () => a.inject({ method: 'GET', url }))).then((rs) =>
    rs.map((r) => r.statusCode),
  );

describe('rate limits', () => {
  it('ordinary routes stay at the configured limit', async () => {
    const a = await app();
    const codes = await statuses(a, '/health', 8);
    expect(codes.filter((c) => c === 429).length).toBe(3);
    await a.close();
  });

  it('cached public reads (roots and content) have their own, larger bucket', async () => {
    const a = await app();
    // A words-and-roots sheet or a root page makes many cached reads in a minute.
    for (const url of ['/v1/roots/word/1:2:2', '/v1/content/chapters']) {
      const codes = await statuses(a, url, 20);
      expect(codes).not.toContain(429);
    }
    await a.close();
  });

  it('but the cached bucket is still bounded', async () => {
    const a = await app();
    const codes = await statuses(a, '/v1/roots/word/1:2:2', 40);
    expect(codes).toContain(429);
    await a.close();
  });

  it('cached reads do not use up the ordinary bucket', async () => {
    const a = await app();
    await statuses(a, '/v1/roots/word/1:2:2', 20);
    expect((await a.inject({ method: 'GET', url: '/health' })).statusCode).toBe(200);
    await a.close();
  });
});
