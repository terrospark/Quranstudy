import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';

describe.skipIf(!TEST_DATABASE_URL)('habit engine + reading sessions (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  const clock = new Date('2026-11-19T11:00:00Z');
  const D = '2026-11-19';

  let current: string | null = null;
  async function newLearner(user = USER_A) {
    if (current) {
      await app.inject({ method: 'DELETE', url: `/v1/learners/${current}`, headers: auth(user) });
    }
    const res = await app.inject({
      method: 'POST',
      url: '/v1/learners',
      headers: auth(user),
      payload: {
        kind: 'self',
        nickname: 'Reader',
        age_band: '18_plus',
        level: 'memorizing',
        goal: 'memorize',
      },
    });
    current = res.json().learner.id as string;
    return current;
  }

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    ({ app } = await buildUserDataApp(t.db, { now: () => clock, meta: null }));
    for (const u of [USER_A, USER_B]) {
      await app.inject({
        method: 'POST',
        url: '/v1/me',
        headers: auth(u),
        payload: { role: 'learner', adult_attested: true },
      });
    }
  });
  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });

  const call = (
    id: string,
    method: 'GET' | 'PUT' | 'POST' | 'PATCH',
    url: string,
    payload?: object,
    user = USER_A,
  ) =>
    app.inject({
      method,
      url: `/v1/learners/${id}${url}`,
      headers: auth(user),
      ...(payload ? { payload } : {}),
    });

  async function setGoal(id: string, amount = 3) {
    const res = await call(id, 'PUT', '/daily-portion', { unit: 'ayahs', amount });
    expect(res.statusCode).toBe(200);
  }

  const session = (request_id: string, ayahs: number, date = D) => ({
    request_id,
    started_at: `${date}T09:00:00Z`,
    ended_at: `${date}T09:20:00Z`,
    start_surah: 2,
    start_ayah: 1,
    end_surah: 2,
    end_ayah: ayahs,
    ayahs_completed: ayahs,
    active_duration_seconds: 1200,
    reading_mode: 'mushaf',
  });

  it('requires a goal before the habit endpoints work', async () => {
    const id = await newLearner();
    const res = await call(id, 'GET', '/habits/dashboard');
    expect(res.statusCode).toBe(409);
  });

  it('logs a session and aggregates it into the daily summary (idempotently)', async () => {
    const id = await newLearner();
    await setGoal(id, 3);
    const rid = '11111111-1111-4111-8111-111111111111';

    const first = await call(id, 'POST', '/reading/sessions', session(rid, 3));
    expect(first.statusCode).toBe(201);
    expect(first.json().replayed).toBe(false);

    // Same request_id -> replay, no double counting.
    const replay = await call(id, 'POST', '/reading/sessions', session(rid, 3));
    expect(replay.statusCode).toBe(200);
    expect(replay.json().replayed).toBe(true);

    const dash = (await call(id, 'GET', '/habits/dashboard')).json();
    expect(dash.today.ayahsRead).toBe(3);
    expect(dash.today.sessions).toBe(1);
    expect(dash.today.targetMet).toBe(true);
    expect(dash.metrics.qualifying_days_28).toBe(1);
    expect(dash.metrics.consistency_pct).toBeGreaterThan(0);
  });

  it('aggregates multiple distinct sessions in one day', async () => {
    const id = await newLearner();
    await setGoal(id, 5);
    await call(id, 'POST', '/reading/sessions', session('22222222-2222-4222-8222-222222222222', 2));
    await call(id, 'POST', '/reading/sessions', session('33333333-3333-4333-8333-333333333333', 3));
    const dash = (await call(id, 'GET', '/habits/dashboard')).json();
    expect(dash.today.ayahsRead).toBe(5);
    expect(dash.today.sessions).toBe(2);
  });

  it('never counts time-only activity as a qualifying session', async () => {
    const id = await newLearner();
    await setGoal(id, 3);
    await call(id, 'POST', '/reading/time', { date: D, seconds: 3600 });
    const cons = (await call(id, 'GET', '/habits/consistency')).json();
    const today = cons.days.find((d: { date: string }) => d.date === D);
    expect(today.qualifying).toBe(false);
    expect(cons.qualifying_days_28).toBe(0);
  });

  it('proposes a goal adjustment and only applies it when accepted', async () => {
    const id = await newLearner();
    await setGoal(id, 10);
    // Six qualifying days that met the target -> 5% increase proposed.
    for (let i = 5; i >= 0; i--) {
      const date = new Date(Date.UTC(2026, 10, 19 - i)).toISOString().slice(0, 10);
      await call(
        id,
        'POST',
        '/reading/sessions',
        session(`44444444-4444-4444-8444-44444444444${i}`, 10, date),
      );
    }
    const recalculated = (await call(id, 'POST', '/habits/recalculate')).json();
    expect(recalculated.recommendation.adjustment).toBe('increase_5');
    expect(recalculated.recommendation.autoApply).toBe(false);

    // Goal unchanged until accepted.
    expect((await call(id, 'GET', '/habits/goal')).json().goal.amount).toBe(10);
    const accepted = await call(id, 'PATCH', '/habits/goal', { accept_adjustment: true });
    expect(accepted.json().goal.amount).toBe(11);
    // Proposal cleared after acceptance.
    expect((await call(id, 'GET', '/habits/goal')).json().pending).toBeNull();
  });

  it('never proposes a change to a juz goal, and caps the amount at 30', async () => {
    const id = await newLearner();
    expect((await call(id, 'PUT', '/daily-portion', { unit: 'juz', amount: 2 })).statusCode).toBe(
      200,
    );
    const rec = (await call(id, 'POST', '/habits/recalculate')).json();
    expect(rec.recommendation.adjustment).toBe('none');
    expect(rec.recommendation.recommendedAmount).toBe(2);
    expect((await call(id, 'PATCH', '/habits/goal', { amount: 31 })).statusCode).toBe(400);
    expect((await call(id, 'PATCH', '/habits/goal', { amount: 3 })).statusCode).toBe(200);
  });

  it('respects a fixed goal and never increases it', async () => {
    const id = await newLearner();
    await setGoal(id, 5);
    expect((await call(id, 'PATCH', '/habits/goal', { fixed_goal: true })).statusCode).toBe(200);
    const recalculated = (await call(id, 'POST', '/habits/recalculate')).json();
    expect(recalculated.recommendation.adjustment).toBe('none');
    expect(recalculated.recommendation.recommendedAmount).toBe(5);
  });

  it('does not delete or reset progress after a missed day (recovery only)', async () => {
    const id = await newLearner();
    await setGoal(id, 3);
    await call(
      id,
      'POST',
      '/reading/sessions',
      session('55555555-5555-4555-8555-555555555555', 3, '2026-11-10'),
    );
    const dash = (await call(id, 'GET', '/habits/dashboard?date=2026-11-19')).json();
    expect(dash.metrics.qualifying_days_28).toBe(1);
    expect(dash.recovery.mode).toBe('reassess'); // >7 days -> manageable restart, no deletion
  });

  it("returns 404 for another user's learner (RLS)", async () => {
    const id = await newLearner();
    await setGoal(id, 3);
    const res = await call(id, 'GET', '/habits/dashboard', undefined, USER_B);
    expect(res.statusCode).toBe(404);
  });

  it.each([
    ['older than 30 days', '2026-10-19T10:00:00Z', '2026-10-19T10:20:00Z'],
    ['in the future', '2026-11-19T11:30:00Z', '2026-11-19T11:40:00Z'],
    ['longer than a day', '2026-11-17T09:00:00Z', '2026-11-18T09:00:01Z'],
  ])('refuses a session %s (no filling in missed days)', async (_label, started_at, ended_at) => {
    const id = await newLearner();
    await setGoal(id, 3);
    const res = await call(id, 'POST', '/reading/sessions', {
      ...session('33333333-3333-4333-8333-333333333333', 3),
      started_at,
      ended_at,
    });
    expect(res.statusCode).toBe(400);
  });

  it('accepts a session an offline phone queued 29 days ago', async () => {
    const id = await newLearner();
    await setGoal(id, 3);
    const res = await call(id, 'POST', '/reading/sessions', {
      ...session('44444444-4444-4444-8444-444444444444', 3),
      started_at: '2026-10-21T10:00:00Z',
      ended_at: '2026-10-21T10:20:00Z',
    });
    expect(res.statusCode).toBe(201);
  });
});
