import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db, Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import { lessonBadges, type LessonCatalog } from './catalog.js';

/** Inserts badges that are not yet awarded; returns the newly awarded keys. */
export async function awardBadges(
  q: Queryable,
  learnerId: string,
  keys: string[],
): Promise<string[]> {
  if (keys.length === 0) return [];
  const { rows } = await q.query<{ badge_key: string }>(
    `insert into badges (learner_id, badge_key)
     select $1, unnest($2::text[])
     on conflict do nothing returning badge_key`,
    [learnerId, keys],
  );
  return rows.map((r) => r.badge_key);
}

/** Public: the lesson catalog (no account needed). */
export async function publicLessonRoutes(app: FastifyInstance, catalog: LessonCatalog) {
  app.get('/lessons', async (_req, reply) => {
    void reply.header('cache-control', 'public, max-age=3600');
    return catalog;
  });
}

export async function lessonProgressRoutes(
  app: FastifyInstance,
  deps: { db: Db; catalog: LessonCatalog },
) {
  const { db, catalog } = deps;
  const lessonIds = new Set(catalog.units.flatMap((u) => u.lessons.map((l) => l.id)));

  async function ownLearner(q: Queryable, id: string) {
    const { rowCount } = await q.query('select 1 from learners where id = $1', [id]);
    if (rowCount !== 1) throw app.httpErrors.notFound('Profile not found');
  }

  app.get('/learners/:id/lessons', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, z.object({ id: z.uuid() }), req.params);
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      const progress = await q.query(
        'select lesson_id, stars from lesson_progress where learner_id = $1 order by lesson_id',
        [id],
      );
      const badges = await q.query(
        'select badge_key, awarded_at from badges where learner_id = $1 order by awarded_at',
        [id],
      );
      return { progress: progress.rows, badges: badges.rows };
    });
  });

  app.put('/learners/:id/lessons/:lesson', async (req) => {
    const user = currentUser(req);
    const p = parseInput(
      app,
      z.object({ id: z.uuid(), lesson: z.string().regex(/^[a-z0-9_.-]{1,64}$/) }),
      req.params,
    );
    const b = parseInput(
      app,
      z.object({ stars: z.number().int().min(0).max(3) }).strict(),
      req.body,
    );
    if (!lessonIds.has(p.lesson)) throw app.httpErrors.notFound('Unknown lesson');
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, p.id);
      const { rows } = await q.query<{ stars: number }>(
        `insert into lesson_progress (learner_id, lesson_id, stars) values ($1, $2, $3)
         on conflict (learner_id, lesson_id) do update
           set stars = greatest(lesson_progress.stars, excluded.stars), completed_at = now()
         returning stars`,
        [p.id, p.lesson, b.stars],
      );
      const done = await q.query<{ lesson_id: string }>(
        'select lesson_id from lesson_progress where learner_id = $1',
        [p.id],
      );
      const newBadges = await awardBadges(
        q,
        p.id,
        lessonBadges(catalog, new Set(done.rows.map((r) => r.lesson_id))),
      );
      return { lesson_id: p.lesson, stars: rows[0]!.stars, new_badges: newBadges };
    });
  });
}
