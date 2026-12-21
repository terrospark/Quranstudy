import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { MAX_FAILED_TRIES } from '../../src/child/devices.js';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, confirmConsent, USER_A } from '../helpers/userDataApp.js';

// The child's Quran Lock screen asks the server to check the Parent PIN before it opens its controls.
describe.skipIf(!TEST_DATABASE_URL)('POST /v1/child/verify-pin (Postgres)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  const clock = new Date('2026-11-25T10:00:00Z');
  let headers: Record<string, string> = {};

  const call = (
    method: 'GET' | 'POST' | 'PUT',
    url: string,
    h: Record<string, string>,
    payload?: object,
  ) => app.inject({ method, url, headers: h, ...(payload ? { payload } : {}) });
  const verify = (parentPin: unknown) =>
    call('POST', '/v1/child/verify-pin', headers, { parentPin });

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A]);
    let sent;
    ({ app, sent } = await buildUserDataApp(t.db, { now: () => clock }));
    await call('POST', '/v1/me', auth(USER_A), { role: 'parent', adult_attested: true });
    await call('POST', '/v1/consent/request', auth(USER_A), {});
    await confirmConsent(app, sent.at(-1)!);
    const id = (
      await call('POST', '/v1/learners', auth(USER_A), {
        kind: 'child',
        nickname: 'Little star',
        age_band: 'under_13',
        level: 'cannot_read',
        goal: 'learn_to_read',
      })
    ).json().learner.id as string;
    await call('PUT', `/v1/learners/${id}/login`, auth(USER_A), {
      username: 'kid_pin',
      pin: '482915',
    });
    const dev = (
      await call(
        'POST',
        '/v1/child/login',
        {},
        {
          parentEmail: USER_A.email,
          username: 'kid_pin',
          pin: '482915',
          deviceLabel: 'Kid phone',
        },
      )
    ).json();
    headers = { authorization: `Bearer ${dev.session.accessToken}` };
  });
  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });

  it('says so when no Parent PIN is set yet, and does not count it as a wrong try', async () => {
    // The child's phone tells "set a PIN first" apart from "wrong PIN" by this answer. Saving a
    // lock setting already answers the same way, so nothing new is given away.
    for (let i = 0; i < MAX_FAILED_TRIES + 1; i++) {
      const res = await verify('905318');
      expect(res.statusCode).toBe(409);
      expect(res.json().error.code).toBe('parent_pin_required');
    }
  });

  it('only a child device may ask', async () => {
    expect(
      (await call('POST', '/v1/child/verify-pin', auth(USER_A), { parentPin: '905318' }))
        .statusCode,
    ).toBe(403);
  });

  it('says 204 for the right PIN, 401 for a wrong one, and locks out after repeated wrong PINs', async () => {
    expect(
      (await call('PUT', '/v1/me/parent-pin', auth(USER_A), { pin: '905318' })).statusCode,
    ).toBe(200);
    expect((await verify('905318')).statusCode).toBe(204);
    // a malformed PIN is a 400, never a 204
    expect((await verify('12')).statusCode).toBe(400);
    for (let i = 0; i < MAX_FAILED_TRIES; i++) {
      const res = await verify('111111');
      expect(res.statusCode).toBe(401);
      expect(res.json().error.code).toBe('wrong_pin');
    }
    // locked: even the right PIN is refused with 429 until the wait is over
    const locked = await verify('905318');
    expect(locked.statusCode).toBe(429);
    expect(locked.json().error.code).toBe('locked');
  });
});
