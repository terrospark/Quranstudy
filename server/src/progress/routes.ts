import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db, Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import { addDays, isValidDate, localToday } from './dates.js';
import { applyReview, applyStatus } from './revision.js';
import { computeStreak, type Streak } from './streak.js';
import { streakBadges } from '../lessons/catalog.js';
import { awardBadges } from '../lessons/routes.js';

export interface ProgressRouteDeps {
  db: Db;
  now?: () => Date;
}

const learnerParams = z.object({ id: z.uuid() });
const verseKey = z
  .string()
  .regex(/^\d{1,3}:\d{1,3}$/)
  .refine((k) => {
    const [c, v] = k.split(':').map(Number);
    return c! >= 1 && c! <= 114 && v! >= 1 && v! <= 286;
  }, 'invalid verse key');
const localDate = z.string().refine(isValidDate, 'date must be YYYY-MM-DD');
const status = z.enum(['new', 'learning', 'memorized']);
const juz = z.number().int().min(1).max(30);

const wirdBody = z
  .object({
    unit: z.enum(['ayahs', 'pages', 'minutes']),
    amount: z.number().int().min(1).max(604),
    reminder_time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .nullable()
      .optional(),
    timezone: z.string().min(1).max(64).optional(),
    start_position: z
      .string()
      .regex(/^(\d{1,3}:\d{1,3}|p:\d{1,3})$/)
      .nullable()
      .optional(),
  })
  .strict();

