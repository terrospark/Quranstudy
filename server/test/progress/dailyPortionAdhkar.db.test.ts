import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import type { FastifyInstance } from 'fastify';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';

describe.skipIf(!TEST_DATABASE_URL)('adhkar on the Daily Portion day (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  const clock = new Date('2026-11-07T11:00:00Z');
  const D1 = '2026-11-07';
  const REQ1 = '3f1c1b0e-6a0b-4d6e-9f55-3c2d1a0b9e01';
  const REQ2 = '3f1c1b0e-6a0b-4d6e-9f55-3c2d1a0b9e02';
  const REQ3 = '3f1c1b0e-6a0b-4d6e-9f55-3c2d1a0b9e03';

  let id: string;
  let otherId: string;

  async function makeLearner(user: typeof USER_A) {
    const res = await app.inject({
      method: 'POST',
      url: '/v1/learners',
      headers: auth(user),
      payload: {
        kind: 'self',
        nickname: 'Reader',
        age_band: '18_plus',
        level: 'reads_slowly',
        goal: 'daily_reading',
      },
    });
    return res.json().learner.id as string;
  }

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    ({ app } = await buildUserDataApp(t.db, { now: () => clock }));
    for (const u of [USER_A, USER_B]) {
      await app.inject({
        method: 'POST',
        url: '/v1/me',
        headers: auth(u),
        payload: { role: 'learner', adult_attested: true },
      });
    }
    id = await makeLearner(USER_A);
    otherId = await makeLearner(USER_B);
  });
  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });

  const call = (
    who: string,
    method: 'GET' | 'PUT' | 'POST',
    url: string,
    payload?: object,
    user = USER_A,
  ) =>
    app.inject({
      method,
      url: `/v1/learners/${who}${url}`,
      headers: auth(user),
      ...(payload ? { payload } : {}),
    });
  const get = async (who = id) => (await call(who, 'GET', `/daily-portion?date=${D1}`)).json();
  const mark = (body: object, who = id, user = USER_A) =>
    call(who, 'POST', '/daily-portion/adhkar', { date: D1, request_id: REQ1, ...body }, user);
  async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []) {
    const c = new pg.Client({ connectionString: t.url });
    await c.connect();
    try {
      return (await c.query(text, params)).rows as T[];
    } finally {
      await c.end();
    }
  }

  it('include_adhkar defaults off and saves', async () => {
    const put = await call(id, 'PUT', '/daily-portion', { unit: 'ayahs', amount: 2 });
    expect(put.statusCode).toBe(200);
    expect(put.json().settings.include_adhkar).toBe(false);
    const on = await call(id, 'PUT', '/daily-portion', { include_adhkar: true });
    expect(on.statusCode).toBe(200);
    expect(on.json().settings.include_adhkar).toBe(true);
    // Omitted keeps the stored value.
    await call(id, 'PUT', '/daily-portion', { amount: 3 });
    const v = await get();
    expect(v.settings.include_adhkar).toBe(true);
    expect(v.settings.amount).toBe(3);
    const off = await call(id, 'PUT', '/daily-portion', { include_adhkar: false });
    expect(off.json().settings.include_adhkar).toBe(false);
  });

  it('reads both slots as false when the day has no row', async () => {
    const v = await get();
    expect(v.today.adhkar_morning).toBe(false);
    expect(v.today.adhkar_evening).toBe(false);
  });

  it('marking morning adhkar sets only morning', async () => {
    const res = await mark({ slot: 'morning' });
    expect(res.statusCode).toBe(200);
    expect(res.json().today.adhkar_morning).toBe(true);
    expect(res.json().today.adhkar_evening).toBe(false);
    const v = await get();
    expect(v.today.adhkar_morning).toBe(true);
    expect(v.today.adhkar_evening).toBe(false);
  });

  it('marking twice is harmless, with the same or a new request_id', async () => {
    const again = await mark({ slot: 'morning' });
    expect(again.statusCode).toBe(200);
    expect(again.json().today.adhkar_morning).toBe(true);
    const fresh = await mark({ slot: 'morning', request_id: REQ2 });
    expect(fresh.statusCode).toBe(200);
    expect(fresh.json().today.adhkar_morning).toBe(true);
    expect(fresh.json().today.adhkar_evening).toBe(false);
    const rows = await sql('select * from daily_portion_days where learner_id = $1', [id]);
    expect(rows).toHaveLength(1);
    const evening = await mark({ slot: 'evening', request_id: REQ3 });
    expect(evening.json().today.adhkar_morning).toBe(true);
    expect(evening.json().today.adhkar_evening).toBe(true);
  });

  it('adhkar does not complete the day', async () => {
    const v = await get();
    expect(v.today.completed).toBe(false);
    expect(v.today.completed_by).toBeNull();
    const [row] = await sql<{ completed: boolean; amount_done: number }>(
      'select completed, amount_done from daily_portion_days where learner_id = $1',
      [id],
    );
    expect(row!.completed).toBe(false);
    expect(row!.amount_done).toBe(0);
  });

  it('another family’s learner gets 404 and nothing is written', async () => {
    const res = await mark({ slot: 'morning', request_id: REQ2 }, otherId, USER_A);
    expect(res.statusCode).toBe(404);
    expect(await sql('select 1 from daily_portion_days where learner_id = $1', [otherId])).toEqual(
      [],
    );
  });

  it('rejects a bad slot, a bad date, and a date far from today', async () => {
    expect((await mark({ slot: 'noon' })).statusCode).toBe(400);
    expect((await mark({ date: '2026-13-40', slot: 'morning' })).statusCode).toBe(400);
    const far = { slot: 'morning', request_id: '3f1c1b0e-6a0b-4d6e-9f55-3c2d1a0b9e09' };
    expect((await mark({ ...far, date: '2026-11-10' })).statusCode).toBe(400);
    expect((await mark({ ...far, date: '2026-11-04' })).statusCode).toBe(400);
    expect((await mark({ ...far, date: '2026-11-08' })).statusCode).toBe(200);
    // The edges of the window are accepted: two days back, one day ahead (time-zone skew).
    const edge = (n: string) => ({
      slot: 'morning',
      request_id: `3f1c1b0e-6a0b-4d6e-9f55-3c2d1a0b9e${n}`,
    });
    expect((await mark({ ...edge('11'), date: '2026-11-05' })).statusCode).toBe(200);
  });

  it('does not take a date more than one day ahead', async () => {
    const edge = (n: string) => ({
      slot: 'morning',
      request_id: `3f1c1b0e-6a0b-4d6e-9f55-3c2d1a0b9e${n}`,
    });
    expect((await mark({ ...edge('12'), date: '2026-11-09' })).statusCode).toBe(400);
    expect((await mark({ ...edge('13'), date: '2026-11-08' })).statusCode).toBe(200);
  });

  it('a late tick for yesterday keeps the streak and a completed day as they are', async () => {
    const lid = otherId; // USER_B's learner: nothing else writes to it
    await call(lid, 'PUT', '/daily-portion', { unit: 'ayahs', amount: 2 }, USER_B);
    const days = ['2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07'];
    for (const d of days) {
      await sql(
        `insert into daily_portion_days (learner_id, local_date, amount_done, completed, completed_by)
         values ($1, $2, 2, true, 'read')`,
        [lid, d],
      );
    }
    const before = (await call(lid, 'GET', `/daily-portion?date=${D1}`, undefined, USER_B)).json();
    expect(before.streak.current).toBe(4);
    const [stored] = await sql<{ current_length: number }>(
      'select current_length, updated_at from streaks where learner_id = $1',
      [lid],
    );
    expect(stored!.current_length).toBe(4);

    const res = await call(
      lid,
      'POST',
      '/daily-portion/adhkar',
      { slot: 'evening', date: '2026-11-06', request_id: '3f1c1b0e-6a0b-4d6e-9f55-3c2d1a0b9e20' },
      USER_B,
    );
    expect(res.statusCode).toBe(200);
    expect(res.json().streak.current).toBe(4);
    expect(res.json().streak.lastCompleted).toBe(D1);
    const [after] = await sql<{ current_length: number; last_completed_date: string }>(
      `select current_length, to_char(last_completed_date, 'YYYY-MM-DD') as last_completed_date
         from streaks where learner_id = $1`,
      [lid],
    );
    expect(after!.current_length).toBe(4);
    expect(after!.last_completed_date).toBe(D1);

    // Ticking adhkar on a day that is already completed leaves the completion alone.
    const same = await call(
      lid,
      'POST',
      '/daily-portion/adhkar',
      { slot: 'morning', date: D1, request_id: '3f1c1b0e-6a0b-4d6e-9f55-3c2d1a0b9e21' },
      USER_B,
    );
    expect(same.json().today.completed).toBe(true);
    expect(same.json().today.completed_by).toBe('read');
    expect(same.json().today.amount_done).toBe(2);
    expect(same.json().today.adhkar_morning).toBe(true);
    const [row] = await sql<{ completed: boolean; completed_by: string; amount_done: number }>(
      'select completed, completed_by, amount_done from daily_portion_days where learner_id = $1 and local_date = $2',
      [lid, D1],
    );
    expect(row).toEqual({ completed: true, completed_by: 'read', amount_done: 2 });
    expect((await mark({ slot: 'morning', extra: 1 })).statusCode).toBe(400);
    expect((await mark({ slot: 'morning', request_id: undefined })).statusCode).toBe(400);
  });

  it('the same request_id replays the stored answer', async () => {
    // REQ1 first marked morning while evening was still off; evening has been marked since.
    expect((await get()).today.adhkar_evening).toBe(true);
    const res = await mark({ slot: 'morning', request_id: REQ1 });
    expect(res.statusCode).toBe(200);
    expect(res.json().today.adhkar_morning).toBe(true);
    // The stored answer, not a fresh read of the day.
    expect(res.json().today.adhkar_evening).toBe(false);
    const [row] = await sql<{ endpoint: string }>(
      'select endpoint from offline_replay_events where learner_id = $1 and request_id = $2',
      [id, REQ1],
    );
    expect(row?.endpoint).toBe('daily-portion-adhkar');
  });
});
