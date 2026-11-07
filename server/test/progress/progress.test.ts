import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';

describe.skipIf(!TEST_DATABASE_URL)('wird, streaks and memorization (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let learnerId: string;
  // 2026-11-07 12:00 in Lagos (UTC+1)
  const clock = new Date('2026-11-07T11:00:00Z');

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
    const res = await app.inject({
      method: 'POST',
      url: '/v1/learners',
      headers: auth(USER_A),
      payload: {
        kind: 'self',
        nickname: 'Hafiz in training',
        age_band: '18_plus',
        level: 'memorizing',
        goal: 'memorize',
      },
    });
    learnerId = res.json().learner.id;
  });
  afterAll(async () => {
    await app?.close();
    await t?.drop();
  });

  const call = (method: 'GET' | 'PUT' | 'POST', url: string, payload?: object, user = USER_A) =>
    app.inject({
      method,
      url: `/v1/learners/${learnerId}${url}`,
      headers: auth(user),
      ...(payload ? { payload } : {}),
    });

  it('requires a wird before logging', async () => {
    expect((await call('POST', '/wird/log', { amount: 5 })).statusCode).toBe(409);
  });

  it('saves wird settings', async () => {
    const res = await call('PUT', '/wird', {
      unit: 'ayahs',
      amount: 10,
      reminder_time: '05:30',
      timezone: 'Africa/Lagos',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().settings).toMatchObject({
      unit: 'ayahs',
      amount: 10,
      reminder_time: '05:30',
    });
    expect(
      (await call('PUT', '/wird', { unit: 'ayahs', amount: 10, timezone: 'Mars/Base' })).statusCode,
    ).toBe(400);
  });

  it('logs progress, completes the day and builds a forgiving streak', async () => {
    let res = await call('POST', '/wird/log', { date: '2026-11-05', amount: 10 });
    expect(res.json().today).toMatchObject({ amount_done: 10, completed: true });
    // 2026-11-06 missed (forgiven)
    res = await call('POST', '/wird/log', { date: '2026-11-07', amount: 4 });
    expect(res.json().today).toMatchObject({ amount_done: 4, completed: false });
    res = await call('POST', '/wird/log', { date: '2026-11-07', amount: 6 });
    expect(res.json().today).toMatchObject({ amount_done: 10, completed: true });
    expect(res.json().streak).toMatchObject({ current: 2, graceUsedOn: '2026-11-06' });

    const wird = (await call('GET', '/wird?date=2026-11-07')).json();
    expect(wird.today.completed).toBe(true);
    expect(wird.streak.current).toBe(2);

    const hist = (await call('GET', '/wird/history?from=2026-11-01&to=2026-11-07')).json();
    expect(hist.days.map((d: { date: string }) => d.date)).toEqual(['2026-11-05', '2026-11-07']);
  });

  it('rejects dates far from today', async () => {
    expect((await call('POST', '/wird/log', { date: '2026-10-01', amount: 1 })).statusCode).toBe(
      400,
    );
  });

  it('marks ayahs and schedules memorized ones for review', async () => {
    const res = await call('POST', '/hifz', {
      status: 'memorized',
      date: '2026-11-07',
      items: [
        { verse_key: '112:1', juz: 30 },
        { verse_key: '112:2', juz: 30 },
      ],
    });
    expect(res.json().updated).toBe(2);
    await call('POST', '/hifz', {
      status: 'learning',
      date: '2026-11-07',
      items: [{ verse_key: '112:3', juz: 30 }],
    });
    const list = (await call('GET', '/hifz?chapter=112')).json().ayahs;
    expect(list).toHaveLength(3);

    expect((await call('GET', '/hifz/due?date=2026-11-07')).json().due).toHaveLength(0);
    const due = (await call('GET', '/hifz/due?date=2026-11-08')).json().due;
    expect(due.map((d: { verse_key: string }) => d.verse_key)).toEqual(['112:1', '112:2']);
  });

  it('reviews move the next date out', async () => {
    const res = await call('POST', '/hifz/112:1/review', { result: 'good', date: '2026-11-08' });
    expect(res.json()).toMatchObject({ box: 2, next_review_on: '2026-11-11' });
    const hard = await call('POST', '/hifz/112:3/review', { result: 'good', date: '2026-11-08' });
    expect(hard.statusCode).toBe(404); // only memorized ayahs are reviewed
  });

  it('reports when an ayah was last reviewed', async () => {
    const list = (await call('GET', '/hifz?chapter=112')).json().ayahs as {
      verse_key: string;
      last_reviewed_at: string | null;
    }[];
    const byKey = Object.fromEntries(list.map((a) => [a.verse_key, a.last_reviewed_at]));
    expect(byKey['112:1']).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(byKey['112:2']).toBeNull();
  });

  it('summarises progress by surah and juz', async () => {
    const s = (await call('GET', '/hifz/summary')).json();
    expect(s.chapters).toEqual([
      {
        chapter: 112,
        learning: 1,
        memorized: 2,
        last_reviewed_at: expect.stringMatching(/^\d{4}-/),
      },
    ]);
    expect(s.juzs).toEqual([{ juz: 30, learning: 1, memorized: 2 }]);
  });

  it('validates verse keys', async () => {
    const res = await call('POST', '/hifz', {
      status: 'learning',
      items: [{ verse_key: '115:1', juz: 30 }],
    });
    expect(res.statusCode).toBe(400);
  });

  it("another user cannot read or change this learner's progress", async () => {
    expect((await call('GET', '/wird', undefined, USER_B)).statusCode).toBe(404);
    expect((await call('GET', '/hifz/summary', undefined, USER_B)).statusCode).toBe(404);
    const res = await call(
      'POST',
      '/hifz',
      { status: 'new', items: [{ verse_key: '112:1', juz: 30 }] },
      USER_B,
    );
    expect(res.statusCode).toBe(404);
  });
});
