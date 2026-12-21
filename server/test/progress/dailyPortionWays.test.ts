import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { QuranMeta } from '../../src/progress/quranMeta.js';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A } from '../helpers/userDataApp.js';

const range = (c: number, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `${c}:${from + i}`);
const PAGES: Record<number, string[]> = {
  1: range(1, 1, 7),
  2: range(2, 1, 5),
  582: range(78, 1, 5),
};
// A tiny pretend Quran: juz 1 is 1:1-2:5, juz 2 is 2:6-2:10, juz 3 is 3:1-3:3, juz 30 is 78:1-78:3.
const JUZ: Record<number, string[]> = {
  1: [...range(1, 1, 7), ...range(2, 1, 5)],
  2: range(2, 6, 10),
  3: range(3, 1, 3),
  30: range(78, 1, 3),
};
const counts = Array.from({ length: 114 }, () => 10);
counts[0] = 7;
counts[1] = 286;
counts[2] = 200;
counts[77] = 40;
const fakeMeta: QuranMeta = {
  letterCounts: async () => [],
  verseCounts: async () => counts,
  pageKeys: async (p) => PAGES[p] ?? [],
  pageOf: async (k) => (k.startsWith('1:') ? 1 : k.startsWith('78:') ? 582 : 2),
  juzOf: async (k) => {
    for (const [j, keys] of Object.entries(JUZ)) if (keys.includes(k)) return Number(j);
    return Number(k.split(':')[0]) >= 78 ? 30 : 1;
  },
  juzKeys: async (j) => JUZ[j] ?? [],
};

