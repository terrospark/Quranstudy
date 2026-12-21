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
const PIN = '246810';

describe.skipIf(!TEST_DATABASE_URL)('quran lock on iPhone (Postgres)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let sent: Email[];
  let pool: pg.Pool;
  let learner = '';
  const clock = new Date('2026-11-25T10:00:00Z');
  const parent = auth(USER_A);
  type Dev = { id: string; headers: Record<string, string> };
  let ios: Dev;
  let ios2: Dev;
  let android: Dev;

  const call = (
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    headers: Record<string, string>,
    payload?: object,
  ) => app.inject({ method, url, headers, ...(payload ? { payload } : {}) });
  const lock = () => `/v1/learners/${learner}/quran-lock`;
  const view = async () => (await call('GET', lock(), parent)).json();

  async function pairDevice(label: string, platform?: 'ios' | 'android'): Promise<Dev> {
    const token = (await call('POST', `/v1/learners/${learner}/pairings`, parent, {})).json()
      .token as string;
    const res = await call(
      'POST',
      '/v1/pairings/redeem',
      {},
      { token, deviceLabel: label, ...(platform ? { platform } : {}) },
    );
    const { rows } = await pool.query(
      'select id from child_devices where label = $1 and learner_id = $2',
      [label, learner],
    );
    return {
      id: rows[0].id as string,
      headers: { authorization: `Bearer ${res.json().session.accessToken as string}` },
    };
  }
  async function reset() {
    await pool.query('delete from quran_lock_settings where learner_id = $1', [learner]);
  }

  beforeAll(async () => {
    t = await createTestDb();
    pool = new pg.Pool({ connectionString: t.url });
    await createAuthUsers(t.url, [USER_A]);
    ({ app, sent } = await buildUserDataApp(t.db, { now: () => clock }));
    await call('POST', '/v1/me', parent, { role: 'parent', adult_attested: true });
    await call('POST', '/v1/consent/request', parent, {});
    await confirmConsent(app, sent.at(-1)!);
    learner = (await call('POST', '/v1/learners', parent, child)).json().learner.id;
    await call('PUT', '/v1/me/parent-pin', parent, { pin: PIN });
    await call('PUT', `/v1/learners/${learner}/daily-portion`, parent, {
      unit: 'ayahs',
      amount: 5,
    });
    ios = await pairDevice('iPhone', 'ios');
    ios2 = await pairDevice('iPhone 2', 'ios');
    android = await pairDevice('Pixel', 'android');
  });
  afterAll(async () => {
    await pool?.end();
    await app?.close();
    await t?.drop();
  });

  it('a Parent cannot switch an iPhone on that was never set up on the phone', async () => {
    await reset();
    const res = await call('PUT', lock(), parent, {
      enabled: true,
      deviceId: ios.id,
      acknowledgedPolicy: true,
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('setup_on_device_required');
    expect((await view()).enabled).toBe(false);
  });

  it('the iPhone itself sets it up with a strength, and the Parent sees it', async () => {
    await reset();
    const res = await call('PUT', lock(), ios.headers, {
      enabled: true,
      iosStrength: 'soft',
      lockStartTime: '17:00',
      acknowledgedPolicy: true,
      parentPin: PIN,
    });
    expect(res.statusCode).toBe(200);
    expect(await view()).toMatchObject({
      enabled: true,
      iosStrength: 'soft',
      lockStartTime: '17:00',
      device: { id: ios.id, platform: 'ios' },
    });
  });

  it('the iPhone cannot enable without a strength, nor without the PIN', async () => {
    await reset();
    const noStrength = await call('PUT', lock(), ios.headers, {
      enabled: true,
      acknowledgedPolicy: true,
      parentPin: PIN,
    });
    expect(noStrength.statusCode).toBe(409);
    expect(noStrength.json().error.code).toBe('setup_on_device_required');
    const noPin = await call('PUT', lock(), ios.headers, {
      enabled: true,
      iosStrength: 'firm',
      acknowledgedPolicy: true,
    });
    expect(noPin.statusCode).toBe(401);
    expect(noPin.json().error.code).toBe('wrong_pin');
    expect((await view()).enabled).toBe(false);
  });

  it('only an iPhone Child Device may send a strength', async () => {
    await reset();
    const asParent = await call('PUT', lock(), parent, { iosStrength: 'soft' });
    expect(asParent.statusCode).toBe(403);
    expect(asParent.json().error.code).toBe('child_device_only');
    const asAndroid = await call('PUT', lock(), android.headers, {
      iosStrength: 'soft',
      parentPin: PIN,
    });
    expect(asAndroid.statusCode).toBe(409);
    expect(asAndroid.json().error.code).toBe('not_ios_device');
  });

  it('a Parent can turn it off and on again; the strength is kept', async () => {
    await reset();
    await call('PUT', lock(), ios.headers, {
      enabled: true,
      iosStrength: 'firm',
      acknowledgedPolicy: true,
      parentPin: PIN,
    });
    expect((await call('PUT', lock(), parent, { enabled: false })).statusCode).toBe(200);
    const on = await call('PUT', lock(), parent, {
      enabled: true,
      deviceId: ios.id,
      acknowledgedPolicy: true,
    });
    expect(on.statusCode).toBe(200);
    expect((await view()).iosStrength).toBe('firm');
  });

  it('moving to another iPhone is refused; moving to Android clears the strength', async () => {
    await reset();
    await call('PUT', lock(), ios.headers, {
      enabled: true,
      iosStrength: 'firm',
      acknowledgedPolicy: true,
      parentPin: PIN,
    });
    const toIos2 = await call('PUT', lock(), parent, { deviceId: ios2.id });
    expect(toIos2.statusCode).toBe(409);
    expect(toIos2.json().error.code).toBe('setup_on_device_required');
    expect((await view()).device.id).toBe(ios.id);
    const toAndroid = await call('PUT', lock(), parent, { deviceId: android.id });
    expect(toAndroid.statusCode).toBe(200);
    expect(toAndroid.json()).toMatchObject({ iosStrength: null, device: { platform: 'android' } });
  });

  it('revoking the iPhone unlinks the lock and clears the strength', async () => {
    await reset();
    await call('PUT', lock(), ios.headers, {
      enabled: true,
      iosStrength: 'soft',
      acknowledgedPolicy: true,
      parentPin: PIN,
    });
    const res = await call('DELETE', `/v1/devices/${ios.id}`, parent);
    expect(res.statusCode).toBeLessThan(300);
    const { rows } = await pool.query(
      'select device_id, ios_strength from quran_lock_settings where learner_id = $1',
      [learner],
    );
    expect(rows[0]).toEqual({ device_id: null, ios_strength: null });
  });

  describe('state and tamper for the phone', () => {
    const alertMails = () =>
      sent.filter((m) => m.subject === 'Quran Lock may be off on your child’s phone');
    let phone: Dev;
    const state = () => call('GET', `${lock()}/state?platform=ios`, phone.headers);

    it('answers with the configured start time, doneToday false, and the phone is recorded', async () => {
      await reset();
      phone = await pairDevice('iPhone 3', 'ios');
      await call('PUT', lock(), phone.headers, {
        enabled: true,
        iosStrength: 'soft',
        lockStartTime: '17:30',
        acknowledgedPolicy: true,
        parentPin: PIN,
      });
      const s = (await state()).json();
      expect(s).toMatchObject({ enabled: true, lockStartTime: '17:30', doneToday: false });
      expect(s.reason).toBeNull();
    });

    it('reports screen_time_revoked: stored, listed for the Parent, one alert email per 24h', async () => {
      await call('PUT', lock(), parent, { emailAlerts: true });
      const before = alertMails().length;
      const first = await call('POST', `${lock()}/tamper`, phone.headers, {
        type: 'screen_time_revoked',
      });
      expect(first.statusCode).toBe(204);
      expect((await view()).tamper[0]).toMatchObject({ type: 'screen_time_revoked' });
      expect(alertMails()).toHaveLength(before + 1);
      const again = await call('POST', `${lock()}/tamper`, phone.headers, {
        type: 'screen_time_revoked',
      });
      expect(again.statusCode).toBe(204);
      expect(alertMails()).toHaveLength(before + 1);
    });

    it('an iPhone paired before platforms existed is recognised by its first state call, then can be set up', async () => {
      await reset();
      const legacy = ios2; // paired as an iPhone; here its platform is wiped to look like an old pairing
      await pool.query('update child_devices set platform = null where id = $1', [legacy.id]);
      const setup = {
        enabled: true,
        iosStrength: 'soft',
        acknowledgedPolicy: true,
        parentPin: PIN,
      };
      const before = await call('PUT', lock(), legacy.headers, setup);
      expect(before.json().error.code).toBe('not_ios_device');
      await call('GET', `${lock()}/state?platform=ios`, legacy.headers);
      expect((await call('PUT', lock(), legacy.headers, setup)).statusCode).toBe(200);
    });

    it('a lock a Parent turned on for a phone that then reports iOS answers off until set up on the phone', async () => {
      await reset();
      const legacy = ios2;
      await pool.query('update child_devices set platform = null where id = $1', [legacy.id]);
      const on = await call('PUT', lock(), parent, {
        enabled: true,
        deviceId: legacy.id,
        acknowledgedPolicy: true,
      });
      expect(on.statusCode).toBe(200);
      const s = (await call('GET', `${lock()}/state?platform=ios`, legacy.headers)).json();
      expect(s).toMatchObject({ enabled: false, locked: false, reason: null });
      expect(await view()).toMatchObject({
        enabled: true,
        iosStrength: null,
        device: { id: legacy.id, platform: 'ios' },
      });
    });

    it('the off answer carries the default start time and doneToday false', async () => {
      await call('PUT', lock(), parent, { enabled: false });
      expect((await state()).json()).toMatchObject({
        enabled: false,
        lockStartTime: '16:00',
        doneToday: false,
      });
    });
  });
});
