import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { QueryResult } from 'pg';
import { literal, readTogether, type Db, type Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import { isValidDate } from './dates.js';
import { withReplay } from './replay.js';
import type { QuranMeta } from './quranMeta.js';

/** What the reading routes borrow from the daily portion routes, so both resolve days and owners alike. */
export interface ReadingRouteDeps {
  db: Db;
  meta: QuranMeta | null;
  ownLearner(q: Queryable, id: string): Promise<void>;
  /** The learner's daily portion time zone, if a daily portion is set. */
  timezone(q: Queryable, id: string): Promise<string | undefined>;
  resolveToday(clientDate: string | undefined, tz: string | undefined): string;
}

const learnerParams = z.object({ id: z.uuid() });
const localDate = z.string().refine(isValidDate, 'date must be YYYY-MM-DD');
export const POINTS_PER_LETTER = 10;
/** Surahs whose letter counts are fetched at once. */
const LETTER_CONCURRENCY = 6;

type ChapterRow = { chapter: number; read: number; last_verse: number; last_date: string };

/**
 * GET /learners/:id/reading/stats — ayat read (distinct daily portion done taps), points (10 per Arabic
 * letter of each ayah read; null when the content API is unavailable), seconds in the reader,
 * and per-surah reads. POST /learners/:id/reading/time — adds foreground seconds to a day.
 */
export async function readingRoutes(app: FastifyInstance, deps: ReadingRouteDeps) {
  const { db, meta } = deps;

  /**
   * 10 points per Arabic letter of each ayah read. Runs after the transaction has closed, so slow
   * content-API calls never hold a pooled connection, and fetches a few surahs at a time.
   */
  async function points(byChapter: Map<number, number[]>): Promise<number | null> {
    if (!meta) return null;
    try {
      const chapters = [...byChapter.keys()];
      let letters = 0;
      for (let i = 0; i < chapters.length; i += LETTER_CONCURRENCY) {
        const batch = chapters.slice(i, i + LETTER_CONCURRENCY);
        const counts = await Promise.all(batch.map((c) => meta.letterCounts(c)));
        batch.forEach((c, n) => {
          for (const verse of byChapter.get(c)!) letters += counts[n]![verse - 1] ?? 0;
        });
      }
      return letters * POINTS_PER_LETTER;
    } catch (err) {
      app.log.warn({ err }, 'reading points unavailable');
      return null;
    }
  }

  app.get('/learners/:id/reading/stats', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const base = await db.asUser(user.id, async (q) => {
      const l = literal(id);
      const [own, chapters, time, verses] = (await readTogether(q, [
        `select 1 from learners where id = ${l}`,
        `select split_part(verse_key, ':', 1)::int as chapter,
                count(distinct verse_key)::int as read,
                max(split_part(verse_key, ':', 2)::int) as last_verse,
                to_char(max(local_date), 'YYYY-MM-DD') as last_date
           from daily_portion_ayah_done where learner_id = ${l} and way = 'read'
          group by 1 order by max(local_date) desc, 1`,
        `select coalesce(sum(seconds), 0)::int as seconds from reading_time where learner_id = ${l}`,
        `select distinct split_part(verse_key, ':', 1)::int as chapter, split_part(verse_key, ':', 2)::int as verse
           from daily_portion_ayah_done where learner_id = ${l} and way = 'read'`,
      ])) as [
        QueryResult,
        QueryResult<ChapterRow>,
        QueryResult<{ seconds: number }>,
        QueryResult<{ chapter: number; verse: number }>,
      ];
      // RLS hides other accounts' learners, as deps.ownLearner checks.
      if (own.rowCount !== 1) throw app.httpErrors.notFound('Profile not found');
      const byChapter = new Map<number, number[]>();
      for (const r of verses.rows) {
        byChapter.set(r.chapter, [...(byChapter.get(r.chapter) ?? []), r.verse]);
      }
      return { chapters: chapters.rows, seconds: time.rows[0]?.seconds ?? 0, verses: byChapter };
    });
    return {
      ayat_read: base.chapters.reduce((n, c) => n + c.read, 0),
      points: await points(base.verses),
      seconds: base.seconds,
      chapters: base.chapters,
    };
  });

  app.post('/learners/:id/reading/time', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const b = parseInput(
      app,
      z
        .object({
          date: localDate.optional(),
          seconds: z.number().int().min(1).max(3600),
          request_id: z.uuid().optional(),
        })
        .strict(),
      req.body,
    );
    return db.asUser(user.id, async (q) => {
      await deps.ownLearner(q, id);
      // A buffered /reading/time replay must not add the same seconds twice. The
      // replay ledger stores the exact response and short-circuits the additive write.
      const { value } = await withReplay({
        q,
        learnerId: id,
        requestId: b.request_id,
        endpoint: 'reading-time',
        mutate: async () => {
          const today = deps.resolveToday(b.date, await deps.timezone(q, id));
          const { rows } = await q.query<{ seconds: number }>(
            `insert into reading_time (learner_id, local_date, seconds) values ($1, $2, $3)
             on conflict (learner_id, local_date) do update set seconds = reading_time.seconds + $3
             returning seconds`,
            [id, today, b.seconds],
          );
          return { date: today, seconds: rows[0]!.seconds };
        },
      });
      return value;
    });
  });
}
