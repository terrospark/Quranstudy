import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import type { QuranMeta } from '../../src/progress/quranMeta.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';

const fakeMeta: QuranMeta = {
  letterCounts: async () => [],
  verseCounts: async () => Array.from({ length: 114 }, (_, i) => (i + 1 >= 78 ? 5 : 10)),
  pageKeys: async () => [],
  pageOf: async () => 1,
  juzOf: async () => 1,
  juzKeys: async () => [],
};

describe.skipIf(!TEST_DATABASE_URL)(
  'dailyPortion, streaks and memorization (Postgres + RLS)',
  () => {
    let t: Awaited<ReturnType<typeof createTestDb>>;
    let app: FastifyInstance;
    let learnerId: string;
    // 2026-11-07 12:00 in Lagos (UTC+1)
    const clock = new Date('2026-11-07T11:00:00Z');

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

    const call = (
      method: 'GET' | 'PUT' | 'POST' | 'DELETE',
      url: string,
      payload?: object,
      user = USER_A,
    ) =>
      app.inject({
        method,
        url: `/v1/learners/${learnerId}${url}`,
        headers: auth(user),
        ...(payload ? { payload } : {}),
      });

    it('requires a daily portion before logging', async () => {
      expect((await call('POST', '/daily-portion/log', { amount: 5 })).statusCode).toBe(409);
    });

    it('saves daily portion settings', async () => {
      const res = await call('PUT', '/daily-portion', {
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
        (await call('PUT', '/daily-portion', { unit: 'ayahs', amount: 10, timezone: 'Mars/Base' }))
          .statusCode,
      ).toBe(400);
    });

    it('logs progress, completes the day and builds a forgiving streak', async () => {
      let res = await call('POST', '/daily-portion/log', { date: '2026-11-05', amount: 10 });
      expect(res.json().today).toMatchObject({ amount_done: 10, completed: true });
      // 2026-11-06 missed (forgiven)
      res = await call('POST', '/daily-portion/log', { date: '2026-11-07', amount: 4 });
      expect(res.json().today).toMatchObject({ amount_done: 4, completed: false });
      res = await call('POST', '/daily-portion/log', { date: '2026-11-07', amount: 6 });
      expect(res.json().today).toMatchObject({ amount_done: 10, completed: true });
      expect(res.json().streak).toMatchObject({ current: 2, graceUsedOn: '2026-11-06' });

      const dailyPortion = (await call('GET', '/daily-portion?date=2026-11-07')).json();
      expect(dailyPortion.today.completed).toBe(true);
      expect(dailyPortion.streak.current).toBe(2);

      const hist = (
        await call('GET', '/daily-portion/history?from=2026-11-01&to=2026-11-07')
      ).json();
      expect(hist.days.map((d: { date: string }) => d.date)).toEqual(['2026-11-05', '2026-11-07']);
    });

    it('rejects dates far from today', async () => {
      expect(
        (await call('POST', '/daily-portion/log', { date: '2026-10-01', amount: 1 })).statusCode,
      ).toBe(400);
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

    it('sets, reads and clears a memorization target', async () => {
      expect((await call('GET', '/hifz/target')).json()).toEqual({ target: null });
      const put = await call('PUT', '/hifz/target', { scope: 'juz', juz: 30, weekly_pace: 2 });
      expect(put.statusCode).toBe(200);
      const got = (await call('GET', '/hifz/target')).json();
      expect(got.target).toEqual({
        scope: 'juz',
        juz: 30,
        from_chapter: null,
        to_chapter: null,
        weekly_pace: 2,
      });
      // fake meta: juz 30 = surahs 78..114 at 5 ayat each
      expect(got.progress).toEqual({
        total: 185,
        memorized: 2,
        this_week: 2,
        pace_status: 'on_pace',
      });
      expect((await call('DELETE', '/hifz/target')).statusCode).toBe(204);
      expect((await call('GET', '/hifz/target')).json()).toEqual({ target: null });
    });

    describe('this_week counts only newly memorized ayat', () => {
      const post = (status: string) =>
        call('POST', '/hifz', {
          status,
          date: '2026-11-07',
          items: [{ verse_key: '114:1', juz: 30 }],
        });
      const thisWeek = async () =>
        (await call('GET', '/hifz/target')).json().progress.this_week as number;
      const backdate = async () => {
        const c = new pg.Client({ connectionString: t.url });
        await c.connect();
        await c.query(
          // Relative to the app's fixed clock, not the database's real now().
          "update ayah_progress set memorized_at = $1::timestamptz - interval '30 days' where verse_key = '114:1'",
          [clock],
        );
        await c.end();
      };

      it('ignores reviews and re-posts, counts a fresh memorization', async () => {
        await call('PUT', '/hifz/target', {
          scope: 'surahs',
          from_chapter: 114,
          to_chapter: 114,
          weekly_pace: 1,
        });
        await post('memorized');
        expect(await thisWeek()).toBe(1);
        await backdate();
        expect(await thisWeek()).toBe(0);
        expect(
          (await call('POST', '/hifz/114:1/review', { result: 'good', date: '2026-11-08' }))
            .statusCode,
        ).toBe(200);
        expect(await thisWeek()).toBe(0);
        await post('memorized');
        const g = (await call('GET', '/hifz/target')).json();
        expect(g.progress).toMatchObject({ this_week: 0, pace_status: 'behind' });
        await post('learning');
        await post('memorized');
        expect(await thisWeek()).toBe(1);
        await call('DELETE', '/hifz/target');
      });
    });

    it.each([
      ['from after to', { scope: 'surahs', from_chapter: 80, to_chapter: 70 }],
      ['juz 31', { scope: 'juz', juz: 31 }],
      ['pace 0', { scope: 'juz', juz: 1, weekly_pace: 0 }],
      ['chapters on a juz target', { scope: 'juz', juz: 1, from_chapter: 1 }],
      ['unknown field', { scope: 'juz', juz: 1, extra: 1 }],
    ])('rejects an invalid target: %s', async (_n, payload) => {
      expect((await call('PUT', '/hifz/target', payload)).statusCode).toBe(400);
    });

    it("another user cannot set or read this learner's target", async () => {
      expect((await call('PUT', '/hifz/target', { scope: 'juz', juz: 1 }, USER_B)).statusCode).toBe(
        404,
      );
      expect((await call('GET', '/hifz/target', undefined, USER_B)).statusCode).toBe(404);
      expect((await call('DELETE', '/hifz/target', undefined, USER_B)).statusCode).toBe(404);
    });

    // The app's clock is 2026-11-07; posted dates must be within two days of it.
    describe('hifz_days counts practice once per ayah', () => {
      const items = [1, 2, 3, 4].map((v) => ({ verse_key: `113:${v}`, juz: 30 }));
      const ayatOn = async (day: string) => {
        const c = new pg.Client({ connectionString: t.url });
        await c.connect();
        const { rows } = await c.query<{ ayat: number }>(
          'select ayat from hifz_days where learner_id = $1 and day = $2',
          [learnerId, day],
        );
        await c.end();
        return rows[0]?.ayat ?? 0;
      };

      it('counts newly memorized ayat for the day', async () => {
        await call('POST', '/hifz', { status: 'memorized', date: '2026-11-09', items });
        expect(await ayatOn('2026-11-09')).toBe(4);
      });

      it('does not count a repeated post', async () => {
        await call('POST', '/hifz', { status: 'memorized', date: '2026-11-09', items });
        expect(await ayatOn('2026-11-09')).toBe(4);
      });

      it('does not count un-memorizing as practice', async () => {
        await call('POST', '/hifz', { status: 'new', date: '2026-11-09', items: [items[0]] });
        expect(await ayatOn('2026-11-09')).toBe(4);
      });

      it('counts a replayed review once', async () => {
        const before = await ayatOn('2026-11-09');
        const body = {
          result: 'good',
          date: '2026-11-09',
          request_id: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
        };
        expect((await call('POST', '/hifz/113:2/review', body)).statusCode).toBe(200);
        await call('POST', '/hifz/113:2/review', body);
        expect((await ayatOn('2026-11-09')) - before).toBe(1);
      });

      it("another user cannot read this learner's days", async () => {
        const rows = await t.db.asUser(USER_B.id, async (q) => {
          const r = await q.query('select * from hifz_days where learner_id = $1', [learnerId]);
          return r.rows;
        });
        expect(rows).toHaveLength(0);
      });
      it('still saves the status when the days table is missing', async () => {
        const c = new pg.Client({ connectionString: t.url });
        await c.connect();
        await c.query('alter table hifz_days rename to hifz_days_away');
        try {
          const res = await call('POST', '/hifz', {
            status: 'learning',
            date: '2026-11-09',
            items: [{ verse_key: '112:1', juz: 30 }],
          });
          expect(res.statusCode).toBe(200);
          const { rows } = await c.query<{ status: string }>(
            "select status from ayah_progress where learner_id = $1 and verse_key = '112:1'",
            [learnerId],
          );
          expect(rows[0]?.status).toBe('learning');
        } finally {
          await c.query('alter table hifz_days_away rename to hifz_days');
          await c.end();
        }
      });
    });

    describe('GET /hifz/profile', () => {
      const profile = (query: string, user = USER_A) =>
        call('GET', `/hifz/profile?${query}`, undefined, user);

      it('returns practice days, chapter strength and milestones', async () => {
        const res = await profile('date=2026-11-09&from=2026-11-01&to=2026-11-30');
        expect(res.statusCode).toBe(200);
        const body = res.json();
        const day9 = body.days.find((d: { date: string }) => d.date === '2026-11-09');
        expect(day9.ayat).toBeGreaterThanOrEqual(4);
        expect(body.days.every((d: { ayat: number }) => d.ayat > 0)).toBe(true);
        expect(body.days_total).toBeGreaterThanOrEqual(1);
        expect(body.since).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        const ch113 = body.chapters.find((c: { chapter: number }) => c.chapter === 113);
        expect(['firm', 'steady', 'revise']).toContain(ch113.strength);
        expect(ch113.memorized).toBeGreaterThanOrEqual(3);
        expect(body.milestones[0].key).toBe('first_surah');
      });

      it('rejects a range that runs backwards', async () => {
        expect((await profile('from=2026-11-30&to=2026-11-01')).statusCode).toBe(400);
      });

      it('rejects a range longer than a month', async () => {
        expect((await profile('from=2026-10-01&to=2026-11-10')).statusCode).toBe(400);
      });

      it("another user cannot read this learner's profile", async () => {
        expect((await profile('from=2026-11-01&to=2026-11-30', USER_B)).statusCode).toBe(404);
      });
    });

    it("another user cannot read or change this learner's progress", async () => {
      expect((await call('GET', '/daily-portion', undefined, USER_B)).statusCode).toBe(404);
      expect((await call('GET', '/hifz/summary', undefined, USER_B)).statusCode).toBe(404);
      const res = await call(
        'POST',
        '/hifz',
        { status: 'new', items: [{ verse_key: '112:1', juz: 30 }] },
        USER_B,
      );
      expect(res.statusCode).toBe(404);
    });
  },
);
