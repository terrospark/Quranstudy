import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { verifyParentPin } from '../../src/child/parentPin.js';
import {
  isGuessablePin,
  MAX_FAILED_TRIES_PER_CLIENT,
  MAX_USERNAME_TRIES,
} from '../../src/child/routes.js';
import { MAX_FAILED_TRIES } from '../../src/child/devices.js';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, confirmConsent, USER_A } from '../helpers/userDataApp.js';

describe('guessable PINs', () => {
  it.each(['000000', '111111', '123456', '654321', '345678', '121212', '123123', '112233'])(
    'refuses %s',
    (pin) => expect(isGuessablePin(pin)).toBe(true),
  );
  it.each(['482915', '730264', '246810', '905318', '120734'])('allows %s', (pin) =>
    expect(isGuessablePin(pin)).toBe(false),
  );
});

describe.skipIf(!TEST_DATABASE_URL)('PIN lock-outs (Postgres)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let proxied: FastifyInstance;
  const clock = new Date('2026-11-25T10:00:00Z');
  let childId = '';

  const login = (a: FastifyInstance, username: string, pin: string, client?: string) =>
    a.inject({
      method: 'POST',
      url: '/v1/child/login',
      remoteAddress: '127.0.0.1',
      headers: client ? { 'x-forwarded-for': client } : {},
      payload: { username, pin, deviceLabel: 'Tablet' },
    });

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A]);
    let sent;
    ({ app, sent } = await buildUserDataApp(t.db, { now: () => clock }));
    ({ app: proxied } = await buildUserDataApp(t.db, {
      now: () => clock,
      env: { TRUST_PROXY: 'loopback' },
    }));
    await app.inject({
      method: 'POST',
      url: '/v1/me',
      headers: auth(USER_A),
      payload: { role: 'parent', adult_attested: true },
    });
    await app.inject({
      method: 'POST',
      url: '/v1/consent/request',
      headers: auth(USER_A),
      payload: {},
    });
    await confirmConsent(app, sent.at(-1)!);
    const learner = await app.inject({
      method: 'POST',
      url: '/v1/learners',
      headers: auth(USER_A),
      payload: {
        kind: 'child',
        nickname: 'Little star',
        age_band: 'under_13',
        level: 'cannot_read',
        goal: 'learn_to_read',
      },
    });
    const id = learner.json().learner.id as string;
    childId = id;
    const set = await app.inject({
      method: 'PUT',
      url: `/v1/learners/${id}/login`,
      headers: auth(USER_A),
      payload: { username: 'kid_1', pin: '482915' },
    });
    expect(set.statusCode).toBe(200);
  });
  afterAll(async () => {
    await app?.close();
    await proxied?.close();
    await t?.drop();
  });

  it('parallel wrong child PINs cannot get past the limit', async () => {
    const codes = (
      await Promise.all(Array.from({ length: 15 }, () => login(app, 'kid_1', '000000')))
    ).map((r) => r.statusCode);
    expect(codes.filter((c) => c === 401).length).toBe(MAX_FAILED_TRIES);
    expect(codes.filter((c) => c === 429).length).toBe(15 - MAX_FAILED_TRIES);
  });

  it('parallel wrong parent PINs cannot get past the limit', async () => {
    const put = await app.inject({
      method: 'PUT',
      url: '/v1/me/parent-pin',
      headers: auth(USER_A),
      payload: { pin: '905318' },
    });
    expect(put.statusCode).toBe(200);
    const results = await Promise.all(
      Array.from({ length: 15 }, () => verifyParentPin(t.db, USER_A.id, '111111', clock)),
    );
    expect(results.filter((r) => r === 'wrong_pin').length).toBe(MAX_FAILED_TRIES);
    expect(results.filter((r) => r === 'locked').length).toBe(15 - MAX_FAILED_TRIES);
  });

  it('a new PIN that is easy to guess is refused, for a child and for a parent', async () => {
    const parent = await app.inject({
      method: 'PUT',
      url: '/v1/me/parent-pin',
      headers: auth(USER_A),
      payload: { pin: '123456' },
    });
    expect(parent.statusCode).toBe(400);
    const kid = await app.inject({
      method: 'PUT',
      url: `/v1/learners/${childId}/login`,
      headers: auth(USER_A),
      payload: { username: 'kid_1', pin: '111111' },
    });
    expect(kid.statusCode).toBe(400);
  });

  it('with the client address known, one client cannot spray a PIN across usernames', async () => {
    for (let i = 0; i < MAX_FAILED_TRIES_PER_CLIENT; i++) {
      expect((await login(proxied, `spray_${i}`, '000000', '198.51.100.5')).statusCode).toBe(401);
    }
    const next = await login(proxied, 'spray_next', '000000', '198.51.100.5');
    expect(next.statusCode).toBe(429);
    expect(next.json().error.code).toBe('locked');
    // Another client is not affected.
    expect((await login(proxied, 'spray_next', '000000', '198.51.100.6')).statusCode).toBe(401);
  });

  it('without a trusted proxy, there is no per-address limit (it would be everyone at once)', async () => {
    // A fresh app, so the route's own 20-a-minute limit starts empty.
    const { app: direct } = await buildUserDataApp(t.db, { now: () => clock });
    try {
      for (let i = 0; i <= MAX_FAILED_TRIES_PER_CLIENT; i++) {
        expect((await login(direct, `other_${i}`, '000000')).statusCode).toBe(401);
      }
    } finally {
      await direct.close();
    }
  });

  // Last: it leaves USER_A unable to try usernames for 15 minutes.
  it('a parent cannot list child usernames by trying them', async () => {
    const second = await app.inject({
      method: 'POST',
      url: '/v1/learners',
      headers: auth(USER_A),
      payload: {
        kind: 'child',
        nickname: 'Little moon',
        age_band: 'under_13',
        level: 'cannot_read',
        goal: 'learn_to_read',
      },
    });
    const id = second.json().learner.id as string;
    const tryName = (username: string) =>
      app.inject({
        method: 'PUT',
        url: `/v1/learners/${id}/login`,
        headers: auth(USER_A),
        payload: { username, pin: '730264' },
      });
    // A free name succeeds and does not count.
    expect((await tryName('moon_free')).statusCode).toBe(200);
    for (let i = 0; i < MAX_USERNAME_TRIES; i++) {
      expect((await tryName('kid_1')).statusCode).toBe(409);
    }
    expect((await tryName('kid_1')).statusCode).toBe(429);
    expect((await tryName('moon_other')).statusCode).toBe(429);
  });
});
