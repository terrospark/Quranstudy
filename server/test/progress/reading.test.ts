import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { QuranMeta } from '../../src/progress/quranMeta.js';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';

const range = (c: number, n: number) => Array.from({ length: n }, (_, i) => `${c}:${i + 1}`);
const fakeMeta: QuranMeta = {
  verseCounts: async () => [7, 286, 200],
  pageKeys: async (p) => (p === 1 ? range(1, 7) : range(2, 5)),
  pageOf: async (k) => (k.startsWith('1:') ? 1 : 2),
  juzOf: async () => 1,
  juzKeys: async () => [],
  letterCounts: async (c) => (c === 1 ? [19, 17, 12, 11, 19, 18, 43] : []),
};

describe.skipIf(!TEST_DATABASE_URL)('reading stats and time (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let noMeta: FastifyInstance;
  const clock = new Date('2026-11-07T11:00:00Z');
  const D1 = '2026-11-07';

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
    ({ app } = await buildUserDataApp(t.db, { now: () => clock, meta: fakeMeta }));
    ({ app: noMeta } = await buildUserDataApp(t.db, { now: () => clock, meta: null }));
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
    await noMeta?.close();
    await t?.drop();
  });

  const call = (
    id: string,
    method: 'GET' | 'PUT' | 'POST',
    url: string,
    payload?: object,
    user = USER_A,
    a = app,
  ) =>
    a.inject({
      method,
      url: `/v1/learners/${id}${url}`,
      headers: auth(user),
      ...(payload ? { payload } : {}),
    });

  it('starts at zero', async () => {
    const id = await newLearner();
    const res = await call(id, 'GET', '/reading/stats');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ayat_read: 0, points: 0, seconds: 0, chapters: [] });
  });

  it('counts distinct ayat read, points at 10 per letter, and per-surah reads', async () => {
    const id = await newLearner();
    expect((await call(id, 'PUT', '/daily-portion', { unit: 'ayahs', amount: 5 })).statusCode).toBe(
      200,
    );
    for (const k of ['1:1', '1:2', '1:2']) {
      expect(
        (await call(id, 'POST', '/daily-portion/done', { verse_key: k, date: D1 })).statusCode,
      ).toBe(200);
    }
    const res = await call(id, 'GET', '/reading/stats');
    expect(res.json()).toEqual({
      ayat_read: 2,
      points: 360,
      seconds: 0,
      chapters: [{ chapter: 1, read: 2, last_verse: 2, last_date: D1 }],
    });
  });

  it('adds reading time per day and sums it', async () => {
    const id = await newLearner();
    const a = await call(id, 'POST', '/reading/time', { seconds: 90, date: D1 });
    expect(a.statusCode).toBe(200);
    expect(a.json()).toEqual({ date: D1, seconds: 90 });
    const b = await call(id, 'POST', '/reading/time', { seconds: 90, date: D1 });
    expect(b.json().seconds).toBe(180);
    expect((await call(id, 'GET', '/reading/stats')).json().seconds).toBe(180);
  });

  it('reads the stats and the profile in four trips to the database each', async () => {
    const id = await newLearner();
    const trips = async (run: () => Promise<{ statusCode: number }>) => {
      const sent: string[] = [];
      const real = pg.Client.prototype.query;
      const spy = vi.spyOn(pg.Client.prototype, 'query').mockImplementation(function (
        this: pg.Client,
        ...args: unknown[]
      ) {
        const first = args[0] as string | { text: string };
        sent.push(typeof first === 'string' ? first : first.text);
        return (real as (...a: unknown[]) => unknown).apply(this, args);
      } as never);
      const res = await run();
      spy.mockRestore();
      expect(res.statusCode).toBe(200);
      return sent.length;
    };
    // The child-device check, open as the caller, the reads together, commit.
    expect(await trips(() => call(id, 'GET', '/reading/stats'))).toBe(4);
    expect(
      await trips(() => app.inject({ method: 'GET', url: '/v1/me', headers: auth(USER_A) })),
    ).toBe(4);
  });

  it('rejects out-of-range seconds', async () => {
    const id = await newLearner();
    expect((await call(id, 'POST', '/reading/time', { seconds: 0 })).statusCode).toBe(400);
    expect((await call(id, 'POST', '/reading/time', { seconds: 3601 })).statusCode).toBe(400);
  });

  it('counts the letters of several surahs concurrently, outside the database transaction', async () => {
    const id = await newLearner();
    await t.db.asService(async (q) => {
      for (const k of ['1:1', '2:1', '3:1']) {
        await q.query(
          'insert into daily_portion_ayah_done (learner_id, local_date, verse_key) values ($1, $2, $3)',
          [id, D1, k],
        );
      }
    });
    let inFlight = 0;
    let peak = 0;
    const slow: QuranMeta = {
      ...fakeMeta,
      letterCounts: async () => {
        inFlight++;
        peak = Math.max(peak, inFlight);
        await new Promise((r) => setTimeout(r, 30));
        inFlight--;
        return [10];
      },
    };
    const { app: slowApp } = await buildUserDataApp(t.db, { now: () => clock, meta: slow });
    try {
      const res = await call(id, 'GET', '/reading/stats', undefined, USER_A, slowApp);
      expect(res.json().points).toBe(300);
      expect(peak).toBeGreaterThan(1);
    } finally {
      await slowApp.close();
    }
  });

  it('returns null points when the content API is not configured', async () => {
    const id = await newLearner();
    const res = await call(id, 'GET', '/reading/stats', undefined, USER_A, noMeta);
    expect(res.statusCode).toBe(200);
    expect(res.json().points).toBeNull();
  });

  it("another user cannot read or log this learner's reading", async () => {
    const id = await newLearner();
    expect((await call(id, 'GET', '/reading/stats', undefined, USER_B)).statusCode).toBe(404);
    expect((await call(id, 'POST', '/reading/time', { seconds: 10 }, USER_B)).statusCode).toBe(404);
  });
});
