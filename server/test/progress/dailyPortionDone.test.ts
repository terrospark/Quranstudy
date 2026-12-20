import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import pg from 'pg';
import type { FastifyInstance } from 'fastify';
import type { QuranMeta } from '../../src/progress/quranMeta.js';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';

const range = (c: number, n: number) => Array.from({ length: n }, (_, i) => `${c}:${i + 1}`);
const PAGES: Record<number, string[]> = { 1: range(1, 7), 2: range(2, 5) };
let broken = false;
const fakeMeta: QuranMeta = {
  letterCounts: async () => [],
  verseCounts: async () => {
    if (broken) throw new Error('upstream down');
    return [7, 286, 200];
  },
  pageKeys: async (p) => PAGES[p] ?? [],
  pageOf: async (k) => (k.startsWith('1:') ? 1 : 2),
  juzOf: async () => 1,
  juzKeys: async () => [],
};

describe.skipIf(!TEST_DATABASE_URL)('daily portion and per-ayah done (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  const clock = new Date('2026-11-07T11:00:00Z');
  const D1 = '2026-11-07';
  const D2 = '2026-11-08';
  const D3 = '2026-11-09';

  let current: string | null = null;
  async function newLearner(user = USER_A) {
    // One self profile per account: replace the previous test's learner.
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
    method: 'GET' | 'PUT' | 'POST',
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

  async function withDailyPortion(unit: 'ayahs' | 'pages', amount: number) {
    const id = await newLearner();
    expect((await call(id, 'PUT', '/daily-portion', { unit, amount })).statusCode).toBe(200);
    return id;
  }
  const done = (id: string, key: string, date = D1) =>
    call(id, 'POST', '/daily-portion/done', { verse_key: key, date });

  it('reading the daily portion costs four trips to the database once the streak is stored', async () => {
    const id = await withDailyPortion('ayahs', 5);
    await done(id, '1:1');
    await call(id, 'GET', `/daily-portion?date=${D1}`);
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
    const res = await call(id, 'GET', `/daily-portion?date=${D1}`);
    spy.mockRestore();
    expect(res.json().portion.done).toEqual(['1:1']);
    // The child-device check (one read, no transaction), then: open as the caller, one read, commit.
    expect(sent).toHaveLength(4);
    expect(sent[0]).toMatch(/from child_devices/);
    expect(sent[1]).toMatch(/^begin; select set_config/);
  });

  it("daily portion with ayahs unit returns today's portion from position", async () => {
    const id = await withDailyPortion('ayahs', 5);
    const res = await call(id, 'GET', `/daily-portion?date=${D1}`);
    expect(res.json().portion).toEqual({
      from: '1:1',
      to: '1:5',
      keys: ['1:1', '1:2', '1:3', '1:4', '1:5'],
      total: 5,
      done: [],
      remaining: 5,
    });
  });

  it('done is idempotent and updates amount_done', async () => {
    const id = await withDailyPortion('ayahs', 5);
    await done(id, '1:1');
    const res = await done(id, '1:1');
    expect(res.statusCode).toBe(200);
    expect(res.json().portion.done).toEqual(['1:1']);
    expect(res.json().today.amount_done).toBe(1);
  });

  it('rejects keys outside the portion', async () => {
    const id = await withDailyPortion('ayahs', 5);
    expect((await done(id, '2:1')).statusCode).toBe(400);
    expect((await done(id, '01:002')).statusCode).toBe(200);
  });

  it('completing the portion completes the day and advances position', async () => {
    const id = await withDailyPortion('ayahs', 5);
    let res;
    for (const k of ['1:1', '1:2', '1:3', '1:4', '1:5']) res = await done(id, k);
    expect(res!.json().today.completed).toBe(true);
    expect(res!.json().streak.current).toBe(1);
    // The finished day keeps its portion.
    expect((await call(id, 'GET', `/daily-portion?date=${D1}`)).json().portion.to).toBe('1:5');
    const next = (await call(id, 'GET', `/daily-portion?date=${D2}`)).json().portion;
    expect(next.from).toBe('1:6');
    expect(next.to).toBe('2:3');
  });

  it('a day completed via /daily-portion/log still advances once when every ayah is tapped', async () => {
    const id = await withDailyPortion('ayahs', 5);
    const log = await call(id, 'POST', '/daily-portion/log', { amount: 5, date: D1 });
    expect(log.json().today.completed).toBe(true);
    let res;
    for (const k of ['1:1', '1:2', '1:3', '1:4', '1:5']) res = await done(id, k);
    expect(res!.json().today.completed).toBe(true);
    expect(res!.json().settings.position).toBe('1:6');
    // Re-tapping a finished day does not advance again.
    expect((await done(id, '1:5')).json().settings.position).toBe('1:6');
    expect((await call(id, 'GET', `/daily-portion?date=${D2}`)).json().portion.from).toBe('1:6');
  });

  it('concurrent last taps still complete the day and advance position', async () => {
    const id = await withDailyPortion('ayahs', 5);
    // Repeat the race over three days to make a lost update likely without the lock.
    const days: [string, string[], string][] = [
      [D1, ['1:1', '1:2', '1:3', '1:4', '1:5'], '1:6'],
      [D2, ['1:6', '1:7', '2:1', '2:2', '2:3'], '2:4'],
      [D3, ['2:4', '2:5', '2:6', '2:7', '2:8'], '2:9'],
    ];
    for (const [date, keys, next] of days) {
      const first = await done(id, keys[0]!, date);
      expect(first.json().portion.keys).toEqual(keys);
      const rest = await Promise.all(keys.slice(1).map((k) => done(id, k, date)));
      for (const r of rest) expect(r.statusCode).toBe(200);
      const res = await call(id, 'GET', `/daily-portion?date=${date}`);
      expect(res.json().today.completed).toBe(true);
      expect(res.json().settings.position).toBe(next);
    }
  });

  it('unfinished portion carries over', async () => {
    const id = await withDailyPortion('ayahs', 5);
    for (const k of ['1:1', '1:2', '1:3', '1:4', '1:5']) await done(id, k);
    await done(id, '1:6', D2);
    const p = (await call(id, 'GET', `/daily-portion?date=${D3}`)).json().portion;
    expect(p.from).toBe('1:6');
    expect(p.done).toEqual([]);
  });

  it("a key from yesterday's finished portion is rejected today", async () => {
    const id = await withDailyPortion('ayahs', 5);
    for (const k of ['1:1', '1:2', '1:3', '1:4', '1:5']) await done(id, k);
    expect((await done(id, '1:1', D2)).statusCode).toBe(400);
  });

  it('pages unit', async () => {
    const id = await withDailyPortion('pages', 1);
    const res = await call(id, 'GET', `/daily-portion?date=${D1}`);
    expect(res.json().portion.total).toBe(7);
    let last;
    for (const k of PAGES[1]!) last = await done(id, k);
    expect(last!.json().today.amount_done).toBe(1);
    expect(last!.json().today.completed).toBe(true);
    expect((await call(id, 'GET', `/daily-portion?date=${D2}`)).json().portion.from).toBe('2:1');
  });

  it('pages unit advances when the saved position is mid-page', async () => {
    // An ayah daily portion leaves the position at 1:4, part-way through page 1.
    const id = await withDailyPortion('ayahs', 3);
    for (const k of ['1:1', '1:2', '1:3']) await done(id, k);
    expect((await call(id, 'GET', `/daily-portion?date=${D1}`)).json().settings.position).toBe(
      '1:4',
    );
    // Switching to pages keeps the position; today's portion is the whole of page 1.
    await call(id, 'PUT', '/daily-portion', { unit: 'pages', amount: 1 });
    const day2 = (await call(id, 'GET', `/daily-portion?date=${D2}`)).json().portion;
    expect(day2.from).toBe('1:1');
    let last;
    for (const k of PAGES[1]!) last = await done(id, k, D2);
    expect(last!.json().today.completed).toBe(true);
    expect(last!.json().settings.position).toBe('2:1');
    expect((await call(id, 'GET', `/daily-portion?date=${D3}`)).json().portion.from).toBe('2:1');
  });

  it('PUT without start_position keeps position and start_position', async () => {
    const id = await newLearner();
    await call(id, 'PUT', '/daily-portion', { unit: 'ayahs', amount: 5, start_position: '1:1' });
    for (const k of ['1:1', '1:2', '1:3', '1:4', '1:5']) await done(id, k);
    const res = await call(id, 'PUT', '/daily-portion', {
      unit: 'ayahs',
      amount: 3,
      reminder_time: '06:00',
    });
    expect(res.json().settings.start_position).toBe('1:1');
    expect(res.json().settings.position).toBe('1:6');
    const p = (await call(id, 'GET', `/daily-portion?date=${D2}`)).json().portion;
    expect(p.keys).toEqual(['1:6', '1:7', '2:1']);
  });

  it('PUT with a different start_position resets the reading position', async () => {
    const id = await newLearner();
    await call(id, 'PUT', '/daily-portion', { unit: 'ayahs', amount: 5, start_position: '1:1' });
    for (const k of ['1:1', '1:2', '1:3', '1:4', '1:5']) await done(id, k);
    const same = await call(id, 'PUT', '/daily-portion', {
      unit: 'ayahs',
      amount: 5,
      start_position: '1:1',
    });
    expect(same.json().settings.position).toBe('1:6');
    await call(id, 'PUT', '/daily-portion', { unit: 'ayahs', amount: 2, start_position: 'p:2' });
    const p = (await call(id, 'GET', `/daily-portion?date=${D2}`)).json().portion;
    expect(p.keys).toEqual(['2:1', '2:2']);
  });

  it('content unavailable', async () => {
    const id = await withDailyPortion('ayahs', 5);
    broken = true;
    try {
      const res = await call(id, 'GET', `/daily-portion?date=${D1}`);
      expect(res.statusCode).toBe(200);
      expect(res.json().portion).toBeNull();
      expect(res.json().portion_error).toBe('content_unavailable');
      expect((await done(id, '1:1')).statusCode).toBe(503);
    } finally {
      broken = false;
    }
  });

  it('other users get 404', async () => {
    const id = await withDailyPortion('ayahs', 5);
    expect((await call(id, 'GET', '/daily-portion', undefined, USER_B)).statusCode).toBe(404);
    expect(
      (await call(id, 'POST', '/daily-portion/done', { verse_key: '1:1' }, USER_B)).statusCode,
    ).toBe(404);
  });
});
