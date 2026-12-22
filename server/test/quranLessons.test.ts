import { describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';
import { z } from 'zod';
import sensible from '@fastify/sensible';
import { loadQuranLessons } from '../src/quranLessons/curriculum.js';
import {
  lessonReviewRequestId,
  quranLessonsLearnerRoutes,
  quranLessonsPublicRoutes,
} from '../src/quranLessons/routes.js';

describe('quranLessons routes & Stage 1 curriculum', () => {
  it('GET /quran-lessons returns all 4 stages (11 lessons) with valid Teach, Practice, and Apply', async () => {
    const app = Fastify();
    await app.register(sensible);
    await quranLessonsPublicRoutes(app, loadQuranLessons());
    const res = await app.inject({ method: 'GET', url: '/quran-lessons' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.stages).toHaveLength(4);
    expect(body.lessons).toHaveLength(11);
    const ids = new Set<string>();
    for (const lesson of body.lessons) {
      expect(ids.has(lesson.id)).toBe(false);
      ids.add(lesson.id);
      expect(lesson.teach.length).toBeGreaterThanOrEqual(2);
      expect(lesson.practice.length).toBeGreaterThanOrEqual(3);
      for (const p of lesson.practice) {
        expect(p.answer).toBeGreaterThanOrEqual(0);
        expect(p.answer).toBeLessThan(p.options.length);
      }
      expect(lesson.apply.words.length).toBeGreaterThan(0);
      expect(lesson.unlockedAyahs.length).toBeGreaterThan(0);
    }
  });

  it('claims no share of the Quran, which nobody measured', () => {
    const { stages, lessons } = loadQuranLessons();
    expect(stages.map((s) => s.coverageLabel)).toEqual(['', '', '', '']);
    expect(JSON.stringify({ stages, lessons })).not.toMatch(
      /coveragePercent|knownPercent|% Quran coverage|top \d+ lemmas/i,
    );
  });

  it('names the Mushaf place of every taught word, and of every question that shows one', () => {
    const { lessons } = loadQuranLessons();
    for (const lesson of lessons) {
      for (const item of [...lesson.teach, ...lesson.practice]) {
        // A blank and bare root letters are not Quran words, so they have no place.
        const letters = item.arabic.split(' ').every((w) => w === '____' || /^\p{L}$/u.test(w));
        expect([item.id, item.places === undefined]).toEqual([item.id, letters]);
        for (const place of item.places ?? []) expect(place).toMatch(/^\d{1,3}:\d{1,3}:\d{1,3}$/);
      }
    }
  });

  it('POST /learners/:id/quran-lessons/:lessonId/complete stores prefixed lesson_id and returns completedIds', async () => {
    const app = Fastify();
    await app.register(sensible);
    app.addHook('onRequest', async (req) => {
      (req as unknown as { user: { id: string } }).user = { id: 'user-1' };
    });

    const query = vi
      .fn<() => Promise<{ rowCount: number; rows: unknown[] }>>()
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ '?column?': 1 }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ lesson_id: 'quran.stage1-lesson-1' }] })
      .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // savepoint lesson_impact
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ total: 5066 }] }) // real quran_roots sum
      .mockResolvedValueOnce({ rowCount: 0, rows: [] }); // release savepoint lesson_impact

    const db = {
      asUser: async (_uid: string, fn: (q: { query: typeof query }) => Promise<unknown>) =>
        fn({ query }),
    };

    await quranLessonsLearnerRoutes(app, {
      db: db as never,
      curriculum: loadQuranLessons(),
    });

    const res = await app.inject({
      method: 'POST',
      url: '/learners/00000000-0000-4000-8000-000000000001/quran-lessons/stage1-lesson-1/complete',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      completedIds: ['stage1-lesson-1'],
      enrolledCount: 0,
      impact: {
        corpusOccurrences: 5066,
        rootsUnlocked: ['س م و', 'أ ل ه', 'ر ب ب', 'ع ل م'],
        itemsEnrolled: 0,
      },
    });
  });

  it('never invents fallback corpusOccurrences when quran_roots is empty or unavailable', async () => {
    const app = Fastify();
    await app.register(sensible);
    app.addHook('onRequest', async (req) => {
      (req as unknown as { user: { id: string } }).user = { id: 'user-1' };
    });

    const query = vi.fn(async (sql: string) => {
      if (/select 1 from learners/i.test(sql)) return { rowCount: 1, rows: [{ '?column?': 1 }] };
      if (/select lesson_id from lesson_progress/i.test(sql))
        return { rowCount: 1, rows: [{ lesson_id: 'quran.stage1-lesson-1' }] };
      if (/from quran_roots/i.test(sql)) return { rowCount: 1, rows: [{ total: 0 }] };
      return { rowCount: 0, rows: [] };
    });

    const db = {
      asUser: async (_uid: string, fn: (q: { query: typeof query }) => Promise<unknown>) =>
        fn({ query }),
    };
    await quranLessonsLearnerRoutes(app, { db: db as never, curriculum: loadQuranLessons() });

    const res = await app.inject({
      method: 'POST',
      url: '/learners/00000000-0000-4000-8000-000000000001/quran-lessons/stage1-lesson-1/complete',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().impact.corpusOccurrences).toBe(0);
  });

  it('computeSurahComprehension queries learning_state (not state) and never marks root-null tokens known automatically', async () => {
    const app = Fastify();
    await app.register(sensible);
    app.addHook('onRequest', async (req) => {
      (req as unknown as { user: { id: string } }).user = { id: 'user-1' };
    });

    const capturedSql: string[] = [];
    const query = vi.fn(async (sql: string) => {
      capturedSql.push(sql);
      if (/select 1 from learners/i.test(sql)) return { rowCount: 1, rows: [{ '?column?': 1 }] };
      if (/select lesson_id from lesson_progress/i.test(sql)) return { rowCount: 0, rows: [] };
      if (/from quran_words/i.test(sql)) {
        return {
          rowCount: 1,
          rows: [{ chapter: 1, total_tokens: 29, known_tokens: 3 }],
        };
      }
      return { rowCount: 0, rows: [] };
    });

    const db = {
      asUser: async (_uid: string, fn: (q: { query: typeof query }) => Promise<unknown>) =>
        fn({ query }),
    };
    await quranLessonsLearnerRoutes(app, { db: db as never, curriculum: loadQuranLessons() });

    const res = await app.inject({
      method: 'GET',
      url: '/learners/00000000-0000-4000-8000-000000000001/quran-lessons/unlocked',
    });
    expect(res.statusCode).toBe(200);
    const compSql = capturedSql.find((s) => /from quran_words/i.test(s)) ?? '';
    expect(compSql).toContain('learning_state');
    expect(compSql).not.toMatch(/w\.root\s+is\s+null/i);
    expect(compSql).not.toMatch(/w\.root\s*=\s*any/i);
    expect(res.json().surahComprehension[0]).toMatchObject({
      chapter: 1,
      knownTokens: 3,
      totalTokens: 29,
      percent: 10,
    });
  });

  it('completing the same lesson twice keeps one record and succeeds both times, as an offline replay does', async () => {
    const app = Fastify();
    await app.register(sensible);
    app.addHook('onRequest', async (req) => {
      (req as unknown as { user: { id: string } }).user = { id: 'user-1' };
    });

    // A small stand-in for the lesson_progress table that honours the upsert's unique key.
    const progress = new Map<string, number>();
    const query = vi.fn(async (sql: string, params: unknown[] = []) => {
      if (/insert into lesson_progress/i.test(sql)) {
        const key = `${String(params[0])}|${String(params[1])}`;
        progress.set(key, Math.max(progress.get(key) ?? 0, 1));
        return { rowCount: 1, rows: [] };
      }
      if (/select lesson_id from lesson_progress/i.test(sql)) {
        const rows = [...progress.keys()]
          .filter((k) => k.startsWith(`${String(params[0])}|`))
          .map((k) => ({ lesson_id: k.split('|')[1] }));
        return { rowCount: rows.length, rows };
      }
      // Ownership check and impact counts.
      return { rowCount: 1, rows: [{ '?column?': 1 }] };
    });
    const db = {
      asUser: async (_uid: string, fn: (q: { query: typeof query }) => Promise<unknown>) =>
        fn({ query }),
    };
    await quranLessonsLearnerRoutes(app, { db: db as never, curriculum: loadQuranLessons() });

    const send = () =>
      app.inject({
        method: 'POST',
        url: '/learners/00000000-0000-4000-8000-000000000001/quran-lessons/stage1-lesson-1/complete',
        // The offline queue adds its idempotency key to the body; the route must accept it.
        payload: { request_id: '7a1c2b3d-0000-4000-8000-000000000001' },
      });

    const first = await send();
    const second = await send();
    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(second.json().completedIds).toEqual(['stage1-lesson-1']);
    expect(progress.size).toBe(1);
  });

  it('GET /learners/:id/quran-lessons/unlocked returns the ayat opened, and no comprehension figure when nothing real was counted', async () => {
    const app = Fastify();
    await app.register(sensible);
    app.addHook('onRequest', async (req) => {
      (req as unknown as { user: { id: string } }).user = { id: 'user-1' };
    });
    const query = vi
      .fn<() => Promise<{ rowCount: number; rows: unknown[] }>>()
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ '?column?': 1 }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ lesson_id: 'quran.stage1-lesson-1' }] });
    const db = {
      asUser: async (_uid: string, fn: (q: { query: typeof query }) => Promise<unknown>) =>
        fn({ query }),
    };
    await quranLessonsLearnerRoutes(app, { db: db as never, curriculum: loadQuranLessons() });
    const res = await app.inject({
      method: 'GET',
      url: '/learners/00000000-0000-4000-8000-000000000001/quran-lessons/unlocked',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().unlockedAyahs[0]).toMatchObject({ verseKey: '1:1', chapter: 1, verse: 1 });
    expect(res.json().surahComprehension).toEqual([]);
  });

  it('gives each lesson item a stable uuid for the review log, whose request_id column is a uuid', () => {
    const a = lessonReviewRequestId('stage1-lesson-1', 'particle-bi');
    expect(z.uuid().safeParse(a).success).toBe(true);
    expect(lessonReviewRequestId('stage1-lesson-1', 'particle-bi')).toBe(a);
    expect(lessonReviewRequestId('stage1-lesson-1', 'particle-li')).not.toBe(a);
    expect(lessonReviewRequestId('stage1-lesson-2', 'particle-bi')).not.toBe(a);
    for (const lesson of loadQuranLessons().lessons) {
      for (const itemId of lesson.grammarItemIds) {
        expect(z.uuid().safeParse(lessonReviewRequestId(lesson.id, itemId)).success).toBe(true);
      }
    }
  });
});
