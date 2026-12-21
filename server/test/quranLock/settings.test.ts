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
const PIN = '246810';
const GET_KEYS = [
  'allowlist',
  'device',
  'emailAlerts',
  'enabled',
  'goalReady',
  'iosStrength',
  'lastCheckinAt',
  'lockStartTime',
  'overrideUntil',
  'requireAdhkar',
  'stale',
  'tamper',
];

describe.skipIf(!TEST_DATABASE_URL)('quran lock settings (Postgres)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let sent: Email[];
  let clock = new Date('2026-11-25T10:00:00Z');
  let learner = '';
  let otherLearner = '';
  let pool: pg.Pool;
  let devA = { id: '', headers: {} as Record<string, string> };
  let devB = { id: '', headers: {} as Record<string, string> };

  const call = (
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    headers: Record<string, string>,
    payload?: object,
  ) => app.inject({ method, url, headers, ...(payload ? { payload } : {}) });
  const lock = (path = '') => `/v1/learners/${learner}/quran-lock${path}`;
  const parent = auth(USER_A);

  async function pairDevice(label: string) {
    const token = (await call('POST', `/v1/learners/${learner}/pairings`, parent, {})).json()
      .token as string;
    const res = await call('POST', '/v1/pairings/redeem', {}, { token, deviceLabel: label });
    const { rows } = await pool.query(
      'select id, auth_user_id from child_devices where label = $1 and learner_id = $2',
      [label, learner],
    );
    return {
      id: rows[0].id as string,
      headers: { authorization: `Bearer ${res.json().session.accessToken as string}` },
    };
  }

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
    learner = (await call('POST', '/v1/learners', parent, child)).json().learner.id;
    otherLearner = (await call('POST', '/v1/learners', auth(USER_B), child)).json().learner.id;
    devA = await pairDevice('Phone A');
    devB = await pairDevice('Phone B');
  });
  afterAll(async () => {
    await pool?.end();
    await app?.close();
    await t?.drop();
  });

  const enableBody = (over: object = {}) => ({
    enabled: true,
    acknowledgedPolicy: true,
    deviceId: devA.id,
    ...over,
  });
  const setGoal = (unit: string) =>
    call('PUT', `/v1/learners/${learner}/daily-portion`, parent, { unit, amount: 5 });

  it('starts off, with the default start time and no goal', async () => {
    const res = await call('GET', lock(), parent);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      enabled: false,
      lockStartTime: '16:00',
      allowlist: [],
      device: null,
      lastCheckinAt: null,
      overrideUntil: null,
      emailAlerts: false,
      requireAdhkar: false,
      goalReady: false,
      tamper: [],
    });
  });

  it('enable with no parent pin -> 409 parent_pin_required', async () => {
    expect((await setGoal('ayahs')).statusCode).toBe(200);
    const res = await call('PUT', lock(), parent, enableBody());
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('parent_pin_required');
    expect((await call('PUT', '/v1/me/parent-pin', parent, { pin: PIN })).statusCode).toBe(200);
  });

  it('enable without acknowledgedPolicy -> 409 policy_ack_required', async () => {
    const res = await call('PUT', lock(), parent, { enabled: true, deviceId: devA.id });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('policy_ack_required');
  });

  it('enable with unit minutes -> 409 daily_goal_required', async () => {
    await setGoal('minutes');
    const res = await call('PUT', lock(), parent, enableBody());
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('daily_goal_required');
    await setGoal('ayahs');
  });

  it('a juz goal, or a goal that can be memorized, can be enabled and is goalReady', async () => {
    await setGoal('juz');
    expect((await call('GET', lock(), parent)).json().goalReady).toBe(true);
    // A minutes goal alone is not completable; memorizing makes it completable.
    await setGoal('minutes');
    expect((await call('GET', lock(), parent)).json().goalReady).toBe(false);
    const either = await call('PUT', `/v1/learners/${learner}/daily-portion`, parent, {
      unit: 'minutes',
      amount: 5,
      ways: 'either',
      memorize_unit: 'ayahs',
      memorize_amount: 2,
    });
    expect(either.statusCode).toBe(200);
    expect((await call('GET', lock(), parent)).json().goalReady).toBe(true);
    await call('PUT', `/v1/learners/${learner}/daily-portion`, parent, { ways: 'read' });
    expect((await call('GET', lock(), parent)).json().goalReady).toBe(false);
    await setGoal('ayahs');
  });

  it('enable without a device -> 409 device_required; unknown device -> 404', async () => {
    const none = await call('PUT', lock(), parent, { enabled: true, acknowledgedPolicy: true });
    expect(none.statusCode).toBe(409);
    expect(none.json().error.code).toBe('device_required');
    const bad = await call(
      'PUT',
      lock(),
      parent,
      enableBody({ deviceId: '00000000-0000-4000-8000-0000000000ff' }),
    );
    expect(bad.statusCode).toBe(404);
  });

  it('rejects a bad start time and an overlong allowlist with 400', async () => {
    for (const lockStartTime of ['24:00', '16:60', '4pm']) {
      expect((await call('PUT', lock(), parent, { lockStartTime })).statusCode).toBe(400);
    }
    const many = Array.from({ length: 31 }, (_, i) => ({ package: `com.x.app${i}`, label: 'X' }));
    expect((await call('PUT', lock(), parent, { allowlistAdd: many })).statusCode).toBe(400);
    expect((await call('PUT', lock(), parent, { usage: [] })).statusCode).toBe(400);
  });

  it('parent can enable with ack, pin, device', async () => {
    const res = await call('PUT', lock(), parent, {
      ...enableBody(),
      lockStartTime: '17:30',
      allowlistAdd: [{ package: 'com.whatsapp', label: 'WhatsApp' }],
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      enabled: true,
      lockStartTime: '17:30',
      goalReady: true,
      device: { id: devA.id, label: 'Phone A', platform: 'android' },
      allowlist: [{ package: 'com.whatsapp', label: 'WhatsApp' }],
    });
    const { rows } = await pool.query(
      'select policy_version from quran_lock_settings where learner_id = $1',
      [learner],
    );
    expect(rows[0].policy_version).toBe('test-v1');
  });

  it('allowlist add and remove merge, and lock start time stays HH:MM', async () => {
    const res = await call('PUT', lock(), parent, {
      allowlistAdd: [{ package: 'com.google.android.apps.maps', label: 'Maps' }],
      allowlistRemove: ['com.whatsapp'],
    });
    expect(res.json().allowlist).toEqual([
      { package: 'com.google.android.apps.maps', label: 'Maps' },
    ]);
    expect(res.json().lockStartTime).toBe('17:30');
  });

  it('GET is callable by the paired child device, with exactly the documented keys', async () => {
    for (const headers of [parent, devA.headers]) {
      const res = await call('GET', lock(), headers);
      expect(res.statusCode).toBe(200);
      expect(Object.keys(res.json()).sort()).toEqual(GET_KEYS);
    }
  });

  it('child device PUT without parentPin is refused, wrong pin locks out, sign-out shares the lock-out', async () => {
    const noPin = await call('PUT', lock(), devA.headers, { lockStartTime: '18:00' });
    expect(noPin.statusCode).toBe(401);
    for (let i = 0; i < 5; i++) {
      const wrong = await call('PUT', lock(), devA.headers, {
        lockStartTime: '18:00',
        parentPin: '000000',
      });
      expect(wrong.statusCode).toBe(401);
    }
    const locked = await call('PUT', lock(), devA.headers, {
      lockStartTime: '18:00',
      parentPin: PIN,
    });
    expect(locked.statusCode).toBe(429);
    const signOut = await call('POST', '/v1/child/sign-out', devA.headers, { parentPin: PIN });
    expect(signOut.statusCode).toBe(429);
    expect((await call('GET', lock(), parent)).json().lockStartTime).toBe('17:30');
  });

  it('child device PUT with correct pin updates lockStartTime', async () => {
    clock = new Date(clock.getTime() + 16 * 60_000);
    const res = await call('PUT', lock(), devA.headers, { lockStartTime: '18:00', parentPin: PIN });
    expect(res.statusCode).toBe(200);
    expect(res.json().lockStartTime).toBe('18:00');
  });

  it('refuses a lockStartTime later than 23:00 with 400 and keeps the saved one', async () => {
    for (const late of ['23:01', '23:44', '23:59']) {
      const res = await call('PUT', lock(), devA.headers, { lockStartTime: late, parentPin: PIN });
      expect(res.statusCode).toBe(400);
    }
    const asParent = await call('PUT', lock(), parent, { lockStartTime: '23:30' });
    expect(asParent.statusCode).toBe(400);
    expect((await call('GET', lock(), parent)).json().lockStartTime).toBe('18:00');
    const ok = await call('PUT', lock(), devA.headers, { lockStartTime: '23:00', parentPin: PIN });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().lockStartTime).toBe('23:00');
  });

  it("a child device cannot reach another learner's lock", async () => {
    expect(
      (await call('GET', `/v1/learners/${otherLearner}/quran-lock`, devA.headers)).statusCode,
    ).toBe(403);
  });

  it('enabling on device B moves the lock, GET shows device B', async () => {
    const res = await call('PUT', lock(), devB.headers, {
      enabled: true,
      acknowledgedPolicy: true,
      parentPin: PIN,
      deviceId: devA.id, // ignored: a child device can only lock itself
    });
    expect(res.statusCode).toBe(200);
    expect((await call('GET', lock(), parent)).json().device).toEqual({
      id: devB.id,
      label: 'Phone B',
      platform: 'android',
    });
    const { rows } = await pool.query(
      'select count(*)::int as n from quran_lock_settings where learner_id = $1',
      [learner],
    );
    expect(rows[0].n).toBe(1);
  });

  it('override 241 minutes -> 400; 240 ok and GET shows overrideUntil', async () => {
    expect((await call('POST', lock('/override'), parent, { minutes: 241 })).statusCode).toBe(400);
    expect((await call('POST', lock('/override'), parent, { minutes: 0 })).statusCode).toBe(400);
    const ok = await call('POST', lock('/override'), parent, { minutes: 240 });
    expect(ok.statusCode).toBe(200);
    const until = new Date(clock.getTime() + 240 * 60_000).toISOString();
    expect(ok.json()).toEqual({ overrideUntil: until });
    expect((await call('GET', lock(), parent)).json().overrideUntil).toBe(until);
    const { rows } = await pool.query(
      'select source from quran_lock_overrides where learner_id = $1',
      [learner],
    );
    expect(rows.map((r) => r.source)).toEqual(['parent_remote']);
  });

  it('a child device may start an override with the pin, but cannot end one', async () => {
    const noPin = await call('POST', lock('/override'), devB.headers, { minutes: 10 });
    expect(noPin.statusCode).toBe(401);
    expect(
      (await call('POST', lock('/override'), devB.headers, { minutes: 10, parentPin: PIN }))
        .statusCode,
    ).toBe(200);
    const del = await call('DELETE', lock('/override'), devB.headers);
    expect(del.statusCode).toBe(403);
    expect(del.json().error.code).toBe('parent_only');
    const { rows } = await pool.query(
      "select count(*)::int as n from quran_lock_overrides where source = 'child_device_pin'",
    );
    expect(rows[0].n).toBe(1);
  });

  it('parent ends the override', async () => {
    expect((await call('DELETE', lock('/override'), parent)).statusCode).toBe(200);
    expect((await call('GET', lock(), parent)).json().overrideUntil).toBeNull();
  });

  it('revoking the lock device clears device in GET', async () => {
    expect((await call('DELETE', `/v1/devices/${devB.id}`, parent)).statusCode).toBe(204);
    const res = (await call('GET', lock(), parent)).json();
    expect(res.device).toBeNull();
    const { rows } = await pool.query(
      'select device_id from quran_lock_settings where learner_id = $1',
      [learner],
    );
    expect(rows[0].device_id).toBeNull();
  });

  it("other account's learner -> 404", async () => {
    const other = auth(USER_B);
    expect((await call('GET', lock(), other)).statusCode).toBe(404);
    expect((await call('PUT', lock(), other, { lockStartTime: '10:00' })).statusCode).toBe(404);
    expect((await call('POST', lock('/override'), other, { minutes: 5 })).statusCode).toBe(404);
    expect((await call('DELETE', lock('/override'), other)).statusCode).toBe(404);
  });

  it('GET response and DB rows contain no usage fields', async () => {
    const res = (await call('GET', lock(), parent)).json();
    expect(Object.keys(res).sort()).toEqual(GET_KEYS);
    const { rows } = await pool.query(
      `select table_name, column_name from information_schema.columns
        where table_schema = 'public' and table_name like 'quran_lock_%'`,
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.column_name, `${r.table_name}.${r.column_name}`).not.toMatch(/app|usage|blocked/);
    }
  });

  it('enabling needs confirmed consent -> 403 consent_required', async () => {
    // Revoking consent deletes child profiles (trigger), so the route would 404 before this guard.
    // Remove the consent row directly instead: the child stays, consent is gone.
    await pool.query('delete from parental_consents where account_id = $1', [USER_A.id]);
    const res = await call('PUT', lock(), parent, enableBody({ deviceId: devA.id }));
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('consent_required');
  });
});
