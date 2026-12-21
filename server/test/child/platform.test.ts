import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, confirmConsent, USER_A } from '../helpers/userDataApp.js';
import type { Email } from '../../src/email/mailer.js';

const child = {
  kind: 'child',
  nickname: 'Little star',
  age_band: 'under_13',
  level: 'cannot_read',
  goal: 'learn_to_read',
};

describe.skipIf(!TEST_DATABASE_URL)('platform of a Child Device (Postgres)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let sent: Email[];
  let pool: pg.Pool;
  let learner = '';
  const parent = auth(USER_A);

  const call = (
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    headers: Record<string, string>,
    payload?: object,
  ) => app.inject({ method, url, headers, ...(payload ? { payload } : {}) });
  const lock = (path = '') => `/v1/learners/${learner}/quran-lock${path}`;

  async function redeem(label: string, extra: object = {}) {
    const token = (await call('POST', `/v1/learners/${learner}/pairings`, parent, {})).json()
      .token as string;
    const res = await call(
      'POST',
      '/v1/pairings/redeem',
      {},
      { token, deviceLabel: label, ...extra },
    );
    if (res.statusCode !== 200) return { res, id: '', headers: {} as Record<string, string> };
    const { rows } = await pool.query(
      'select id from child_devices where label = $1 and learner_id = $2',
      [label, learner],
    );
    return {
      res,
      id: rows[0].id as string,
      headers: { authorization: `Bearer ${res.json().session.accessToken as string}` },
    };
  }
  const platformOf = async (id: string) =>
    (await pool.query('select platform from child_devices where id = $1', [id])).rows[0]
      .platform as string | null;

  beforeAll(async () => {
    t = await createTestDb();
    pool = new pg.Pool({ connectionString: t.url });
    await createAuthUsers(t.url, [USER_A]);
    ({ app, sent } = await buildUserDataApp(t.db, { now: () => new Date('2026-11-25T10:00:00Z') }));
    await call('POST', '/v1/me', parent, { role: 'parent', adult_attested: true });
    await call('POST', '/v1/consent/request', parent, {});
    await confirmConsent(app, sent.at(-1)!);
    learner = (await call('POST', '/v1/learners', parent, child)).json().learner.id;
  });
  afterAll(async () => {
    await pool?.end();
    await app?.close();
    await t?.drop();
  });

  const clear = () =>
    pool.query('update child_devices set revoked_at = now() where revoked_at is null');
  it('stores the platform given when pairing, and null when none is given', async () => {
    const ios = await redeem('iPhone', { platform: 'ios' });
    expect(ios.res.statusCode).toBe(200);
    expect(await platformOf(ios.id)).toBe('ios');
    const unknown = await redeem('Old phone');
    expect(await platformOf(unknown.id)).toBeNull();
    await clear();
  });

  it('rejects an unknown platform with 400', async () => {
    const bad = await redeem('Windows phone', { platform: 'windows' });
    await clear();
    expect(bad.res.statusCode).toBe(400);
  });

  it('the state request sets the platform on an unset row and never overwrites it', async () => {
    const dev = await redeem('Phone to learn');
    expect(await platformOf(dev.id)).toBeNull();
    const state = (q: string) => call('GET', lock(`/state${q}`), dev.headers);
    expect((await state('')).statusCode).toBe(200); // lock is off: the answer is still given
    expect(await platformOf(dev.id)).toBeNull();
    expect((await state('?platform=ios')).statusCode).toBe(200);
    expect(await platformOf(dev.id)).toBe('ios');
    // An Android phone never overwrites, and an unknown value is ignored, not an error.
    expect((await state('?platform=android')).statusCode).toBe(200);
    expect(await platformOf(dev.id)).toBe('ios');
    expect((await state('?platform=windows')).statusCode).toBe(200);
    expect(await platformOf(dev.id)).toBe('ios');
    expect((await state('')).statusCode).toBe(200);
    expect(await platformOf(dev.id)).toBe('ios');
    await clear();
  });

  it('the state request corrects a phone paired before platforms existed, whatever it is', async () => {
    const dev = await redeem('Old android');
    expect((await call('GET', lock('/state?platform=android'), dev.headers)).statusCode).toBe(200);
    expect(await platformOf(dev.id)).toBe('android');
    await clear();
  });

  it("the Parent's device list keeps exactly its keys", async () => {
    await redeem('Listed iPhone', { platform: 'ios' });
    const res = await call('GET', `/v1/learners/${learner}/devices`, parent);
    expect(res.statusCode).toBe(200);
    expect(res.json().devices.length).toBeGreaterThan(0);
    for (const d of res.json().devices) {
      expect(Object.keys(d).sort()).toEqual(['createdAt', 'id', 'label', 'lastSeenAt']);
    }
    await clear();
  });

  it('child login stores the platform too', async () => {
    expect(
      (
        await call('PUT', `/v1/learners/${learner}/login`, parent, {
          username: 'star_p',
          pin: '482915',
        })
      ).statusCode,
    ).toBe(200);
    const ok = await call(
      'POST',
      '/v1/child/login',
      {},
      {
        parentEmail: USER_A.email,
        username: 'star_p',
        pin: '482915',
        deviceLabel: 'Login iPhone',
        platform: 'ios',
      },
    );
    expect(ok.statusCode).toBe(200);
    const { rows } = await pool.query(
      "select platform from child_devices where label = 'Login iPhone'",
    );
    expect(rows[0].platform).toBe('ios');
  });
});
