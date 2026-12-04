import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A } from '../helpers/userDataApp.js';

/**
 * QHVLE offline sync (Tier B): buffered writes must be replayed without double-applying.
 * Every endpoint below mutates additively or advances state, so a naive retry corrupts
 * progress. An optional request_id must make the replay a no-op returning the first result.
 */
describe.skipIf(!TEST_DATABASE_URL)('offline replay idempotency (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  const clock = new Date('2026-11-19T11:00:00Z');
  const D = '2026-11-19';
  const rid = (n: number) => `11111111-2222-4333-8444-${String(n).padStart(12, '0')}`;

  let current: string | null = null;
  async function newLearner() {
    if (current) {
      await app.inject({ method: 'DELETE', url: `/v1/learners/${current}`, headers: auth(USER_A) });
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
    current = res.json().learner.id as string;
    return current;
  }

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A]);
    ({ app } = await buildUserDataApp(t.db, { now: () => clock, meta: null }));
    await app.inject({
      method: 'POST',
      url: '/v1/me',
      headers: auth(USER_A),
      payload: { role: 'learner', adult_attested: true },
    });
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
  ) =>
    app.inject({
      method,
      url: `/v1/learners/${id}${url}`,
      headers: auth(USER_A),
      ...(payload ? { payload } : {}),
    });

  const dbCount = async (table: string, where: string, params: unknown[]) => {
    const { rows } = await t.db.asService((q) =>
      q.query<{ n: number }>(
        `select count(*)::int as n from public.${table} where ${where}`,
        params,
      ),
    );
    return rows[0]!.n;
  };

  it('reading/time: replay does not add seconds twice', async () => {
    const id = await newLearner();
    const req = { date: D, seconds: 60, request_id: rid(1) };
    const first = await call(id, 'POST', '/reading/time', req);
    expect(first.statusCode).toBe(200);
    expect(first.json().seconds).toBe(60);

    const replay = await call(id, 'POST', '/reading/time', req);
    expect(replay.statusCode).toBe(200);
    expect(replay.json()).toEqual(first.json()); // stored result, no second increment

    const { rows } = await t.db.asService((q) =>
      q.query<{ seconds: number }>(
        `select seconds from reading_time where learner_id = $1 and local_date = $2`,
        [id, D],
      ),
    );
    expect(rows[0]!.seconds).toBe(60);
  });

  it('daily portion/log: replay does not add the amount twice', async () => {
    const id = await newLearner();
    await call(id, 'PUT', '/daily-portion', { unit: 'ayahs', amount: 10 });
    const req = { date: D, amount: 5, request_id: rid(2) };
    const first = await call(id, 'POST', '/daily-portion/log', req);
    expect(first.statusCode).toBe(200);
    const replay = await call(id, 'POST', '/daily-portion/log', req);
    expect(replay.statusCode).toBe(200);
    expect(replay.json()).toEqual(first.json());

    const { rows } = await t.db.asService((q) =>
      q.query<{ amount_done: number }>(
        `select amount_done from daily_portion_days where learner_id = $1 and local_date = $2`,
        [id, D],
      ),
    );
    expect(rows[0]!.amount_done).toBe(5);
  });

  it('vocab exposure: replay does not increment exposure_count twice', async () => {
    const id = await newLearner();
    // Seed a quran_words row so the lemma is known (location is a validated pattern).
    await t.db.asService((q) =>
      q.query(
        `insert into quran_words (location, chapter, verse, position, lemma, pos, form_label)
       values ('2:6:3', 2, 6, 3, 'ٱللَّه', 'N', 'noun') on conflict do nothing`,
      ),
    );
    const req = { location: '2:6:3', revealed: false, request_id: rid(3) };
    const first = await call(id, 'POST', '/vocab/records/ٱللَّه/exposure', req);
    expect(first.statusCode).toBe(200);
    const replay = await call(id, 'POST', '/vocab/records/ٱللَّه/exposure', req);
    expect(replay.statusCode).toBe(200);
    expect(replay.json()).toEqual(first.json());

    const { rows } = await t.db.asService((q) =>
      q.query<{ exposure_count: number }>(
        `select exposure_count from contextual_assessments where learner_id = $1 and lemma = $2 and location = $3`,
        [id, 'ٱللَّه', '2:6:3'],
      ),
    );
    expect(rows[0]!.exposure_count).toBe(1);
  });

  it('hifz review: replay does not advance the memorization box twice', async () => {
    const id = await newLearner();
    // Mark an ayah memorized directly.
    await t.db.asService((q) =>
      q.query(
        `insert into ayah_progress (learner_id, verse_key, chapter, juz, status, box)
       values ($1, '2:1', 2, 1, 'memorized', 0) on conflict (learner_id, verse_key) do update set status='memorized', box=0`,
        [id],
      ),
    );
    const req = { result: 'good', date: D, request_id: rid(4) };
    const first = await call(id, 'POST', '/hifz/2:1/review', req);
    expect(first.statusCode).toBe(200);
    const replay = await call(id, 'POST', '/hifz/2:1/review', req);
    expect(replay.statusCode).toBe(200);
    expect(replay.json()).toEqual(first.json());

    const { rows } = await t.db.asService((q) =>
      q.query<{ box: number }>(
        `select box from ayah_progress where learner_id = $1 and verse_key = '2:1'`,
        [id],
      ),
    );
    // A single 'good' review advances exactly one box; a replay must not advance again.
    expect(rows[0]!.box).toBe(first.json().box);
  });

  it('plan activity: replay does not re-stamp or re-run advancement', async () => {
    const id = await newLearner();
    await call(id, 'PUT', '/daily-portion', { unit: 'ayahs', amount: 3 });
    const gen = await call(id, 'POST', '/plans/generate', { date: D, force: true });
    expect(gen.statusCode).toBe(200);
    const activity = gen.json().plan.activities[0] as { id: string };
    expect(activity?.id).toBeTruthy();

    const req = { status: 'completed', request_id: rid(5) };
    const first = await call(id, 'PATCH', `/plans/activities/${activity.id}`, req);
    expect(first.statusCode).toBe(200);
    const replay = await call(id, 'PATCH', `/plans/activities/${activity.id}`, req);
    expect(replay.statusCode).toBe(200);
    expect(replay.json()).toEqual(first.json());

    const { rows } = await t.db.asService((q) =>
      q.query<{ completed_at: string | null }>(
        `select completed_at from plan_activities where id = $1`,
        [activity.id],
      ),
    );
    expect(rows[0]!.completed_at).not.toBeNull();
    // One replay ledger row per endpoint/request.
    expect(await dbCount('offline_replay_events', 'learner_id = $1', [id])).toBeGreaterThanOrEqual(
      1,
    );
  });

  it('each distinct request_id is a distinct action (no cross-action suppression)', async () => {
    const id = await newLearner();
    const a = await call(id, 'POST', '/reading/time', { date: D, seconds: 10, request_id: rid(6) });
    const b = await call(id, 'POST', '/reading/time', { date: D, seconds: 20, request_id: rid(7) });
    expect(a.statusCode).toBe(200);
    expect(b.statusCode).toBe(200);
    expect(b.json().seconds).toBe(30); // 10 + 20, both applied
  });
});
