import { describe, expect, it } from 'vitest';
import { addressKind, addressPrefix, buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { proxyTrust } from '../src/proxyTrust.js';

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

describe('client address behind a proxy (TRUST_PROXY)', () => {
  const build = (trustProxy?: string) =>
    buildApp({
      config: loadConfig({
        NODE_ENV: 'test',
        RATE_LIMIT_PER_MINUTE: '3',
        ...(trustProxy ? { TRUST_PROXY: trustProxy } : {}),
      }),
    });
  // What a client sees when every request arrives from the proxy's own address.
  const from = (a: Awaited<ReturnType<typeof build>>, xff: string) =>
    a.inject({
      method: 'GET',
      url: '/health',
      remoteAddress: '127.0.0.1',
      headers: { 'x-forwarded-for': xff },
    });

  it('with the proxy trusted, each client behind the proxy has its own bucket', async () => {
    const a = await build('loopback');
    for (let i = 0; i < 3; i++) expect((await from(a, '198.51.100.1')).statusCode).toBe(200);
    expect((await from(a, '198.51.100.1')).statusCode).toBe(429);
    // Another client is not locked out by the first.
    expect((await from(a, '198.51.100.2')).statusCode).toBe(200);
    await a.close();
  });

  it('a caller cannot pick a fresh bucket by sending X-Forwarded-For themselves', async () => {
    const a = await build('loopback');
    // The proxy appends the real address; the caller's own entries sit to its left.
    for (let i = 0; i < 3; i++) await from(a, `10.0.0.${i}, 198.51.100.9`);
    expect((await from(a, '10.9.9.9, 198.51.100.9')).statusCode).toBe(429);
    await a.close();
  });

  it("behind Hostinger's CDN, trusting its node range keys on the visitor the CDN appended", async () => {
    // Production shape: [whatever the caller sent..., visitor, (copy)..., CDN node], peer loopback.
    const a = await build('loopback, 203.0.113.0/24');
    const cdn = '203.0.113.40';
    for (let i = 0; i < 3; i++) {
      expect(
        (await from(a, `10.0.0.${i}, 198.51.100.9, 10.0.0.${i}, 198.51.100.9, ${cdn}`)).statusCode,
      ).toBe(200);
    }
    expect((await from(a, `198.51.100.9, 198.51.100.9, ${cdn}`)).statusCode).toBe(429);
    expect((await from(a, `198.51.100.10, 198.51.100.10, ${cdn}`)).statusCode).toBe(200);
    await a.close();
  });

  it('off by default: the header is ignored', async () => {
    const a = await build();
    for (let i = 0; i < 3; i++) await from(a, `198.51.100.${i}`);
    expect((await from(a, '198.51.100.77')).statusCode).toBe(429);
    await a.close();
  });

  it('rejects an entry that is not an address, range or known name', () => {
    expect(() => loadConfig({ NODE_ENV: 'test', TRUST_PROXY: 'true' })).toThrow();
    expect(() =>
      loadConfig({ NODE_ENV: 'test', TRUST_PROXY: 'loopback, proxy.example' }),
    ).toThrow();
    expect(
      loadConfig({ NODE_ENV: 'test', TRUST_PROXY: ' unix, loopback,10.0.0.0/8 ' }).TRUST_PROXY,
    ).toEqual(['unix', 'loopback', '10.0.0.0/8']);
  });

  it('`unix` trusts only a Unix-socket peer (no address), and only as the first hop', () => {
    const trust = proxyTrust(['unix']);
    expect(trust).not.toBe(false);
    if (!trust) return;
    expect(trust(undefined, 0)).toBe(true);
    expect(trust(undefined, 1)).toBe(false);
    expect(trust('127.0.0.1', 0)).toBe(false);
    expect(proxyTrust([])).toBe(false);
    const both = proxyTrust(['unix', 'loopback']);
    if (!both) throw new Error('expected a trust function');
    expect(both('127.0.0.1', 1)).toBe(true);
    expect(both('203.0.113.7', 1)).toBe(false);
  });

  it('the proxy-shape log names address kinds, never addresses', () => {
    expect(addressKind(undefined)).toBe('none');
    expect(addressKind('127.0.0.1')).toBe('loopback');
    expect(addressKind('::ffff:127.0.0.1')).toBe('loopback');
    expect(addressKind('::1')).toBe('loopback');
    expect(addressKind('10.1.2.3')).toBe('private');
    expect(addressKind('172.20.0.1')).toBe('private');
    expect(addressKind('192.168.1.1')).toBe('private');
    expect(addressKind('100.64.0.1')).toBe('private');
    expect(addressKind('fd00::1')).toBe('private');
    expect(addressKind('172.32.0.1')).toBe('public');
    expect(addressKind('203.0.113.7')).toBe('public');
    expect(addressKind('2001:db8::1')).toBe('public');
  });

  it('the proxy-hop log names a network, never a host', () => {
    expect(addressPrefix(undefined)).toBeUndefined();
    expect(addressPrefix('not an ip')).toBeUndefined();
    expect(addressPrefix('147.79.116.198')).toBe('147.79.116.0/24');
    expect(addressPrefix('::ffff:147.79.116.198')).toBe('147.79.116.0/24');
    expect(addressPrefix('2a02:4780:29:eb66:70c1:b694:4eb2:69e6')).toBe('2a02:4780:29::/48');
    expect(addressPrefix('2a02:4780::1')).toBe('2a02:4780:0::/48');
    expect(addressPrefix('2A02:04780:0029::')).toBeUndefined();
    expect(addressPrefix('2a02:0480:0029::')).toBe('2a02:480:29::/48');
    // Each one is a range TRUST_PROXY accepts.
    expect(
      loadConfig({ NODE_ENV: 'test', TRUST_PROXY: 'loopback,147.79.116.0/24,2a02:4780:29::/48' })
        .TRUST_PROXY,
    ).toHaveLength(3);
  });
});
