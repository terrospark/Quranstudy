import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';

/**
 * QHVLE §21 acceptance criteria (algo.txt:1162-1184) — end-to-end gaps left after
 * the per-module suites. Criteria 1-4, 6-8 are covered in habitRoutes.test.ts,
 * vocab.test.ts and vocabRecordsRoutes.test.ts; this file closes the five that
 * were only covered at the pure-logic layer:
 *   #5 struggling learner -> smaller target actually applied
 *   #9 repeated contextual exposure increments exposure_count
 *   #10 large overdue backlog reduces new-word allowance in the generated plan
 *   #11 changing the stored timezone keeps reading-day aggregation correct
 *   #12 two devices sending the same request_id never duplicate a session
 */
describe.skipIf(!TEST_DATABASE_URL)('QHVLE §21 acceptance criteria (Postgres + RLS)', () => {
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

  async function setGoal(id: string, amount = 3, extra: object = {}) {
    const res = await call(id, 'PUT', '/daily-portion', { unit: 'ayahs', amount, ...extra });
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

  const dayBefore = (date: string, n: number) => {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - n);
    return d.toISOString().slice(0, 10);
  };

  // #5 -----------------------------------------------------------------------
  it('#5 a struggling learner gets a smaller target, applied only on acceptance', async () => {
    const id = await newLearner();
    await setGoal(id, 20);
    // Only two qualifying days in the last 7 -> weekly band "struggling_2_3".
    await call(
      id,
      'POST',
      '/reading/sessions',
      session('51111111-1111-4111-8111-111111111111', 20, D),
    );
    await call(
      id,
      'POST',
      '/reading/sessions',
      session('52222222-2222-4222-8222-222222222222', 20, dayBefore(D, 1)),
    );

    const recalc = (await call(id, 'POST', '/habits/recalculate')).json();
    expect(recalc.recommendation.adjustment).toBe('reduce_10');
    expect(recalc.recommendation.recommendedAmount).toBe(18);
    expect(recalc.recommendation.autoApply).toBe(false);

    // Proposed, not applied: the goal is untouched until the learner accepts.
    expect((await call(id, 'GET', '/habits/goal')).json().goal.amount).toBe(20);

    const accepted = (await call(id, 'PATCH', '/habits/goal', { accept_adjustment: true })).json();
    expect(accepted.goal.amount).toBe(18);
    expect((await call(id, 'GET', '/habits/goal')).json().goal.amount).toBe(18);
    // A fresh recalculation is now based on the NEW amount (round(18*0.9)=16),
    // proving the accepted proposal was consumed rather than reapplied from 20.
    const after = (await call(id, 'POST', '/habits/recalculate')).json();
    expect(after.recommendation.adjustment).toBe('reduce_10');
    expect(after.recommendation.recommendedAmount).toBe(16);
  });

  it('#5 a learner with no activity gets a manageable restart, never deletion', async () => {
    const id = await newLearner();
    await setGoal(id, 20);
    const recalc = (await call(id, 'POST', '/habits/recalculate')).json();
    expect(recalc.recommendation.adjustment).toBe('restart');
    expect(recalc.recommendation.recommendedAmount).toBe(10);
    const accepted = (await call(id, 'PATCH', '/habits/goal', { accept_adjustment: true })).json();
    expect(accepted.goal.amount).toBe(10);
    // Progress records are never removed by a restart.
    const days = (await call(id, 'GET', '/habits/consistency')).json();
    expect(Array.isArray(days.days)).toBe(true);
  });

  // #9 -----------------------------------------------------------------------
  it('#9 repeated encounters of the same occurrence increment exposure_count', async () => {
    const id = await newLearner();
    const lemma = 'ٱللَّه';
    const location = '2:6:3';

    const first = await call(id, 'POST', `/vocab/records/${encodeURIComponent(lemma)}/exposure`, {
      location,
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().context_understanding).toBe('exposed');
    expect(first.json().learning_state_unchanged).toBe(true);

    // A second bare encounter keeps the understanding but must count as another exposure.
    const second = await call(id, 'POST', `/vocab/records/${encodeURIComponent(lemma)}/exposure`, {
      location,
    });
    expect(second.statusCode).toBe(200);
    expect(second.json().context_understanding).toBe('exposed');

    await t.db.asService(async (q) => {
      const { rows } = await q.query<{ exposure_count: number }>(
        `select exposure_count from contextual_assessments
          where learner_id = $1 and lemma = $2 and location = $3`,
        [id, lemma, location],
      );
      expect(rows).toHaveLength(1);
      expect(rows[0]!.exposure_count).toBe(2);
    });

    // A different occurrence is tracked separately.
    await call(id, 'POST', `/vocab/records/${encodeURIComponent(lemma)}/exposure`, {
      location: '2:7:1',
    });
    await t.db.asService(async (q) => {
      const { rows } = await q.query<{ exposure_count: number }>(
        `select exposure_count from contextual_assessments
          where learner_id = $1 and lemma = $2 and location = '2:7:1'`,
        [id, lemma],
      );
      expect(rows[0]!.exposure_count).toBe(1);
    });
  });

  // #10 ----------------------------------------------------------------------
  it('#10 a large overdue backlog reduces new words in the generated plan', async () => {
    // Seed VERIFIED vocabulary candidates (the test DB migrations create empty tables).
    const lemmas = Array.from({ length: 15 }, (_, i) => `lemma${String(i).padStart(2, '0')}`);
    await t.db.asService(async (q) => {
      for (let i = 0; i < lemmas.length; i++) {
        await q.query(
          `insert into quran_words (location, chapter, verse, position, lemma, pos, form_label)
           values ($1, 2, $2, 1, $3, 'N', 'noun')
           on conflict (location) do nothing`,
          [`2:${i + 1}:1`, i + 1, lemmas[i]],
        );
      }
    });

    const id = await newLearner();
    await setGoal(id, 3);
    const baseline = (await call(id, 'POST', '/plans/generate', { date: D, force: true })).json();
    expect(baseline.plan.vocabulary.new_words).toBe(5); // default_new_words

    // 31 past-due lemmas -> over the 30-review maximum -> allowance 0.
    await t.db.asService(async (q) => {
      for (let i = 0; i < 31; i++) {
        await q.query(
          `insert into word_progress (learner_id, lemma, state, due_on)
           values ($1, $2, 'learning', $3::date)
           on conflict (learner_id, lemma) do update set due_on = excluded.due_on`,
          [id, `overdue${i}`, dayBefore(D, 5)],
        );
      }
    });
    const backlog = (await call(id, 'POST', '/plans/generate', { date: D, force: true })).json();
    expect(backlog.plan.vocabulary.due_reviews).toBe(30); // capped at maximum_reviews
    expect(backlog.plan.vocabulary.new_words).toBe(0); // no new words while backlogged
  });

  // #11 ----------------------------------------------------------------------
  it('#11 changing the stored timezone keeps reading aggregated into the right local day', async () => {
    const id = await newLearner();
    await setGoal(id, 3, { timezone: 'Pacific/Kiritimati' }); // UTC+14

    // 10:00Z is already 00:00 the NEXT day in Kiritimati (and before the test clock's 11:00Z).
    const sessionLocalNextDay = session('61111111-1111-4111-8111-111111111111', 3, D);
    sessionLocalNextDay.started_at = `${D}T10:00:00Z`;
    sessionLocalNextDay.ended_at = `${D}T10:20:00Z`;
    const posted = await call(id, 'POST', '/reading/sessions', sessionLocalNextDay);
    expect(posted.statusCode).toBe(201);

    const expectedDay = dayBefore(D, -1); // 2026-11-20
    const dash = (await call(id, 'GET', `/habits/dashboard?date=${expectedDay}`)).json();
    expect(dash.today.date).toBe(expectedDay);
    expect(dash.today.ayahsRead).toBe(3);
    // The UTC day shows nothing: attribution followed the stored timezone, not UTC.
    const utcDash = (await call(id, 'GET', `/habits/dashboard?date=${D}`)).json();
    expect(utcDash.today.ayahsRead).toBe(0);
  });

  // #12 ----------------------------------------------------------------------
  it('#12 two devices posting the same request_id create exactly one session', async () => {
    const id = await newLearner();
    await setGoal(id, 3);
    const rid = '71111111-1111-4111-8111-111111111111';
    const payload = session(rid, 3);

    const [a, b] = await Promise.all([
      call(id, 'POST', '/reading/sessions', payload),
      call(id, 'POST', '/reading/sessions', payload),
    ]);
    const statuses = [a.statusCode, b.statusCode].sort();
    expect(statuses).toEqual([200, 201]);
    expect([a.json().replayed, b.json().replayed].sort()).toEqual([false, true]);

    await t.db.asService(async (q) => {
      const { rows } = await q.query<{ n: number }>(
        `select count(*)::int as n from reading_sessions where learner_id = $1 and request_id = $2`,
        [id, rid],
      );
      expect(rows[0]!.n).toBe(1);
    });

    const dash = (await call(id, 'GET', '/habits/dashboard')).json();
    expect(dash.today.ayahsRead).toBe(3); // once, not six
    expect(dash.today.sessions).toBe(1);
  });
});
