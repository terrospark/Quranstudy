import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, confirmConsent, USER_A, USER_B } from '../helpers/userDataApp.js';
import type { Email } from '../../src/email/mailer.js';

const child = {
  kind: 'child',
  nickname: 'Little star',
  age_band: 'under_13',
  level: 'cannot_read',
  goal: 'learn_to_read',
};

describe.skipIf(!TEST_DATABASE_URL)('child login (Postgres)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let sent: Email[];
  let clock = new Date('2026-11-25T10:00:00Z');
  let childId = '';
  let otherChildId = '';
  let pool: pg.Pool;

  const call = (
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    headers: Record<string, string>,
    payload?: object,
  ) => app.inject({ method, url, headers, ...(payload ? { payload } : {}) });
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

  beforeAll(async () => {
    t = await createTestDb();
    pool = new pg.Pool({ connectionString: t.url });
    await createAuthUsers(t.url, [USER_A, USER_B]);
    ({ app, sent } = await buildUserDataApp(t.db, { now: () => clock }));
    for (const u of [USER_A, USER_B]) {
      await call('POST', '/v1/me', auth(u), { role: 'parent', adult_attested: true });
      await call('POST', '/v1/consent/request', auth(u), {});
      await confirmConsent(app, sent.at(-1)!);
    }
    childId = (await call('POST', '/v1/learners', auth(USER_A), child)).json().learner.id;
    otherChildId = (await call('POST', '/v1/learners', auth(USER_B), child)).json().learner.id;
  });
  afterAll(async () => {
    await pool?.end();
    await app?.close();
    await t?.drop();
  });

  it('lets a parent set a username and PIN, and rejects bad ones', async () => {
    expect(
      (
        await call('PUT', `/v1/learners/${childId}/login`, auth(USER_A), {
          username: 'star_1',
          pin: '12345',
        })
      ).statusCode,
    ).toBe(400);
    expect(
      (
        await call('PUT', `/v1/learners/${childId}/login`, auth(USER_A), {
          username: 'star_1',
          pin: '482915',
        })
      ).statusCode,
    ).toBe(200);
    // another parent cannot touch it, and cannot take the same username
    expect(
      (
        await call('PUT', `/v1/learners/${childId}/login`, auth(USER_B), {
          username: 'x_user',
          pin: '482915',
        })
      ).statusCode,
    ).toBe(404);
    // Another family may use the same name: the parent's email tells them apart.
    expect(
      (
        await call('PUT', `/v1/learners/${otherChildId}/login`, auth(USER_B), {
          username: 'STAR_1',
          pin: '730264',
        })
      ).statusCode,
    ).toBe(200);
    await call('PUT', `/v1/learners/${otherChildId}/login`, auth(USER_B), {
      username: 'moon_2',
      pin: '730264',
    });
    // the PIN is never returned
    const got = await call('GET', `/v1/learners/${childId}/login`, auth(USER_A));
    expect(got.json()).toEqual({ username: 'star_1' });
  });

  it('signs in with username and PIN, with one generic error and a lock-out', async () => {
    const login = (username: string, pin: string) =>
      call(
        'POST',
        '/v1/child/login',
        {},
        { parentEmail: USER_A.email, username, pin, deviceLabel: 'Tablet' },
      );
    const wrongPin = await login('star_1', '000000');
    const noUser = await login('nobody_1', '000000');
    expect(wrongPin.statusCode).toBe(401);
    expect(noUser.json()).toEqual(wrongPin.json());
    for (let i = 0; i < 4; i++) await login('star_1', '000000');
    expect((await login('star_1', '000000')).statusCode).toBe(429);
    // even the right PIN is refused while locked
    expect((await login('star_1', '482915')).statusCode).toBe(429);
    clock = new Date(clock.getTime() + 16 * 60_000);
    const ok = await login('star_1', '482915');
    expect(ok.statusCode).toBe(200);
    expect(ok.json().learnerId).toBe(childId);
  });

  it('keeps a child device inside its own learner and out of family routes', async () => {
    const res = await call(
      'POST',
      '/v1/child/login',
      {},
      { parentEmail: USER_B.email, username: 'moon_2', pin: '730264', deviceLabel: 'Phone' },
    );
    const token = res.json().session.accessToken as string;
    const me = (await call('GET', '/v1/me', bearer(token))).json();
    expect(me.learners).toHaveLength(1);
    expect(me.learners[0].id).toBe(otherChildId);
    expect(
      (await call('GET', `/v1/learners/${otherChildId}/daily-portion`, bearer(token))).statusCode,
    ).not.toBe(403);
    for (const [method, url] of [
      ['GET', `/v1/learners/${childId}/daily-portion`],
      ['GET', '/v1/learners'],
      ['DELETE', '/v1/me'],
      ['POST', '/v1/consent/revoke'],
      ['GET', `/v1/learners/${otherChildId}/login`],
      ['POST', `/v1/learners/${otherChildId}/pairings`],
    ] as const) {
      expect(
        (await call(method, url, bearer(token), method === 'GET' ? undefined : {})).statusCode,
        `${method} ${url}`,
      ).toBe(403);
    }
  });

  it('pairs once by QR, expires, and caps devices at 3', async () => {
    const pair = async () =>
      (await call('POST', `/v1/learners/${childId}/pairings`, auth(USER_A), {})).json()
        .token as string;
    const redeem = (token: string, label = 'iPad') =>
      call('POST', '/v1/pairings/redeem', {}, { token, deviceLabel: label });
    const token = await pair();
    expect((await redeem(token)).statusCode).toBe(200);
    expect((await redeem(token)).statusCode).toBe(400); // single use
    const stale = await pair();
    clock = new Date(clock.getTime() + 11 * 60_000);
    expect((await redeem(stale)).statusCode).toBe(400); // expired
    // star_1 already has the login device from the previous test + the iPad = 2; one more fits
    expect((await redeem(await pair(), 'Third')).statusCode).toBe(200);
    expect((await redeem(await pair(), 'Fourth')).statusCode).toBe(409);
  });

  it('lets a parent see devices and sign one out instantly', async () => {
    const list = (await call('GET', `/v1/learners/${childId}/devices`, auth(USER_A))).json()
      .devices as { id: string; label: string }[];
    expect(list.length).toBe(3);
    expect((await call('GET', `/v1/learners/${childId}/devices`, auth(USER_B))).statusCode).toBe(
      404,
    );
    const victim = list.find((d) => d.label === 'iPad')!;
    const { rows } = await pool.query('select auth_user_id from child_devices where id = $1', [
      victim.id,
    ]);
    const token = `test:${rows[0].auth_user_id}:`;
    expect((await call('GET', '/v1/me', bearer(token))).statusCode).toBe(200);
    expect((await call('DELETE', `/v1/devices/${victim.id}`, auth(USER_B))).statusCode).toBe(404);
    expect((await call('DELETE', `/v1/devices/${victim.id}`, auth(USER_A))).statusCode).toBe(204);
    expect((await call('GET', '/v1/me', bearer(token))).statusCode).toBe(401);
  });

  it('signs a device out only with the parent PIN, with a lock-out', async () => {
    const dev = (
      await call(
        'POST',
        '/v1/child/login',
        {},
        { parentEmail: USER_B.email, username: 'moon_2', pin: '730264', deviceLabel: 'Kid phone' },
      )
    ).json();
    const headers = bearer(dev.session.accessToken);
    // No Parent PIN set yet: said plainly, so the phone does not call a PIN that does not exist wrong.
    const unset = await call('POST', '/v1/child/sign-out', headers, { parentPin: '111111' });
    expect(unset.statusCode).toBe(409);
    expect(unset.json().error.code).toBe('parent_pin_required');
    expect(
      (await call('PUT', '/v1/me/parent-pin', auth(USER_B), { pin: '905318' })).statusCode,
    ).toBe(200);
    expect((await call('GET', '/v1/me/parent-pin', auth(USER_B))).json()).toEqual({ set: true });
    expect(
      (await call('POST', '/v1/child/sign-out', headers, { parentPin: '111111' })).statusCode,
    ).toBe(401);
    expect(
      (await call('POST', '/v1/child/sign-out', headers, { parentPin: '905318' })).statusCode,
    ).toBe(204);
    expect((await call('GET', '/v1/me', headers)).statusCode).toBe(401);
    // a parent account is not a child device
    expect(
      (await call('POST', '/v1/child/sign-out', auth(USER_B), { parentPin: '905318' })).statusCode,
    ).toBe(403);
  });

  it('signs devices out when the child profile is deleted', async () => {
    const dev = (
      await call(
        'POST',
        '/v1/child/login',
        {},
        { parentEmail: USER_B.email, username: 'moon_2', pin: '730264', deviceLabel: 'Again' },
      )
    ).json();
    expect((await call('DELETE', `/v1/learners/${otherChildId}`, auth(USER_B))).statusCode).toBe(
      204,
    );
    expect((await call('GET', '/v1/me', bearer(dev.session.accessToken))).statusCode).toBe(401);
  });

  it('refuses sign-in once consent is revoked', async () => {
    expect((await call('POST', '/v1/consent/revoke', auth(USER_A), {})).statusCode).toBeLessThan(
      300,
    );
    const res = await call(
      'POST',
      '/v1/child/login',
      {},
      { parentEmail: USER_A.email, username: 'star_1', pin: '482915', deviceLabel: 'Tablet' },
    );
    expect(res.statusCode).toBe(401);
  });
});
