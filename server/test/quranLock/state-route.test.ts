import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import type { QuranMeta } from '../../src/progress/quranMeta.js';
import type { Email } from '../../src/email/mailer.js';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, confirmConsent, USER_A } from '../helpers/userDataApp.js';

const fakeMeta: QuranMeta = {
  letterCounts: async () => [],
  verseCounts: async () => [7, 286, 200],
  pageKeys: async () => [],
  pageOf: async () => 1,
  juzOf: async () => 1,
  juzKeys: async () => [],
};
const child = {
  kind: 'child',
  nickname: 'Little star',
  age_band: 'under_13',
  level: 'cannot_read',
  goal: 'learn_to_read',
};
const PIN = '246810';
const STATE_KEYS = [
  'adhkarDone',
  'allowlist',
  'doneToday',
  'enabled',
  'goalReady',
  'lockFromMs',
  'lockStartTime',
  'lockUntilMs',
  'locked',
  'reason',
  'requireAdhkar',
  'serverNowMs',
  'timezone',
  'today',
  'unlockedUntilMs',
];
const ALERT_SUBJECT = 'Quran Lock may be off on your child’s phone';

// The learner's timezone is the Daily Portion default, Africa/Lagos (UTC+1, no DST). With the
// default Lock Start Time of 16:00 local, the lock starts at 15:00Z and ends at 23:00Z.
describe.skipIf(!TEST_DATABASE_URL)('quran lock device state and tamper (Postgres)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let sent: Email[];
  let pool: pg.Pool;
  let clock = new Date('2026-11-25T10:00:00Z');
  let learner = '';
  let devA = { id: '', headers: {} as Record<string, string> };
  let devB = { id: '', headers: {} as Record<string, string> };
  const parent = auth(USER_A);

  const call = (
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    headers: Record<string, string>,
    payload?: object,
  ) => app.inject({ method, url, headers, ...(payload ? { payload } : {}) });
  const lock = (path = '') => `/v1/learners/${learner}/quran-lock${path}`;
  const at = (iso: string) => {
    clock = new Date(iso);
  };
  const state = async (headers = devA.headers) => call('GET', lock('/state'), headers);
  const alertMails = () => sent.filter((e) => e.subject === ALERT_SUBJECT);

  async function pairDevice(label: string) {
    const token = (await call('POST', `/v1/learners/${learner}/pairings`, parent, {})).json()
      .token as string;
    const res = await call('POST', '/v1/pairings/redeem', {}, { token, deviceLabel: label });
    const { rows } = await pool.query(
      'select id from child_devices where label = $1 and learner_id = $2',
      [label, learner],
    );
    return {
      id: rows[0].id as string,
      headers: { authorization: `Bearer ${res.json().session.accessToken as string}` },
    };
  }
  const setGoal = (unit: string) =>
    call('PUT', `/v1/learners/${learner}/daily-portion`, parent, { unit, amount: 5 });
  const markDone = (key: string) =>
    call('POST', `/v1/learners/${learner}/daily-portion/done`, parent, { verse_key: key });

  beforeAll(async () => {
    t = await createTestDb();
    pool = new pg.Pool({ connectionString: t.url });
    await createAuthUsers(t.url, [USER_A]);
    ({ app, sent } = await buildUserDataApp(t.db, { now: () => clock, meta: fakeMeta }));
    await call('POST', '/v1/me', parent, { role: 'parent', adult_attested: true });
    await call('POST', '/v1/consent/request', parent, {});
    await confirmConsent(app, sent.at(-1)!);
    learner = (await call('POST', '/v1/learners', parent, child)).json().learner.id;
    devA = await pairDevice('Phone A');
    devB = await pairDevice('Phone B');
    await setGoal('ayahs');
    await call('PUT', '/v1/me/parent-pin', parent, { pin: PIN });
  });
  afterAll(async () => {
    await pool?.end();
    await app?.close();
    await t?.drop();
  });

  it('a parent cannot read /state: 403 child_device_only', async () => {
    const res = await state(parent);
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('child_device_only');
  });

  it('lock never configured -> enabled false, locked false, reason null', async () => {
    const res = await state();
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      enabled: false,
      locked: false,
      reason: null,
      allowlist: [],
      serverNowMs: clock.getTime(),
      lockStartTime: '16:00',
      doneToday: false,
    });
  });

  it('enabled, before the Lock Start Time: not locked, exact keys and window', async () => {
    const on = await call('PUT', lock(), parent, {
      enabled: true,
      acknowledgedPolicy: true,
      deviceId: devA.id,
      allowlistAdd: [{ package: 'com.whatsapp', label: 'WhatsApp' }],
    });
    expect(on.statusCode).toBe(200);
    const res = await state();
    expect(res.statusCode).toBe(200);
    expect(Object.keys(res.json()).sort()).toEqual(STATE_KEYS);
    expect(res.json()).toEqual({
      enabled: true,
      locked: false,
      lockFromMs: Date.parse('2026-11-25T15:00:00Z'),
      lockUntilMs: Date.parse('2026-11-25T23:00:00Z'),
      unlockedUntilMs: null,
      serverNowMs: clock.getTime(),
      allowlist: [{ package: 'com.whatsapp', label: 'WhatsApp' }],
      reason: null,
      lockStartTime: '16:00',
      doneToday: false,
      adhkarDone: false,
      requireAdhkar: false,
      goalReady: true,
      timezone: 'Africa/Lagos',
      today: '2026-11-25',
    });
  });

  it('after the Lock Start Time with the portion unfinished: locked', async () => {
    at('2026-11-25T16:00:00Z');
    expect((await state()).json().locked).toBe(true);
  });

  it('finishing the daily portion unlocks for the rest of the local day', async () => {
    let res;
    for (const k of ['1:1', '1:2', '1:3', '1:4', '1:5']) res = await markDone(k);
    expect(res!.json().today.completed).toBe(true);
    const s = (await state()).json();
    expect(s.locked).toBe(false);
    expect(s.enabled).toBe(true);
    expect(s.doneToday).toBe(true);
  });

  it('doneToday stays true while a Parent Override runs, and the override end is still reported', async () => {
    expect((await call('POST', lock('/override'), parent, { minutes: 10 })).statusCode).toBe(200);
    const s = (await state()).json();
    expect(s.doneToday).toBe(true);
    expect(s.unlockedUntilMs).toBe(clock.getTime() + 10 * 60_000);
    expect((await call('DELETE', lock('/override'), parent)).statusCode).toBe(200);
    expect((await state()).json().unlockedUntilMs).toBeNull();
  });

  it('local midnight rolls over: unlocked until the Lock Start Time, then locked again', async () => {
    at('2026-11-25T23:30:00Z'); // 00:30 on the 26th in Lagos
    const early = (await state()).json();
    expect(early.locked).toBe(false);
    expect(early.lockFromMs).toBe(Date.parse('2026-11-26T15:00:00Z'));
    at('2026-11-26T15:30:00Z');
    expect((await state()).json().locked).toBe(true);
  });

  it('an active override unlocks and reports unlockedUntilMs; ending it locks again', async () => {
    expect((await call('POST', lock('/override'), parent, { minutes: 30 })).statusCode).toBe(200);
    const s = (await state()).json();
    expect(s.locked).toBe(false);
    expect(s.unlockedUntilMs).toBe(clock.getTime() + 30 * 60_000);
    expect((await call('DELETE', lock('/override'), parent)).statusCode).toBe(200);
    const after = (await state()).json();
    expect(after.locked).toBe(true);
    expect(after.unlockedUntilMs).toBeNull();
  });

  it('an uncompletable goal (minutes, or none) never locks, but stays enabled', async () => {
    expect((await setGoal('minutes')).statusCode).toBe(200);
    const minutes = (await state()).json();
    expect(minutes.enabled).toBe(true);
    expect(minutes.locked).toBe(false);
    await pool.query('delete from daily_portion_settings where learner_id = $1', [learner]);
    const none = (await state()).json();
    expect(none.enabled).toBe(true);
    expect(none.locked).toBe(false);
    expect((await setGoal('ayahs')).statusCode).toBe(200);
    expect((await state()).json().locked).toBe(true);
  });

  it('goalReady says whether the Daily Portion can be completed, so the phone never shields without a way out', async () => {
    expect((await state()).json().goalReady).toBe(true);
    expect((await setGoal('minutes')).statusCode).toBe(200); // changed while the lock is on
    const minutes = (await state()).json();
    expect(minutes).toMatchObject({ enabled: true, locked: false, goalReady: false });
    await pool.query('delete from daily_portion_settings where learner_id = $1', [learner]);
    expect((await state()).json().goalReady).toBe(false);
    expect((await setGoal('ayahs')).statusCode).toBe(200);
    expect((await state()).json().goalReady).toBe(true);
  });

  it("today is the Learner's day in the Daily Portion time zone, not the phone's", async () => {
    at('2026-11-25T23:30:00Z'); // 00:30 on the 26th in Africa/Lagos
    expect((await state()).json().today).toBe('2026-11-26');
    at('2026-11-25T10:00:00Z');
    expect((await state()).json().today).toBe('2026-11-25');
  });

  it('every state call is a check-in: updates last_checkin_at and clears stale', async () => {
    at('2026-11-26T16:00:00Z');
    await state();
    const read = async () =>
      (
        await pool.query('select last_checkin_at from quran_lock_settings where learner_id = $1', [
          learner,
        ])
      ).rows[0].last_checkin_at as Date;
    expect((await read()).toISOString()).toBe(clock.toISOString());
    expect((await call('GET', lock(), parent)).json().stale).toBe(false);
    at('2026-11-27T17:00:00Z'); // more than 24h of silence
    expect((await call('GET', lock(), parent)).json().stale).toBe(true);
    await state();
    expect((await read()).toISOString()).toBe(clock.toISOString());
    expect((await call('GET', lock(), parent)).json().stale).toBe(false);
  });

  it('a device that is not the lock device sees reason moved and is not a check-in', async () => {
    const before = (
      await pool.query('select last_checkin_at from quran_lock_settings where learner_id = $1', [
        learner,
      ])
    ).rows[0].last_checkin_at as Date;
    at('2026-11-27T18:00:00Z');
    const res = await state(devB.headers);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      enabled: false,
      locked: false,
      reason: 'moved',
      lockStartTime: '16:00',
      doneToday: false,
      adhkarDone: false,
      requireAdhkar: false,
      goalReady: true,
      timezone: null,
      today: '2026-11-27',
      lockFromMs: 0,
      lockUntilMs: 0,
      unlockedUntilMs: null,
      serverNowMs: clock.getTime(),
      allowlist: [],
    });
    const after = (
      await pool.query('select last_checkin_at from quran_lock_settings where learner_id = $1', [
        learner,
      ])
    ).rows[0].last_checkin_at as Date;
    expect(after.toISOString()).toBe(before.toISOString());
  });

  it('tamper: strict body, only the lock device, 204', async () => {
    const bad = await call('POST', lock('/tamper'), devA.headers, { type: 'nope' });
    expect(bad.statusCode).toBe(400);
    const extra = await call('POST', lock('/tamper'), devA.headers, {
      type: 'overlay_revoked',
      app: 'com.whatsapp',
    });
    expect(extra.statusCode).toBe(400);
    const other = await call('POST', lock('/tamper'), devB.headers, { type: 'overlay_revoked' });
    expect(other.statusCode).toBe(403);
    expect(other.json().error.code).toBe('not_lock_device');
    const asParent = await call('POST', lock('/tamper'), parent, { type: 'overlay_revoked' });
    expect(asParent.statusCode).toBe(403);
    const { rows } = await pool.query(
      'select count(*)::int as n from quran_lock_tamper where learner_id = $1',
      [learner],
    );
    expect(rows[0].n).toBe(0);
  });

  it('tamper with email alerts off is stored and listed for the parent, and sends no email', async () => {
    const res = await call('POST', lock('/tamper'), devA.headers, { type: 'usage_access_revoked' });
    expect(res.statusCode).toBe(204);
    const list = (await call('GET', lock(), parent)).json().tamper;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ type: 'usage_access_revoked', at: clock.toISOString() });
    expect(alertMails()).toHaveLength(0);
  });

  it('with email alerts on: one email, generic, and none within the next 24h', async () => {
    expect((await call('PUT', lock(), parent, { emailAlerts: true })).statusCode).toBe(200);
    const first = await call('POST', lock('/tamper'), devA.headers, { type: 'overlay_revoked' });
    expect(first.statusCode).toBe(204);
    expect(alertMails()).toHaveLength(1);
    const mail = alertMails()[0]!;
    expect(mail.to).toBe(USER_A.email);
    const text = `${mail.subject}\n${mail.text}`;
    expect(text).not.toMatch(/Little star|whatsapp|com\./i);

    at('2026-11-28T17:59:59Z'); // 23h59m59s after the first email
    expect(
      (await call('POST', lock('/tamper'), devA.headers, { type: 'service_stopped' })).statusCode,
    ).toBe(204);
    expect(alertMails()).toHaveLength(1);

    at('2026-11-28T18:00:00Z'); // exactly 24h after
    expect(
      (await call('POST', lock('/tamper'), devA.headers, { type: 'service_stopped' })).statusCode,
    ).toBe(204);
    expect(alertMails()).toHaveLength(2);

    const { rows } = await pool.query(
      'select count(*)::int as n from quran_lock_tamper where learner_id = $1',
      [learner],
    );
    expect(rows[0].n).toBe(4);
  });

  it('a mail failure does not fail the request and is retried at the next report', async () => {
    at('2026-11-30T10:00:00Z');
    const realSend = sent.push.bind(sent);
    // The test mailer records into `sent`; make it throw once by making push throw.
    sent.push = () => {
      throw new Error('smtp down');
    };
    const res = await call('POST', lock('/tamper'), devA.headers, { type: 'overlay_revoked' });
    sent.push = realSend;
    expect(res.statusCode).toBe(204);
    expect(alertMails()).toHaveLength(2);
    // The failed send released its claim, so the next report may try again straight away.
    expect(
      (await call('POST', lock('/tamper'), devA.headers, { type: 'overlay_revoked' })).statusCode,
    ).toBe(204);
    expect(alertMails()).toHaveLength(3);
  });

  it('a juz goal locks, and a Learner who can memorize is lockable and unlocked by memorizing', async () => {
    at('2026-11-27T18:00:00Z');
    expect((await setGoal('juz')).statusCode).toBe(200);
    expect((await state()).json().locked).toBe(true);
    // Reading in minutes cannot be finished, but memorizing one ayah can.
    const memorize = await call('PUT', `/v1/learners/${learner}/daily-portion`, parent, {
      unit: 'minutes',
      amount: 5,
      ways: 'either',
      memorize_unit: 'ayahs',
      memorize_amount: 1,
      memorize_start_position: '1:1',
    });
    expect(memorize.statusCode).toBe(200);
    expect((await state()).json().locked).toBe(true);
    const done = await call('POST', `/v1/learners/${learner}/daily-portion/done`, parent, {
      way: 'memorize',
      verse_key: '1:1',
    });
    expect(done.json().today).toMatchObject({ completed: true, completed_by: 'memorize' });
    expect((await state()).json().locked).toBe(false);
    // Back to a reading-only goal that cannot be finished: it never locks.
    expect(
      (
        await call('PUT', `/v1/learners/${learner}/daily-portion`, parent, {
          unit: 'minutes',
          amount: 5,
          ways: 'read',
        })
      ).statusCode,
    ).toBe(200);
    expect((await state()).json().locked).toBe(false);
    expect((await setGoal('ayahs')).statusCode).toBe(200);
  });

  it('"Adhkar counts too": a finished portion alone keeps the lock until one adhkar is done', async () => {
    at('2026-12-05T17:00:00Z'); // 18:00 on the 5th in Lagos, after the Lock Start Time
    expect((await call('GET', lock(), parent)).json().requireAdhkar).toBe(false);
    const on = await call('PUT', lock(), parent, { requireAdhkar: true });
    expect(on.statusCode).toBe(200);
    expect(on.json().requireAdhkar).toBe(true);
    expect((await call('GET', lock(), parent)).json().requireAdhkar).toBe(true);

    const portion = (
      await call('GET', `/v1/learners/${learner}/daily-portion?date=2026-12-05`, parent)
    ).json().portion.keys as string[];
    for (const k of portion) await markDone(k);
    const portionOnly = (await state()).json();
    expect(portionOnly).toMatchObject({
      requireAdhkar: true,
      adhkarDone: false,
      locked: true,
      doneToday: false,
    });

    const adhkar = await call('POST', `/v1/learners/${learner}/daily-portion/adhkar`, parent, {
      slot: 'evening',
      date: '2026-12-05',
      request_id: '3f1c1b0e-6a0b-4d6e-9f55-3c2d1a0b9e41',
    });
    expect(adhkar.statusCode).toBe(200);
    const both = (await state()).json();
    expect(both).toMatchObject({ requireAdhkar: true, adhkarDone: true, doneToday: true });
    expect(both.locked).toBe(false);

    // Turned off again: the finished portion alone is enough.
    expect((await call('PUT', lock(), parent, { requireAdhkar: false })).json().requireAdhkar).toBe(
      false,
    );
    expect((await state()).json()).toMatchObject({ requireAdhkar: false, doneToday: true });
  });

  it('"Adhkar counts too": adhkar without the portion does not open the lock', async () => {
    at('2026-12-06T17:00:00Z');
    await call('PUT', lock(), parent, { requireAdhkar: true });
    await call('POST', `/v1/learners/${learner}/daily-portion/adhkar`, parent, {
      slot: 'morning',
      date: '2026-12-06',
      request_id: '3f1c1b0e-6a0b-4d6e-9f55-3c2d1a0b9e42',
    });
    expect((await state()).json()).toMatchObject({
      adhkarDone: true,
      doneToday: false,
      locked: true,
    });
    await call('PUT', lock(), parent, { requireAdhkar: false });
  });

  it("a child's phone cannot change the Daily Portion its lock depends on", async () => {
    const before = (await call('GET', `/v1/learners/${learner}/daily-portion`, parent)).json();
    for (const body of [
      { unit: 'minutes', amount: 5 },
      { unit: 'ayahs', amount: 1 },
      { timezone: 'Pacific/Kiritimati' },
      { include_adhkar: false },
    ]) {
      const res = await call('PUT', `/v1/learners/${learner}/daily-portion`, devA.headers, body);
      expect(res.statusCode, JSON.stringify(body)).toBe(403);
      expect(res.json().error.code).toBe('parent_only');
    }
    const after = (await call('GET', `/v1/learners/${learner}/daily-portion`, parent)).json();
    expect(after.settings).toEqual(before.settings);
    // The child can still read it, and the Parent can still change it.
    expect(
      (await call('GET', `/v1/learners/${learner}/daily-portion`, devA.headers)).statusCode,
    ).toBe(200);
    expect((await setGoal('ayahs')).statusCode).toBe(200);
  });

  it("a child's phone cannot change the Daily Portion through the habit goal either", async () => {
    const goal = `/v1/learners/${learner}/habits/goal`;
    const before = (await call('GET', `/v1/learners/${learner}/daily-portion`, parent)).json();
    for (const body of [
      { amount: 1 },
      { fixed_goal: true },
      { max_daily_target: 1 },
      { accept_adjustment: true },
      { rest_day: true },
    ]) {
      const res = await call('PATCH', goal, devA.headers, body);
      expect(res.statusCode, JSON.stringify(body)).toBe(403);
      expect(res.json().error.code).toBe('parent_only');
    }
    const after = (await call('GET', `/v1/learners/${learner}/daily-portion`, parent)).json();
    expect(after.settings).toEqual(before.settings);
    // The child can still read it, and the Parent can still change it.
    expect((await call('GET', goal, devA.headers)).statusCode).toBe(200);
    const byParent = await call('PATCH', goal, parent, { amount: before.settings.amount });
    expect(byParent.statusCode).toBe(200);
  });

  it('revoking the lock device: it can no longer call /state, and the lock is turned off', async () => {
    expect((await call('DELETE', `/v1/devices/${devA.id}`, parent)).statusCode).toBe(204);
    expect((await state()).statusCode).toBe(401);
    expect(
      (await call('POST', lock('/tamper'), devA.headers, { type: 'overlay_revoked' })).statusCode,
    ).toBe(401);
    const { rows } = await pool.query(
      'select enabled, device_id from quran_lock_settings where learner_id = $1',
      [learner],
    );
    // A lock with no phone locks nothing: it must not stay "on" for the Parent.
    expect(rows[0]).toEqual({ enabled: false, device_id: null });
    expect((await call('GET', lock(), parent)).json()).toMatchObject({ enabled: false });
    // Another phone of the same Learner sees the lock off, without a crash.
    expect((await state(devB.headers)).json()).toMatchObject({ enabled: false, locked: false });
  });
});