export async function progressRoutes(app: FastifyInstance, deps: ProgressRouteDeps) {
  const { db } = deps;
  const now = deps.now ?? (() => new Date());

  /** Ensures the learner belongs to the caller (RLS hides others' rows). */
  async function ownLearner(q: Queryable, id: string) {
    const { rowCount } = await q.query('select 1 from learners where id = $1', [id]);
    if (rowCount !== 1) throw app.httpErrors.notFound('Profile not found');
  }

  async function wirdSettings(q: Queryable, learnerId: string) {
    const { rows } = await q.query<{
      unit: string;
      amount: number;
      reminder_time: string | null;
      timezone: string;
      start_position: string | null;
    }>(
      `select unit, amount, to_char(reminder_time, 'HH24:MI') as reminder_time, timezone, start_position
         from wird_settings where learner_id = $1`,
      [learnerId],
    );
    return rows[0] ?? null;
  }

  async function recomputeStreak(q: Queryable, learnerId: string, today: string): Promise<Streak> {
    const { rows } = await q.query<{ d: string }>(
      `select to_char(local_date, 'YYYY-MM-DD') as d from wird_days
        where learner_id = $1 and completed order by local_date`,
      [learnerId],
    );
    const streak = computeStreak(
      rows.map((r) => r.d),
      today,
    );
    await q.query(
      `insert into streaks (learner_id, current_length, longest_length, last_completed_date, grace_used_on, updated_at)
       values ($1, $2, $3, $4, $5, now())
       on conflict (learner_id) do update set current_length = $2, longest_length = $3,
         last_completed_date = $4, grace_used_on = $5, updated_at = now()`,
      [learnerId, streak.current, streak.longest, streak.lastCompleted, streak.graceUsedOn],
    );
    return streak;
  }

  /** The learner's local "today": from the client if plausible, else from their time zone. */
  function resolveToday(clientDate: string | undefined, tz: string | undefined): string {
    const serverToday = localToday(tz ?? 'Africa/Lagos', now());
    if (!clientDate) return serverToday;
    // Allow for time zones and travel, but not arbitrary dates.
    if (clientDate < addDays(serverToday, -2) || clientDate > addDays(serverToday, 2)) {
      throw app.httpErrors.badRequest('date is too far from today');
    }
    return clientDate;
  }

  // ---- Wird -------------------------------------------------------------------------------

  app.get('/learners/:id/wird', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const q0 = parseInput(app, z.object({ date: localDate.optional() }), req.query);
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      const settings = await wirdSettings(q, id);
      const today = resolveToday(q0.date, settings?.timezone);
      const { rows } = await q.query(
        `select amount_done, completed from wird_days where learner_id = $1 and local_date = $2`,
        [id, today],
      );
      const streak = await recomputeStreak(q, id, today);
      return {
        settings,
        today: {
          date: today,
          amount_done: rows[0]?.amount_done ?? 0,
          completed: rows[0]?.completed ?? false,
        },
        streak,
      };
    });
  });

  app.put('/learners/:id/wird', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const b = parseInput(app, wirdBody, req.body);
    if (b.timezone && !isValidTimeZone(b.timezone))
      throw app.httpErrors.badRequest('unknown time zone');
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      await q.query(
        `insert into wird_settings (learner_id, unit, amount, reminder_time, timezone, start_position, updated_at)
         values ($1, $2, $3, $4, coalesce($5, 'Africa/Lagos'), $6, now())
         on conflict (learner_id) do update set unit = $2, amount = $3, reminder_time = $4,
           timezone = coalesce($5, wird_settings.timezone), start_position = $6, updated_at = now()`,
        [
          id,
          b.unit,
          b.amount,
          b.reminder_time ?? null,
          b.timezone ?? null,
          b.start_position ?? null,
        ],
      );
      return { settings: await wirdSettings(q, id) };
    });
  });

  app.post('/learners/:id/wird/log', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const b = parseInput(
      app,
      z
        .object({ date: localDate.optional(), amount: z.number().int().min(-604).max(604) })
        .strict(),
      req.body,
    );
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      const settings = await wirdSettings(q, id);
      if (!settings) throw app.httpErrors.conflict('Set a daily wird first');
      const today = resolveToday(b.date, settings.timezone);
      const { rows } = await q.query<{ amount_done: number; completed: boolean }>(
        `insert into wird_days (learner_id, local_date, amount_done, completed)
         values ($1, $2, greatest($3, 0), greatest($3, 0) >= $4)
         on conflict (learner_id, local_date) do update set
           amount_done = greatest(wird_days.amount_done + $3, 0),
           completed = greatest(wird_days.amount_done + $3, 0) >= $4
         returning amount_done, completed`,
        [id, today, b.amount, settings.amount],
      );
      const streak = await recomputeStreak(q, id, today);
      const newBadges = await awardBadges(q, id, streakBadges(streak.current));
      return { today: { date: today, ...rows[0] }, streak, new_badges: newBadges };
    });
  });

  app.get('/learners/:id/wird/history', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const r = parseInput(app, z.object({ from: localDate, to: localDate }), req.query);
    if (r.from > r.to || r.from < addDays(r.to, -400)) {
      throw app.httpErrors.badRequest('invalid date range (max 400 days)');
    }
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      const { rows } = await q.query(
        `select to_char(local_date, 'YYYY-MM-DD') as date, amount_done, completed from wird_days
          where learner_id = $1 and local_date between $2 and $3 order by local_date`,
        [id, r.from, r.to],
      );
      return { days: rows };
    });
  });

  // ---- Memorization (hifz) -----------------------------------------------------------------

  app.get('/learners/:id/hifz', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const f = parseInput(
      app,
      z.object({
        chapter: z.coerce.number().int().min(1).max(114).optional(),
        juz: z.coerce.number().int().min(1).max(30).optional(),
      }),
      req.query,
    );
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      const { rows } = await q.query(
        `select verse_key, chapter, juz, status, box, to_char(next_review_on, 'YYYY-MM-DD') as next_review_on
           from ayah_progress
          where learner_id = $1 and ($2::int is null or chapter = $2) and ($3::int is null or juz = $3)`,
        [id, f.chapter ?? null, f.juz ?? null],
      );
      return { ayahs: rows };
    });
  });

  const setStatusBody = z
    .object({
      status,
      date: localDate.optional(),
      items: z
        .array(z.object({ verse_key: verseKey, juz }).strict())
        .min(1)
        .max(300),
    })
    .strict();

  app.post('/learners/:id/hifz', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const b = parseInput(app, setStatusBody, req.body);
    const today = resolveToday(b.date, undefined);
    const schedule = applyStatus(b.status, today);
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      for (const item of b.items) {
        const chapter = Number(item.verse_key.split(':')[0]);
        await q.query(
          `insert into ayah_progress (learner_id, verse_key, chapter, juz, status, box, next_review_on, updated_at)
           values ($1, $2, $3, $4, $5, $6, $7, now())
           on conflict (learner_id, verse_key) do update set status = $5, juz = $4,
             box = case when ayah_progress.status = $5 then ayah_progress.box else $6 end,
             next_review_on = case when ayah_progress.status = $5 then ayah_progress.next_review_on else $7 end,
             updated_at = now()`,
          [id, item.verse_key, chapter, item.juz, b.status, schedule.box, schedule.next_review_on],
        );
      }
      const newBadges =
        b.status === 'memorized' ? await awardBadges(q, id, ['first_memorized']) : [];
      return { updated: b.items.length, new_badges: newBadges };
    });
  });

  app.get('/learners/:id/hifz/due', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const r = parseInput(app, z.object({ date: localDate.optional() }), req.query);
    const today = resolveToday(r.date, undefined);
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      const { rows } = await q.query(
        `select verse_key, chapter, juz, box, to_char(next_review_on, 'YYYY-MM-DD') as next_review_on
           from ayah_progress
          where learner_id = $1 and status = 'memorized' and next_review_on <= $2
          order by next_review_on, chapter, split_part(verse_key, ':', 2)::int
          limit 200`,
        [id, today],
      );
      return { date: today, due: rows };
    });
  });

  app.post('/learners/:id/hifz/:verse/review', async (req) => {
    const user = currentUser(req);
    const p = parseInput(app, z.object({ id: z.uuid(), verse: verseKey }), req.params);
    const b = parseInput(
      app,
      z.object({ result: z.enum(['good', 'hard']), date: localDate.optional() }).strict(),
      req.body,
    );
    const today = resolveToday(b.date, undefined);
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, p.id);
      const { rows } = await q.query<{ box: number }>(
        `select box from ayah_progress where learner_id = $1 and verse_key = $2 and status = 'memorized'`,
        [p.id, p.verse],
      );
      if (!rows[0]) throw app.httpErrors.notFound('This ayah is not marked as memorized');
      const s = applyReview(rows[0].box, b.result, today);
      await q.query(
        `update ayah_progress set box = $3, next_review_on = $4, last_reviewed_at = now(), updated_at = now()
          where learner_id = $1 and verse_key = $2`,
        [p.id, p.verse, s.box, s.next_review_on],
      );
      return { verse_key: p.verse, ...s };
    });
  });

  app.get('/learners/:id/hifz/summary', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      const byChapter = await q.query(
        `select chapter, count(*) filter (where status = 'learning')::int as learning,
                count(*) filter (where status = 'memorized')::int as memorized
           from ayah_progress where learner_id = $1 group by chapter order by chapter`,
        [id],
      );
      const byJuz = await q.query(
        `select juz, count(*) filter (where status = 'learning')::int as learning,
                count(*) filter (where status = 'memorized')::int as memorized
           from ayah_progress where learner_id = $1 group by juz order by juz`,
        [id],
      );
      return { chapters: byChapter.rows, juzs: byJuz.rows };
    });
  });
}

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
