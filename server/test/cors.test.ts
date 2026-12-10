import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import type { Db } from '../src/db/db.js';
import { fakeVerifier } from './helpers/userDataApp.js';

const ALLOWED = 'https://app.jariya.test';

describe('CORS', () => {
  let app: FastifyInstance;
  beforeAll(async () => {
    app = await buildApp({
      config: loadConfig({
        NODE_ENV: 'test',
        CORS_ORIGINS: `${ALLOWED}, http://localhost:8081`,
      }),
    });
  });
  afterAll(() => app.close());

  it('echoes an allowed origin on GET', async () => {
    const res = await app.inject({ method: 'GET', url: '/health', headers: { origin: ALLOWED } });
    expect(res.statusCode).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED);
    expect(res.headers['access-control-allow-headers']).toBe('Authorization, Content-Type, Accept');
    expect(res.headers['access-control-max-age']).toBe('7200');
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
    expect(res.headers.vary).toMatch(/Origin/);
  });

  it('answers an allowed preflight with 204 and the allowed methods', async () => {
    const res = await app.inject({
      method: 'OPTIONS',
      url: '/v1/me',
      headers: {
        origin: 'http://localhost:8081',
        'access-control-request-method': 'DELETE',
        'access-control-request-headers': 'authorization',
      },
    });
    expect(res.statusCode).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:8081');
    expect(res.headers['access-control-allow-methods']).toBe('GET, POST, PUT, PATCH, DELETE');
    expect(res.headers['access-control-allow-headers']).toBe('Authorization, Content-Type, Accept');
    expect(res.headers['access-control-max-age']).toBe('7200');
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
    expect(res.headers.vary).toMatch(/Origin/);
  });

  it.each([
    ['an unlisted origin', 'https://evil.example'],
    ['a prefix of an allowed origin', 'https://app.jariya.test.evil.example'],
    ['the null origin', 'null'],
  ])('sends no CORS grant to %s', async (_name, origin) => {
    for (const method of ['GET', 'OPTIONS'] as const) {
      const res = await app.inject({ method, url: '/health', headers: { origin } });
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
      expect(res.headers['access-control-allow-methods']).toBeUndefined();
      expect(res.headers['access-control-allow-credentials']).toBeUndefined();
      expect(res.headers.vary).toMatch(/Origin/);
    }
  });

  it('sends no CORS grant (and never *) to native clients without an Origin', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    expect(res.headers.vary).toMatch(/Origin/);
  });

  // Hostinger's CDN caches `public` responses but ignores Vary: Origin, so a copy cached for a
  // native client (no Origin) is later served to the browser. Shared-cacheable responses are
  // public data by definition, so they carry '*' whoever asked first.
  it.each([
    ['a native client (no Origin)', undefined],
    ['the allowed web origin', ALLOWED],
    ['an unlisted origin', 'https://evil.example'],
  ])('grants * on a publicly cacheable response to %s', async (_name, origin) => {
    const res = await app.inject({
      method: 'GET',
      url: '/v1/grammar',
      headers: origin ? { origin } : {},
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toMatch(/^public/);
    expect(res.headers['access-control-allow-origin']).toBe('*');
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('allows nothing by default', async () => {
    const closed = await buildApp({ config: loadConfig({ NODE_ENV: 'test' }) });
    const res = await closed.inject({
      method: 'GET',
      url: '/health',
      headers: { origin: ALLOWED },
    });
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    expect(res.headers.vary).toMatch(/Origin/);
    await closed.close();
  });

  it('answers OPTIONS before the rate limiter', async () => {
    const limited = await buildApp({
      config: loadConfig({ NODE_ENV: 'test', RATE_LIMIT_PER_MINUTE: '1', CORS_ORIGINS: ALLOWED }),
    });
    for (let i = 0; i < 5; i++) {
      const res = await limited.inject({
        method: 'OPTIONS',
        url: '/v1/me',
        headers: { origin: ALLOWED },
      });
      expect(res.statusCode).toBe(204);
    }
    await limited.close();
  });
});

describe('Cache-Control on per-user responses', () => {
  it('marks /v1/me and /v1/learners/* no-store (no database needed: the 401 path)', async () => {
    const app = await buildApp({
      config: loadConfig({ NODE_ENV: 'test' }),
      content: null,
      userData: {
        db: {} as Db, // never reached: requests without a token stop at requireAuth
        verifyToken: fakeVerifier,
        mailer: { send: async () => {} },
        authAdmin: {
          deleteUser: async () => {},
          createDeviceSession: async () => {
            throw new Error('unused');
          },
        },
        publicBaseUrl: 'https://api.jariya.test',
        policyVersion: 'test-v1',
      },
      grammarCorpus: { get: async () => [] },
    });
    for (const url of ['/v1/me', '/v1/learners', '/v1/learners/x/daily-portion']) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(401);
      expect(res.headers['cache-control']).toBe('no-store');
    }
    const health = await app.inject({ method: 'GET', url: '/health' });
    expect(health.headers['cache-control']).toBeUndefined();
    await app.close();
  });

  it('marks the accounts-not-configured fallback no-store too', async () => {
    const app = await buildApp({ config: loadConfig({ NODE_ENV: 'test' }) });
    const res = await app.inject({ method: 'GET', url: '/v1/me' });
    expect(res.statusCode).toBe(503);
    expect(res.headers['cache-control']).toBe('no-store');
    await app.close();
  });
});
