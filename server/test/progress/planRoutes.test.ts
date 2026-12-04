import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';

describe.skipIf(!TEST_DATABASE_URL)('daily learning plans (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  const clock = new Date('2026-11-19T11:00:00Z');
  let learner: string;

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
    const res = await app.inject({
      method: 'POST',
      url: '/v1/learners',
      headers: auth(USER_A),
      payload: {
        kind: 'self',
        nickname: 'Reader',
        age_band: '18_plus',
        level: 'memorizing',
        goal: 'memorize',
      },
    });
    learner = res.json().learner.id as string;
  });
  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });

  const call = (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object, user = USER_A) =>
    app.inject({
      method,
      url: `/v1/learners/${learner}${url}`,
      headers: auth(user),
      ...(payload ? { payload } : {}),
    });

  it('GET /plans/today generates a plan with activities and stamps the algorithm version', async () => {
    const res = await call('GET', '/plans/today');
    expect(res.statusCode).toBe(200);
    const { plan } = res.json();
    expect(plan.date).toBe('2026-11-19');
    expect(plan.algorithm_version).toBeTruthy();
    // Reading is always first; other sections only appear when they carry real work.
    expect(plan.activities[0]?.type).toBe('reading');
    expect(plan.activities.every((a: { status: string }) => a.status === 'pending')).toBe(true);
  });

  it('replaying the same local day is idempotent (no duplicate plan)', async () => {
    const first = (await call('GET', '/plans/today')).json().plan;
    const second = (await call('GET', '/plans/today')).json().plan;
    expect(second.id).toBe(first.id);
    const rows = await t.db.asService(
      async (q) =>
        (
          await q.query(
            'select count(*)::int as n from daily_learning_plans where learner_id = $1',
            [learner],
          )
        ).rows,
    );
    expect(rows[0]?.n).toBe(1);
  });

  it('POST generate with force replaces the plan and its activities atomically', async () => {
    const first = (await call('GET', '/plans/today')).json().plan;
    const res = await call('POST', '/plans/generate', { force: true });
    expect(res.statusCode).toBe(200);
    const forced = res.json().plan;
    expect(forced.id).toBe(first.id);
    // Same learner/day → same deterministic activity count after replacement (no duplicates).
    const count = await t.db.asService(
      async (q) =>
        (
          await q.query('select count(*)::int as n from plan_activities where plan_id = $1', [
            first.id,
          ])
        ).rows,
    );
    expect(count[0]?.n).toBe(first.activities.length);
  });

  it('advances plan_status to completed once every activity is done (P3 #10)', async () => {
    const { plan } = (await call('GET', '/plans/today')).json();
    for (const a of plan.activities) {
      await call('PATCH', `/plans/activities/${a.id}`, { status: 'completed' });
    }
    const again = (await call('GET', '/plans/today')).json().plan;
    expect(again.status).toBe('completed');
  });

  it('derives the plan date from the stored timezone, not the device date (P2 #4)', async () => {
    // The test learner has no explicit timezone → Africa/Lagos default. A client date
    // several hours behind still resolves to the stored-timezone day at 11:00Z.
    const res = await call('GET', '/plans/today?date=2026-11-18');
    expect(res.json().plan.date).toBe('2026-11-19');
  });

  it('PATCH marks an activity completed and sets completed_at', async () => {
    const { plan } = (await call('GET', '/plans/today')).json();
    const activity = plan.activities.find((a: { type: string }) => a.type === 'reading');
    const res = await call('PATCH', `/plans/activities/${activity.id}`, { status: 'completed' });
    expect(res.statusCode).toBe(200);
    const again = (await call('GET', '/plans/today')).json().plan;
    const updated = again.activities.find((a: { id: string }) => a.id === activity.id);
    expect(updated.status).toBe('completed');
    expect(updated.completed_at).toBeTruthy();
  });

  it('isolates learners (USER_B cannot read USER_A plan)', async () => {
    await call('GET', '/plans/today'); // ensure it exists
    const res = await call('GET', '/plans/today', undefined, USER_B);
    expect(res.statusCode).toBe(404);
  });

  it('GET /plans/history lists past plans for the learner', async () => {
    const res = await call('GET', '/plans/history');
    expect(res.statusCode).toBe(200);
    expect(res.json().plans.length).toBeGreaterThanOrEqual(1);
  });
});