describe.skipIf(!TEST_DATABASE_URL)('daily portion ways (Postgres + RLS)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  const clock = new Date('2026-11-07T11:00:00Z');
  const D1 = '2026-11-07';
  const D2 = '2026-11-08';
  const REQ = '3f1c1b0e-6a0b-4d6e-9f55-3c2d1a0b9e01';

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
    ({ app } = await buildUserDataApp(t.db, { now: () => clock, meta: fakeMeta }));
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

  const call = (id: string, method: 'GET' | 'PUT' | 'POST', url: string, payload?: object) =>
    app.inject({
      method,
      url: `/v1/learners/${id}${url}`,
      headers: auth(USER_A),
      ...(payload ? { payload } : {}),
    });
  const put = (id: string, body: object) => call(id, 'PUT', '/daily-portion', body);
  const get = async (id: string, date = D1) =>
    (await call(id, 'GET', `/daily-portion?date=${date}`)).json();
  const tick = (id: string, body: object) =>
    call(id, 'POST', '/daily-portion/done', { date: D1, ...body });
  async function sql<T = Record<string, unknown>>(text: string, params: unknown[] = []) {
    const c = new pg.Client({ connectionString: t.url });
    await c.connect();
    try {
      return (await c.query(text, params)).rows as T[];
    } finally {
      await c.end();
    }
  }
  const status = async (id: string, key: string) =>
    (
      await sql<{ status: string }>(
        'select status from ayah_progress where learner_id = $1 and verse_key = $2',
        [id, key],
      )
    )[0]?.status;
  const hifzAyat = async (id: string) =>
    Number(
      (
        await sql<{ n: string }>(
          'select coalesce(sum(ayat), 0) as n from hifz_days where learner_id = $1',
          [id],
        )
      )[0]!.n,
    );

  const memorizeAyahs = { ways: 'memorize', memorize_unit: 'ayahs', memorize_amount: 3 };
  const either = {
    unit: 'ayahs',
    amount: 2,
    ways: 'either',
    memorize_unit: 'ayahs',
    memorize_amount: 3,
    memorize_start_position: '1:1',
  };

  describe('juz reading', () => {
    it('starting mid-juz gives the whole juz', async () => {
      const id = await newLearner();
      expect((await put(id, { unit: 'juz', amount: 1, start_position: '2:3' })).statusCode).toBe(
        200,
      );
      const v = await get(id);
      expect(v.portion).toEqual({
        from: '1:1',
        to: '2:5',
        keys: JUZ[1],
        total: 12,
        done: [],
        remaining: 12,
      });
    });

    it('wraps from juz 30 to juz 1', async () => {
      const id = await newLearner();
      await put(id, { unit: 'juz', amount: 2, start_position: '78:1' });
      const v = await get(id);
      expect(v.portion.keys).toEqual([...JUZ[30]!, ...JUZ[1]!]);
      expect(v.portion.from).toBe('78:1');
      expect(v.portion.to).toBe('2:5');
    });

    it('amount 2 covers two whole juz and counts juz as the amount done', async () => {
      const id = await newLearner();
      await put(id, { unit: 'juz', amount: 2, start_position: '1:1' });
      expect((await get(id)).portion.total).toBe(17);
      const res = await tick(id, { verse_keys: JUZ[1] });
      expect(res.statusCode).toBe(200);
      expect(res.json().today.amount_done).toBe(1);
      expect(res.json().today.completed).toBe(false);
      const last = await tick(id, { verse_keys: JUZ[2] });
      expect(last.json().today.amount_done).toBe(2);
      expect(last.json().today.completed).toBe(true);
    });

    it('moves the position to the next juz once the portion is finished', async () => {
      const id = await newLearner();
      await put(id, { unit: 'juz', amount: 1, start_position: '1:1' });
      await tick(id, { verse_keys: JUZ[1] });
      const next = await get(id, D2);
      expect(next.portion.keys).toEqual(JUZ[2]);
    });

    it('rejects a juz amount above 30', async () => {
      const id = await newLearner();
      expect((await put(id, { unit: 'juz', amount: 31 })).statusCode).toBe(400);
      expect((await put(id, { unit: 'juz', amount: 30 })).statusCode).toBe(200);
    });
  });

  describe('settings', () => {
    it('refuses memorize ways without a memorize unit and amount', async () => {
      const id = await newLearner();
      expect((await put(id, { unit: 'ayahs', amount: 5, ways: 'memorize' })).statusCode).toBe(400);
      expect((await put(id, { unit: 'ayahs', amount: 5, ways: 'either' })).statusCode).toBe(400);
      expect(
        (await put(id, { unit: 'ayahs', amount: 5, ways: 'either', memorize_unit: 'ayahs' }))
          .statusCode,
      ).toBe(400);
    });

    it('limits memorize amounts: ayahs 50, pages 10', async () => {
      const id = await newLearner();
      const base = { unit: 'ayahs', amount: 5, ways: 'memorize' };
      expect(
        (await put(id, { ...base, memorize_unit: 'ayahs', memorize_amount: 51 })).statusCode,
      ).toBe(400);
      expect(
        (await put(id, { ...base, memorize_unit: 'pages', memorize_amount: 11 })).statusCode,
      ).toBe(400);
      expect(
        (await put(id, { ...base, memorize_unit: 'pages', memorize_amount: 10 })).statusCode,
      ).toBe(200);
    });

    it('keeps stored values for fields that are not sent', async () => {
      const id = await newLearner();
      await put(id, { ...either, unit: 'pages', amount: 2, reminder_time: '06:30' });
      const res = await put(id, { memorize_amount: 4 });
      expect(res.statusCode).toBe(200);
      expect(res.json().settings).toMatchObject({
        unit: 'pages',
        amount: 2,
        reminder_time: '06:30',
        ways: 'either',
        memorize_unit: 'ayahs',
        memorize_amount: 4,
        memorize_start_position: '1:1',
      });
    });

    it('needs a unit and amount for the first save of a reading Learner', async () => {
      const id = await newLearner();
      expect((await put(id, { ways: 'read' })).statusCode).toBe(400);
    });

    it('lets a memorize-only Learner skip the reading unit, and starts at 78:1', async () => {
      const id = await newLearner();
      const res = await put(id, memorizeAyahs);
      expect(res.statusCode).toBe(200);
      expect(res.json().settings.memorize_start_position).toBe('78:1');
      const v = await get(id);
      expect(v.portion).toBeNull();
      expect(v.memorize.from).toBe('78:1');
      expect(v.memorize.keys).toEqual(['78:1', '78:2', '78:3']);
    });

    it('a changed memorize_start_position resets memorize_position', async () => {
      const id = await newLearner();
      await put(id, either);
      await tick(id, { way: 'memorize', verse_keys: ['1:1', '1:2', '1:3'] });
      expect((await get(id, D2)).settings.memorize_position).toBe('1:4');
      await put(id, { memorize_start_position: '1:1' });
      expect((await get(id, D2)).settings.memorize_position).toBe('1:4');
      await put(id, { memorize_start_position: '2:1' });
      const v = await get(id, D2);
      expect(v.settings.memorize_position).toBeNull();
      expect(v.memorize.from).toBe('2:1');
    });
  });

  describe('GET shape', () => {
    it('a read Learner keeps every field it has today, and memorize is null', async () => {
      const id = await newLearner();
      await put(id, { unit: 'ayahs', amount: 2 });
      const v = await get(id);
      expect(Object.keys(v).sort()).toEqual(['memorize', 'portion', 'settings', 'streak', 'today']);
      expect(v.settings).toMatchObject({
        unit: 'ayahs',
        amount: 2,
        reminder_time: null,
        start_position: null,
        position: null,
        ways: 'read',
        memorize_unit: null,
        memorize_amount: null,
        memorize_start_position: null,
        include_adhkar: false,
      });
      expect(v.today).toEqual({
        date: D1,
        amount_done: 0,
        completed: false,
        completed_by: null,
        memorize_done: 0,
        adhkar_morning: false,
        adhkar_evening: false,
      });
      expect(v.memorize).toBeNull();
      expect(v.portion.keys).toEqual(['1:1', '1:2']);
    });

    it('a memorize Learner has no reading portion', async () => {
      const id = await newLearner();
      await put(id, { ...memorizeAyahs, memorize_start_position: '1:1' });
      const v = await get(id);
      expect(v.portion).toBeNull();
      expect(v.memorize).toEqual({
        from: '1:1',
        to: '1:3',
        keys: ['1:1', '1:2', '1:3'],
        total: 3,
        done: [],
        remaining: 3,
      });
    });

    it('an either Learner has both slices', async () => {
      const id = await newLearner();
      await put(id, either);
      const v = await get(id);
      expect(v.portion.keys).toEqual(['1:1', '1:2']);
      expect(v.memorize.keys).toEqual(['1:1', '1:2', '1:3']);
      await tick(id, { way: 'memorize', verse_key: '1:1' });
      await tick(id, { verse_key: '1:2' });
      const w = await get(id);
      expect(w.memorize.done).toEqual(['1:1']);
      expect(w.portion.done).toEqual(['1:2']);
      expect(w.today.memorize_done).toBe(1);
      expect(w.today.amount_done).toBe(1);
    });
  });

  describe('done', () => {
    it('accepts many verse_keys at once, and still the old single verse_key', async () => {
      const id = await newLearner();
      await put(id, { unit: 'ayahs', amount: 4 });
      const bulk = await tick(id, { verse_keys: ['1:1', '1:2'] });
      expect(bulk.statusCode).toBe(200);
      expect(bulk.json().portion.done).toEqual(['1:1', '1:2']);
      expect((await tick(id, { verse_key: '1:3' })).json().portion.done).toEqual([
        '1:1',
        '1:2',
        '1:3',
      ]);
      expect(bulk.json().new_badges).toEqual([]);
    });

    it('repeated keys and repeated taps count once', async () => {
      const id = await newLearner();
      await put(id, { unit: 'ayahs', amount: 4 });
      const res = await tick(id, { verse_keys: ['1:1', '1:1', '01:001'] });
      expect(res.json().today.amount_done).toBe(1);
      expect((await tick(id, { verse_keys: ['1:1'] })).json().today.amount_done).toBe(1);
    });

    it('needs exactly one of verse_key / verse_keys, at most 300', async () => {
      const id = await newLearner();
      await put(id, { unit: 'ayahs', amount: 4 });
      expect((await tick(id, {})).statusCode).toBe(400);
      expect((await tick(id, { verse_key: '1:1', verse_keys: ['1:2'] })).statusCode).toBe(400);
      expect((await tick(id, { verse_keys: [] })).statusCode).toBe(400);
      expect(
        (await tick(id, { verse_keys: range(2, 1, 100).concat(range(3, 1, 201)) })).statusCode,
      ).toBe(400);
      expect((await tick(id, { verse_key: '1:1', way: 'dance' })).statusCode).toBe(400);
    });

    it('one key outside the slice rejects the whole request and writes nothing', async () => {
      const id = await newLearner();
      await put(id, { unit: 'ayahs', amount: 4 });
      expect((await tick(id, { verse_keys: ['1:1', '2:1'] })).statusCode).toBe(400);
      expect((await get(id)).portion.done).toEqual([]);
    });

    it('rejects a way that is not enabled', async () => {
      const id = await newLearner();
      await put(id, { unit: 'ayahs', amount: 4 });
      expect((await tick(id, { way: 'memorize', verse_key: '1:1' })).statusCode).toBe(400);
      const m = await newLearner();
      await put(m, { ...memorizeAyahs, memorize_start_position: '1:1' });
      expect((await tick(m, { verse_key: '1:1' })).statusCode).toBe(400);
      expect((await tick(m, { way: 'read', verse_key: '1:1' })).statusCode).toBe(400);
    });

    it('a key must belong to that way’s own slice', async () => {
      const id = await newLearner();
      await put(id, either); // read 1:1-1:2, memorize 1:1-1:3
      expect((await tick(id, { verse_key: '1:3' })).statusCode).toBe(400);
      expect((await tick(id, { way: 'memorize', verse_key: '1:3' })).statusCode).toBe(200);
    });

    it('is idempotent on request_id', async () => {
      const id = await newLearner();
      await put(id, { ...memorizeAyahs, memorize_start_position: '1:1' });
      const a = await tick(id, {
        way: 'memorize',
        verse_keys: ['1:1', '1:2', '1:3'],
        request_id: REQ,
      });
      const b = await tick(id, {
        way: 'memorize',
        verse_keys: ['1:1', '1:2', '1:3'],
        request_id: REQ,
      });
      expect(b.json()).toEqual(a.json());
      expect(await hifzAyat(id)).toBe(3);
    });
  });

  describe('memorizing', () => {
    it('sets a new or absent ayah to learning and counts it in hifz_days once', async () => {
      const id = await newLearner();
      await put(id, { ...memorizeAyahs, memorize_start_position: '1:1' });
      await tick(id, { way: 'memorize', verse_keys: ['1:1', '1:2'] });
      expect(await status(id, '1:1')).toBe('learning');
      expect(await status(id, '1:2')).toBe('learning');
      expect(await hifzAyat(id)).toBe(2);
      await tick(id, { way: 'memorize', verse_keys: ['1:1', '1:2', '1:3'] });
      expect(await hifzAyat(id)).toBe(3);
      await tick(id, { way: 'memorize', verse_keys: ['1:3'] });
      expect(await hifzAyat(id)).toBe(3);
    });

    it('uses the real juz and chapter of the ayah', async () => {
      const id = await newLearner();
      await put(id, memorizeAyahs); // 78:1-78:3, juz 30
      await tick(id, { way: 'memorize', verse_keys: ['78:1', '78:2', '78:3'] });
      const rows = await sql<{ chapter: number; juz: number }>(
        'select chapter, juz from ayah_progress where learner_id = $1',
        [id],
      );
      expect(rows).toHaveLength(3);
      expect(rows.every((r) => r.chapter === 78 && r.juz === 30)).toBe(true);
    });

    it('never lowers an ayah that is already memorized', async () => {
      const id = await newLearner();
      await put(id, { ...memorizeAyahs, memorize_start_position: '1:1' });
      const set = await call(id, 'POST', '/hifz', {
        status: 'memorized',
        date: D1,
        items: [{ verse_key: '1:1', juz: 1 }],
      });
      expect(set.statusCode).toBe(200);
      await tick(id, { way: 'memorize', verse_keys: ['1:1', '1:2'] });
      expect(await status(id, '1:1')).toBe('memorized');
      expect(await status(id, '1:2')).toBe('learning');
    });

    it('turns a new ayah into learning', async () => {
      const id = await newLearner();
      await put(id, { ...memorizeAyahs, memorize_start_position: '1:1' });
      await call(id, 'POST', '/hifz', {
        status: 'new',
        date: D1,
        items: [{ verse_key: '1:1', juz: 1 }],
      });
      expect(await status(id, '1:1')).toBe('new');
      await tick(id, { way: 'memorize', verse_key: '1:1' });
      expect(await status(id, '1:1')).toBe('learning');
    });

    it('reading ticks do not touch ayah_progress or hifz_days', async () => {
      const id = await newLearner();
      await put(id, { unit: 'ayahs', amount: 2 });
      await tick(id, { verse_keys: ['1:1', '1:2'] });
      expect(await status(id, '1:1')).toBeUndefined();
      expect(await hifzAyat(id)).toBe(0);
    });

    it('works by pages', async () => {
      const id = await newLearner();
      await put(id, {
        unit: 'ayahs',
        amount: 1,
        ways: 'memorize',
        memorize_unit: 'pages',
        memorize_amount: 1,
        memorize_start_position: '1:1',
      });
      const v = await get(id);
      expect(v.memorize.keys).toEqual(PAGES[1]);
      const res = await tick(id, { way: 'memorize', verse_keys: PAGES[1] });
      expect(res.json().today.memorize_done).toBe(1);
      expect(res.json().today.completed).toBe(true);
      expect(res.json().today.completed_by).toBe('memorize');
      expect((await get(id, D2)).memorize.keys).toEqual(PAGES[2]);
    });
  });

  describe('either', () => {
    it('the first way to finish completes the day, the second is extra', async () => {
      const id = await newLearner();
      await put(id, either); // read 1:1-1:2 (position -> 1:3), memorize 1:1-1:3
      const first = await tick(id, { verse_keys: ['1:1', '1:2'] });
      expect(first.json().today).toMatchObject({ completed: true, completed_by: 'read' });
      expect(first.json().streak.current).toBe(1);
      expect(first.json().settings.position).toBe('1:3');
      const second = await tick(id, { way: 'memorize', verse_keys: ['1:1', '1:2', '1:3'] });
      const j = second.json();
      expect(j.today).toMatchObject({ completed: true, completed_by: 'read', memorize_done: 3 });
      expect(j.streak.current).toBe(1);
      expect(j.settings.position).toBe('1:3');
      expect(j.settings.memorize_position).toBe('1:4');
      expect(
        (await sql('select 1 from streaks where learner_id = $1 and current_length = 1', [id]))
          .length,
      ).toBe(1);
    });

    it('memorizing first records memorize as the way', async () => {
      const id = await newLearner();
      await put(id, either);
      const first = await tick(id, { way: 'memorize', verse_keys: ['1:1', '1:2', '1:3'] });
      expect(first.json().today).toMatchObject({ completed: true, completed_by: 'memorize' });
      await tick(id, { verse_keys: ['1:1', '1:2'] });
      const v = await get(id);
      expect(v.today.completed_by).toBe('memorize');
      expect(v.streak.current).toBe(1);
    });

    it('a partly ticked way does not complete the day', async () => {
      const id = await newLearner();
      await put(id, either);
      await tick(id, { verse_key: '1:1' });
      await tick(id, { way: 'memorize', verse_keys: ['1:1', '1:2'] });
      const v = await get(id);
      expect(v.today.completed).toBe(false);
      expect(v.today.completed_by).toBeNull();
    });

    it('the day is anchored to the first tick of each way', async () => {
      const id = await newLearner();
      await put(id, either);
      await tick(id, { way: 'memorize', verse_keys: ['1:1', '1:2', '1:3'] });
      // memorize moved on; today's memorize slice is still the one ticked today
      expect((await get(id)).memorize.keys).toEqual(['1:1', '1:2', '1:3']);
      expect((await get(id, D2)).memorize.keys).toEqual(['1:4', '1:5', '1:6']);
    });
  });

  describe('history and log', () => {
    it('history carries completed_by', async () => {
      const id = await newLearner();
      await put(id, either);
      await tick(id, { way: 'memorize', verse_keys: ['1:1', '1:2', '1:3'] });
      const res = await call(id, 'GET', `/daily-portion/history?from=${D1}&to=${D1}`);
      expect(res.json().days).toEqual([
        { date: D1, amount_done: 0, completed: true, completed_by: 'memorize' },
      ]);
    });

    it('a day completed with /log is completed by reading', async () => {
      const id = await newLearner();
      await put(id, { unit: 'ayahs', amount: 2 });
      await call(id, 'POST', '/daily-portion/log', { date: D1, amount: 2 });
      expect((await get(id)).today).toMatchObject({ completed: true, completed_by: 'read' });
    });
  });

  describe('log after memorizing', () => {
    const log = (id: string, amount: number) =>
      call(id, 'POST', '/daily-portion/log', { date: D1, amount });

    it('a day finished by memorizing stays completed whatever /log does', async () => {
      const id = await newLearner();
      await put(id, either);
      await tick(id, { way: 'memorize', verse_keys: ['1:1', '1:2', '1:3'] });
      for (const amount of [1, -1, -1]) {
        const res = await log(id, amount);
        expect(res.json().today).toMatchObject({ completed: true, completed_by: 'memorize' });
        expect(res.json().streak.current).toBe(1);
      }
      expect((await get(id)).today).toMatchObject({ completed: true, completed_by: 'memorize' });
    });

    it('logging enough reading after memorizing keeps completed_by memorize', async () => {
      const id = await newLearner();
      await put(id, either);
      await tick(id, { way: 'memorize', verse_keys: ['1:1', '1:2', '1:3'] });
      const res = await log(id, 5);
      expect(res.json().today).toMatchObject({
        amount_done: 5,
        completed: true,
        completed_by: 'memorize',
      });
    });

    it('a day finished by reading can still be un-completed by an undo', async () => {
      const id = await newLearner();
      await put(id, either);
      await log(id, 2);
      expect((await get(id)).today).toMatchObject({ completed: true, completed_by: 'read' });
      const res = await log(id, -1);
      expect(res.json().today).toMatchObject({
        amount_done: 1,
        completed: false,
        completed_by: null,
      });
    });

    it('undoing reading leaves a day completed when memorizing also finished it', async () => {
      const id = await newLearner();
      await put(id, either); // read 1:1-1:2, memorize 1:1-1:3
      await log(id, 2);
      expect((await get(id)).today).toMatchObject({ completed: true, completed_by: 'read' });
      await tick(id, { way: 'memorize', verse_keys: ['1:1', '1:2', '1:3'] });
      const res = await log(id, -2);
      expect(res.json().today).toMatchObject({
        amount_done: 0,
        completed: true,
        completed_by: 'memorize',
      });
      expect(res.json().streak.current).toBe(1);
      expect((await get(id)).today).toMatchObject({ completed: true, completed_by: 'memorize' });
    });

    it('a partly memorized day does not hold up a reading undo', async () => {
      const id = await newLearner();
      await put(id, either);
      await log(id, 2);
      await tick(id, { way: 'memorize', verse_keys: ['1:1', '1:2'] });
      const res = await log(id, -1);
      expect(res.json().today).toMatchObject({ completed: false, completed_by: null });
    });

    it('logging twice without finishing the day keeps it open (no null completed)', async () => {
      const id = await newLearner();
      await put(id, { unit: 'ayahs', amount: 10 });
      expect((await log(id, 2)).statusCode).toBe(200);
      const res = await log(id, 3);
      expect(res.statusCode).toBe(200);
      expect(res.json().today).toMatchObject({
        amount_done: 5,
        completed: false,
        completed_by: null,
      });
    });

    it('a memorize-only Learner can log reading more than once a day', async () => {
      const id = await newLearner();
      await put(id, memorizeAyahs);
      await log(id, 1);
      const res = await log(id, 1);
      expect(res.statusCode).toBe(200);
      expect(res.json().today).toMatchObject({
        amount_done: 2,
        completed: false,
        completed_by: null,
      });
    });

    it('reading amounts never complete the day of a memorize-only Learner', async () => {
      const id = await newLearner();
      await put(id, memorizeAyahs);
      const res = await log(id, 50);
      expect(res.json().today).toMatchObject({ completed: false, completed_by: null });
      expect(res.json().streak.current).toBe(0);
    });
  });

  describe('memorize ticks are not reading', () => {
    it('a memorize-only Learner who ticks ayat shows 0 read in stats and profile', async () => {
      const id = await newLearner();
      await put(id, memorizeAyahs);
      await tick(id, { way: 'memorize', verse_keys: ['78:1', '78:2', '78:3'] });
      const stats = (await call(id, 'GET', '/reading/stats')).json();
      expect(JSON.stringify(stats)).not.toContain('78');
      expect(stats.chapters ?? []).toEqual([]);
      const profile = (await call(id, 'GET', '/profile')).json();
      expect(JSON.stringify(profile.reading ?? {})).not.toContain('"chapter":78');
    });

    it('reading ticks still show as read', async () => {
      const id = await newLearner();
      await put(id, either);
      await tick(id, { verse_keys: ['1:1', '1:2'] });
      await tick(id, { way: 'memorize', verse_keys: ['1:1', '1:2', '1:3'] });
      const stats = (await call(id, 'GET', '/reading/stats')).json();
      expect(JSON.stringify(stats)).toContain('"read":2');
    });

    it('the habit view counts only reading as ayat read, but a memorize tick is activity', async () => {
      const id = await newLearner();
      await put(id, memorizeAyahs);
      await tick(id, { way: 'memorize', verse_keys: ['78:1', '78:2', '78:3'] });
      const rows = await sql<{ n: string }>(
        `select count(*) as n from daily_portion_ayah_done where learner_id = $1 and way = 'read'`,
        [id],
      );
      expect(rows[0]!.n).toBe('0');
      const dash = (await call(id, 'GET', `/habits/dashboard?date=${D1}`)).json();
      expect(JSON.stringify(dash)).not.toContain('"ayahs_read":3');
    });
  });

  describe('juz of ayat ticked out of order', () => {
    it('stores the right juz whatever order the client sends', async () => {
      const id = await newLearner();
      await put(id, { ...memorizeAyahs, memorize_amount: 6, memorize_start_position: '2:3' });
      // 2:3-2:5 are juz 1, 2:6-2:8 are juz 2.
      await tick(id, { way: 'memorize', verse_keys: ['2:6', '2:3', '2:7', '2:4', '2:8', '2:5'] });
      const rows = await sql<{ verse_key: string; juz: number }>(
        'select verse_key, juz from ayah_progress where learner_id = $1',
        [id],
      );
      const juzOf = Object.fromEntries(rows.map((r) => [r.verse_key, r.juz]));
      expect(juzOf).toEqual({ '2:3': 1, '2:4': 1, '2:5': 1, '2:6': 2, '2:7': 2, '2:8': 2 });
    });
  });

  describe('migration', () => {
    it('backfills completed_by = read on days completed before it', async () => {
      const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
      await admin.connect();
      const name = `jariya_m_${Date.now()}`;
      await admin.query(`create database ${name}`);
      const url = new URL(TEST_DATABASE_URL!);
      url.pathname = `/${name}`;
      const c = new pg.Client({ connectionString: url.toString() });
      await c.connect();
      try {
        const dir = join(import.meta.dirname, '../../../supabase');
        await c.query(readFileSync(join(dir, 'tests/local/00_supabase_shim.sql'), 'utf8'));
        const files = readdirSync(join(dir, 'migrations')).sort();
        const last = files.findIndex((f) => f.includes('daily_portion_ways'));
        expect(last).toBeGreaterThan(0);
        for (const f of files.slice(0, last))
          await c.query(readFileSync(join(dir, 'migrations', f), 'utf8'));
        await c.query(`insert into auth.users (id, email) values ('${USER_A.id}', 'x@y.z')`);
        await c.query('begin');
        await c.query('set local session_replication_role = replica');
        await c.query(
          `insert into daily_portion_days (learner_id, local_date, amount_done, completed)
           values ('00000000-0000-0000-0000-0000000000a1', '2026-01-01', 5, true),
                  ('00000000-0000-0000-0000-0000000000a1', '2026-01-02', 1, false)`,
        );
        await c.query('commit');
        for (const f of files.slice(last))
          await c.query(readFileSync(join(dir, 'migrations', f), 'utf8'));
        const { rows } = await c.query(
          'select completed, completed_by, memorize_done from daily_portion_days order by local_date',
        );
        expect(rows).toEqual([
          { completed: true, completed_by: 'read', memorize_done: 0 },
          { completed: false, completed_by: null, memorize_done: 0 },
        ]);
      } finally {
        await c.end();
        await admin.query(`drop database if exists ${name} with (force)`);
        await admin.end();
      }
    }, 30_000);
  });
});
