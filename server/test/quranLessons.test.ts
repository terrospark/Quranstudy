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
  it('GET /quran-lessons returns all 4 stages (11 lessons up to 85% coverage) with valid Teach, Practice, and Apply', async () => {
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
    expect(body.lessons[4].coveragePercent).toBe(50);
    expect(body.lessons[10].coveragePercent).toBe(85);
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
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ lesson_id: 'quran:stage1-lesson-1' }] });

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

  it('GET /learners/:id/quran-lessons/unlocked returns i+1 ayahs and surahComprehension for completed lessons', async () => {
    const app = Fastify();
    await app.register(sensible);
    app.addHook('onRequest', async (req) => {
      (req as unknown as { user: { id: string } }).user = { id: 'user-1' };
    });
    const query = vi
      .fn<() => Promise<{ rowCount: number; rows: unknown[] }>>()
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ '?column?': 1 }] })
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ lesson_id: 'quran:stage1-lesson-1' }] });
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
    expect(res.json().surahComprehension).toHaveLength(6);
    expect(res.json().surahComprehension[0]).toMatchObject({ chapter: 1, name: 'Al-Fātiḥah' });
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
