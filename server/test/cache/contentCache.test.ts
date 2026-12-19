import { describe, expect, it } from 'vitest';
import { ContentCache } from '../../src/cache/contentCache.js';

function clock() {
  let now = 0;
  return { now: () => now, advance: (ms: number) => (now += ms) };
}

describe('ContentCache', () => {
  it('refuses a TTL above 7 days', () => {
    expect(() => new ContentCache({ ttlSeconds: 604_801, maxEntries: 10 })).toThrow(/7 days/);
  });

  it('loads once and serves from cache until expiry', async () => {
    const c = clock();
    const cache = new ContentCache({ ttlSeconds: 60, maxEntries: 10, now: c.now });
    let loads = 0;
    const loader = async () => ({ n: ++loads });
    expect((await cache.getOrLoad('k', loader)).value).toEqual({ n: 1 });
    c.advance(59_000);
    const hit = await cache.getOrLoad('k', loader);
    expect(hit.value).toEqual({ n: 1 });
    expect(hit.remainingSeconds).toBe(1);
    c.advance(1_000);
    expect((await cache.getOrLoad('k', loader)).value).toEqual({ n: 2 });
  });

  it('shares one load between concurrent requests', async () => {
    const cache = new ContentCache({ ttlSeconds: 60, maxEntries: 10 });
    let loads = 0;
    const loader = async () => {
      loads += 1;
      await new Promise((r) => setTimeout(r, 5));
      return loads;
    };
    await Promise.all([cache.getOrLoad('k', loader), cache.getOrLoad('k', loader)]);
    expect(loads).toBe(1);
  });

  it('does not cache failures', async () => {
    const cache = new ContentCache({ ttlSeconds: 60, maxEntries: 10 });
    await expect(
      cache.getOrLoad('k', async () => Promise.reject(new Error('x'))),
    ).rejects.toThrow();
    await expect(cache.getOrLoad('k', async () => 'ok')).resolves.toMatchObject({ value: 'ok' });
  });

  it('evicts least recently used entries beyond maxEntries', async () => {
    const cache = new ContentCache({ ttlSeconds: 60, maxEntries: 2 });
    await cache.getOrLoad('a', async () => 1);
    await cache.getOrLoad('b', async () => 2);
    await cache.getOrLoad('c', async () => 3);
    expect(cache.size).toBe(2);
    expect(cache.has('a')).toBe(false);
  });

  it('evicts by total size, not only by entry count', async () => {
    const cache = new ContentCache({ ttlSeconds: 60, maxEntries: 10_000, maxBytes: 10_000 });
    const big = 'x'.repeat(1_000);
    for (let i = 0; i < 100; i++) await cache.getOrLoad(`k${i}`, async () => big);
    expect(cache.bytes).toBeLessThanOrEqual(10_000);
    expect(cache.size).toBeLessThan(100);
    // The most recent entries are the ones kept.
    expect(cache.has('k99')).toBe(true);
    expect(cache.has('k0')).toBe(false);
  });

  it('serves a response too big to keep without caching it', async () => {
    const cache = new ContentCache({ ttlSeconds: 60, maxEntries: 10, maxBytes: 8_000 });
    let loads = 0;
    const loader = async () => {
      loads += 1;
      return 'y'.repeat(2_000); // over an eighth of maxBytes
    };
    expect((await cache.getOrLoad('huge', loader)).value).toHaveLength(2_000);
    await cache.getOrLoad('huge', loader);
    expect(loads).toBe(2);
    expect(cache.size).toBe(0);
  });
});
