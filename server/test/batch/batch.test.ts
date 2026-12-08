import Fastify from 'fastify';
import sensible from '@fastify/sensible';
import rateLimit from '@fastify/rate-limit';
import { afterEach, describe, expect, it } from 'vitest';
import { batchRoutes, internalKey, MAX_BATCH } from '../../src/batch/routes.js';
import { currentUser, requireAuth } from '../../src/http.js';
import { auth, fakeVerifier, USER_A, USER_B } from '../helpers/userDataApp.js';

const L1 = '11111111-1111-4111-8111-111111111111';

/** A small app laid out like the real one: rate limit, then a signed-in scope with the batch route. */
async function build(limit = 1000) {
  const internal = internalKey();
  const app = Fastify();
  await app.register(sensible);
  await app.register(rateLimit, {
    max: limit,
    timeWindow: '1 minute',
    allowList: (req) => internal.isInternal(req),
  });
  const calls: string[] = [];
  await app.register(
    async (scope) => {
      requireAuth(scope, fakeVerifier);
      scope.get('/me', async (req) => {
        calls.push(req.url);
        return { id: currentUser(req).id };
      });
      scope.get('/learners/:id/daily-portion', async (req, reply) => {
        calls.push(req.url);
        const { id } = req.params as { id: string };
        if (currentUser(req).id !== USER_A.id)
          return reply.status(404).send({ error: { code: 'not_found' } });
        return { learner: id, query: req.query };
      });
      scope.post('/learners/:id/daily-portion/done', async () => {
        calls.push('done');
        return { ok: true };
      });
      await batchRoutes(scope, internal);
    },
    { prefix: '/v1' },
  );
  return { app, calls };
}

let open: { close(): Promise<unknown> }[] = [];
afterEach(async () => {
  await Promise.all(open.map((a) => a.close()));
  open = [];
});

const batch = async (limit: number | undefined, paths: unknown, headers = auth(USER_A)) => {
  const { app, calls } = await build(limit);
  open.push(app);
  const res = await app.inject({ method: 'POST', url: '/v1/batch', headers, payload: { paths } });
  return { res, calls, app };
};

describe('POST /v1/batch', () => {
  it('answers each path as its own GET would, as the caller', async () => {
    const { res } = await batch(undefined, [
      '/v1/me',
      `/v1/learners/${L1}/daily-portion?date=2026-12-06`,
    ]);
    expect(res.statusCode).toBe(200);
    expect(res.json().results).toEqual({
      '/v1/me': { status: 200, body: { id: USER_A.id } },
      [`/v1/learners/${L1}/daily-portion?date=2026-12-06`]: {
        status: 200,
        body: { learner: L1, query: { date: '2026-12-06' } },
      },
    });
  });

  it("passes on each route's own refusal", async () => {
    const { res } = await batch(undefined, [`/v1/learners/${L1}/daily-portion`], auth(USER_B));
    expect(res.json().results[`/v1/learners/${L1}/daily-portion`].status).toBe(404);
  });

  it('needs a signed-in caller', async () => {
    const { res, calls } = await batch(undefined, ['/v1/me'], {} as ReturnType<typeof auth>);
    expect(res.statusCode).toBe(401);
    expect(calls).toEqual([]);
  });

  it('reads only: no other methods, no nested batch, nothing outside the account and learners', async () => {
    for (const paths of [
      ['/v1/batch'],
      ['/health'],
      ['/v1/learners'],
      ['/v1/../admin'],
      [`/v1/learners/${L1}/../../me`],
      ['https://example.org/v1/me'],
      [],
      Array.from({ length: MAX_BATCH + 1 }, () => '/v1/me'),
    ]) {
      const { res, calls } = await batch(undefined, paths);
      expect(res.statusCode, JSON.stringify(paths)).toBe(400);
      expect(calls).toEqual([]);
    }
  });

  it('counts as one request against the rate limit', async () => {
    const paths = [
      '/v1/me',
      `/v1/learners/${L1}/daily-portion`,
      `/v1/learners/${L1}/daily-portion?x=1`,
    ];
    const { app } = await batch(2, paths);
    // The first batch used one of two; a second still fits.
    const again = await app.inject({
      method: 'POST',
      url: '/v1/batch',
      headers: auth(USER_A),
      payload: { paths },
    });
    expect(again.statusCode).toBe(200);
    expect(
      Object.values(again.json().results).map((r) => (r as { status: number }).status),
    ).toEqual([200, 200, 200]);
  });

  it('cannot be used to skip the rate limit from outside', async () => {
    const { app } = await batch(1, ['/v1/me']);
    const res = await app.inject({
      method: 'GET',
      url: '/v1/me',
      headers: { ...auth(USER_A), 'x-jariya-internal': 'guess' },
    });
    expect(res.statusCode).toBe(429);
  });
});
