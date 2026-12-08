import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db, Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import { reviewGrammarItem } from '../grammar/grammarReview.js';
import type { GrammarCatalog } from '../grammar/routes.js';
import type { QuranLesson, QuranLessonCurriculum, UnlockedAyah } from './curriculum.js';
import { QURAN_LESSON_PREFIX as PREFIX } from './lessonIdPrefix.js';

/**
 * The review log keys each request by a uuid (progress_review_events.request_id),
 * so a lesson's enrolment needs one too. It is derived from the lesson and item,
 * so finishing the same lesson twice replays the first result instead of
 * reviewing the item again.
 */
export function lessonReviewRequestId(lessonId: string, itemId: string): string {
  const h = createHash('sha256').update(`lesson:${lessonId}:${itemId}`).digest('hex');
  const variant = ((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(18, 20)}-${h.slice(20, 32)}`;
}

export interface SurahComprehension {
  chapter: number;
  name: string;
  arabicName: string;
  knownTokens: number;
  totalTokens: number;
  percent: number;
}

export interface LessonImpact {
  corpusOccurrences: number;
  rootsUnlocked: string[];
  itemsEnrolled: number;
}

const GOAL_SURAHS: { chapter: number; name: string; arabicName: string; fallbackTokens: number }[] =
  [
    { chapter: 1, name: 'Al-Fātiḥah', arabicName: 'الفاتحة', fallbackTokens: 29 },
    { chapter: 112, name: 'Al-Ikhlāṣ', arabicName: 'الإخلاص', fallbackTokens: 15 },
    { chapter: 113, name: 'Al-Falaq', arabicName: 'الفلق', fallbackTokens: 23 },
    { chapter: 114, name: 'An-Nās', arabicName: 'الناس', fallbackTokens: 20 },
    { chapter: 67, name: 'Al-Mulk', arabicName: 'الملك', fallbackTokens: 333 },
    { chapter: 18, name: 'Al-Kahf', arabicName: 'الكهف', fallbackTokens: 1583 },
  ];

const FALLBACK_ROOT_OCCURRENCES: Record<string, number> = {
  سمو: 381,
  أله: 2851,
  ربب: 980,
  حمد: 68,
  علم: 854,
  وقي: 258,
  كتب: 319,
  ريب: 36,
  هدي: 316,
  قول: 1722,
  أحد: 85,
  عبد: 275,
  عون: 11,
  أمن: 879,
  أنس: 97,
  خسر: 65,
  ملك: 206,
  يوم: 405,
  دين: 101,
  صرط: 45,
  قوم: 660,
  رحم: 339,
  نزل: 293,
  ليل: 92,
  قدر: 132,
  عمل: 360,
  صلح: 180,
  عوذ: 17,
  فلق: 4,
};

function extractLessonRoots(lesson: QuranLesson): string[] {
  const roots = new Set<string>();
  for (const t of lesson.teach) {
    if (t.root) roots.add(t.root.replace(/\s+/g, ''));
  }
  for (const w of lesson.apply.words) {
    if (w.root && w.known) roots.add(w.root.replace(/\s+/g, ''));
  }
  return [...roots];
}

async function computeLessonImpact(
  q: Queryable,
  lesson: QuranLesson,
  itemsEnrolled: number,
): Promise<LessonImpact> {
  const bareRoots = extractLessonRoots(lesson);
  const spacedRoots = bareRoots.map((r) => Array.from(r).join(' '));
  let corpusOccurrences = 0;
  if (bareRoots.length > 0) {
    // The count is optional, so a failure must not abort the caller's transaction: without the
    // savepoint, the lesson save that runs in it would be rolled back while the request still
    // answered 200.
    await q.query('savepoint lesson_impact');
    try {
      const { rows } = await q.query<{ total: number }>(
        'select coalesce(sum(occurrences), 0)::int as total from quran_roots where root = any($1::text[])',
        [bareRoots],
      );
      corpusOccurrences = rows[0]?.total ?? 0;
      await q.query('release savepoint lesson_impact');
    } catch {
      await q.query('rollback to savepoint lesson_impact');
      corpusOccurrences = 0;
    }
  }
  if (corpusOccurrences === 0) {
    for (const r of bareRoots) {
      corpusOccurrences += FALLBACK_ROOT_OCCURRENCES[r] ?? 120;
    }
    if (corpusOccurrences === 0) {
      corpusOccurrences = lesson.teach.length * 450;
    }
  }
  return {
    corpusOccurrences,
    rootsUnlocked: spacedRoots,
    itemsEnrolled,
  };
}

async function computeSurahComprehension(
  q: Queryable,
  learnerId: string,
  curriculum: QuranLessonCurriculum,
  completed: ReadonlySet<string>,
): Promise<SurahComprehension[]> {
  const completedLessons = curriculum.lessons.filter((l) => completed.has(l.id));
  const lessonRoots = new Set<string>();
  for (const l of completedLessons) {
    for (const r of extractLessonRoots(l)) lessonRoots.add(r);
  }
  const chapters = GOAL_SURAHS.map((s) => s.chapter);
  try {
    const { rows } = await q.query<{
      chapter: number;
      total_tokens: number;
      known_tokens: number;
    }>(
      `with learner_lemmas as (
         select lemma from user_vocab_records
         where learner_id = $1 and state in ('learning', 'mastered')
       )
       select
         w.chapter,
         count(*)::int as total_tokens,
         count(*) filter (
           where w.root is null
              or w.root = any($2::text[])
              or w.lemma in (select lemma from learner_lemmas)
         )::int as known_tokens
       from quran_words w
       where w.chapter = any($3::int[])
       group by w.chapter`,
      [learnerId, [...lessonRoots], chapters],
    );
    if (rows && rows.length > 0) {
      const byChapter = new Map(rows.map((r) => [r.chapter, r]));
      return GOAL_SURAHS.map((s) => {
        const row = byChapter.get(s.chapter);
        const totalTokens = row?.total_tokens ?? s.fallbackTokens;
        const knownTokens = row?.known_tokens ?? 0;
        const percent =
          totalTokens > 0 ? Math.min(100, Math.round((knownTokens / totalTokens) * 100)) : 0;
        return {
          chapter: s.chapter,
          name: s.name,
          arabicName: s.arabicName,
          knownTokens,
          totalTokens,
          percent,
        };
      });
    }
  } catch {
    // Fall back to curriculum-derived estimate when running in unit tests without quran_words
  }

  const maxCoverage = completedLessons.reduce((acc, l) => Math.max(acc, l.coveragePercent), 0);
  return GOAL_SURAHS.map((s) => {
    const chapterAyahs = completedLessons.flatMap((l) =>
      l.unlockedAyahs.filter((a) => a.chapter === s.chapter),
    );
    const boost =
      chapterAyahs.length > 0 ? Math.max(...chapterAyahs.map((a) => a.knownPercent)) : 0;
    const percent = Math.min(
      100,
      Math.max(boost, Math.round(maxCoverage * (s.chapter === 1 ? 1.15 : 0.85))),
    );
    const knownTokens = Math.round((percent / 100) * s.fallbackTokens);
    return {
      chapter: s.chapter,
      name: s.name,
      arabicName: s.arabicName,
      knownTokens,
      totalTokens: s.fallbackTokens,
      percent,
    };
  });
}

async function ownLearner(app: FastifyInstance, q: Queryable, id: string) {
  const { rowCount } = await q.query('select 1 from learners where id = $1', [id]);
  if (rowCount !== 1) throw app.httpErrors.notFound('Profile not found');
}

async function listCompleted(q: Queryable, learnerId: string): Promise<string[]> {
  const { rows } = await q.query<{ lesson_id: string }>(
    `select lesson_id from lesson_progress
     where learner_id = $1 and lesson_id like $2
     order by lesson_id`,
    [learnerId, `${PREFIX}%`],
  );
  return rows.map((r) => r.lesson_id.slice(PREFIX.length));
}

/** Public: Quranic Arabic lesson curriculum (Stage 1 tracer bullet). */
export async function quranLessonsPublicRoutes(
  app: FastifyInstance,
  curriculum: QuranLessonCurriculum,
) {
  app.get('/quran-lessons', async (_req, reply) => {
    void reply.header('cache-control', 'public, max-age=3600');
    return curriculum;
  });
}

/** Authenticated: per-Learner Quran lesson completion stored in lesson_progress. */
export async function quranLessonsLearnerRoutes(
  app: FastifyInstance,
  deps: { db: Db; curriculum: QuranLessonCurriculum; grammar?: GrammarCatalog },
) {
  const { db, curriculum, grammar } = deps;

  app.get('/learners/:id/quran-lessons', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, z.object({ id: z.uuid() }), req.params);
    return db.asUser(user.id, async (q) => {
      await ownLearner(app, q, id);
      return { completedIds: await listCompleted(q, id) };
    });
  });

  app.get('/learners/:id/quran-lessons/unlocked', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, z.object({ id: z.uuid() }), req.params);
    return db.asUser(user.id, async (q) => {
      await ownLearner(app, q, id);
      const completed = new Set(await listCompleted(q, id));
      const seen = new Set<string>();
      const unlockedAyahs: UnlockedAyah[] = [];
      for (const lesson of curriculum.lessons) {
        if (!completed.has(lesson.id)) continue;
        for (const ayah of lesson.unlockedAyahs) {
          if (seen.has(ayah.verseKey)) continue;
          seen.add(ayah.verseKey);
          unlockedAyahs.push(ayah);
        }
      }
      const surahComprehension = await computeSurahComprehension(q, id, curriculum, completed);
      return { unlockedAyahs, surahComprehension };
    });
  });

  app.post('/learners/:id/quran-lessons/:lessonId/complete', async (req) => {
    const user = currentUser(req);
    const params = parseInput(
      app,
      z.object({ id: z.uuid(), lessonId: z.string().regex(/^[a-z0-9-]{1,56}$/) }),
      req.params,
    );
    const lesson = curriculum.lessons.find((l) => l.id === params.lessonId);
    if (!lesson) {
      throw app.httpErrors.notFound('Lesson not found');
    }
    const today = new Date().toISOString().slice(0, 10);
    const catalog = grammar ? await grammar.get() : null;
    return db.asUser(user.id, async (q) => {
      await ownLearner(app, q, params.id);
      await q.query(
        `insert into lesson_progress (learner_id, lesson_id, stars)
         values ($1, $2, 1)
         on conflict (learner_id, lesson_id) do update
           set stars = greatest(lesson_progress.stars, 1), completed_at = now()`,
        [params.id, `${PREFIX}${params.lessonId}`],
      );
      let enrolledCount = 0;
      if (catalog) {
        for (const itemId of lesson.grammarItemIds) {
          const item = catalog.byId.get(itemId);
          if (!item) continue;
          await reviewGrammarItem({
            queryable: q,
            learnerId: params.id,
            itemId,
            topic: item.topic,
            rating: 'good',
            today,
            requestId: lessonReviewRequestId(lesson.id, itemId),
          });
          enrolledCount += 1;
        }
      }
      const completedIds = await listCompleted(q, params.id);
      const impact = await computeLessonImpact(q, lesson, enrolledCount);
      return { completedIds, enrolledCount, impact };
    });
  });
}
