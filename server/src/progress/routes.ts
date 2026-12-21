import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { literal, readTogether, type Db, type Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import { addDays, isValidDate, localToday } from './dates.js';
import { withReplay } from './replay.js';
import { addHifzDay } from './hifzDays.js';
import { chapterStrength, memorizingSince, milestones, type ProfileAyah } from './hifzProfile.js';
import { applyReview, applyStatus } from './revision.js';
import { readingRoutes } from './reading.js';
import { habitRoutes } from './habitRoutes.js';
import { planRoutes } from './planRoutes.js';
import { profileRoutes } from './profileRoutes.js';
import { vocabRoutes } from './vocab.js';
import { vocabRecordsRoutes } from './vocabRecordsRoutes.js';
import { reviewRoutes } from './reviewRoutes.js';
import { grammarLearnerRoutes, type GrammarCatalog } from '../grammar/routes.js';
import { wordPathRoutes } from './wordPath.js';
import { computeStreak, type Streak } from './streak.js';
import { streakBadges } from '../lessons/catalog.js';
import { awardBadges } from '../lessons/routes.js';
import {
  ayahPortion,
  firstCompleted,
  groupsDone,
  juzOfKeys,
  nextPosition,
  normalizePosition,
  pagePortion,
  wrapRange,
  type Way,
} from './portion.js';
import type { QuranMeta } from './quranMeta.js';
import { scopeTotal, targetProgress, type ProgressRow, type Target } from './target.js';
import { getActiveAlgorithmConfig } from './algorithmConfigStore.js';

export interface ProgressRouteDeps {
  db: Db;
  now?: () => Date;
  /** Quran structure for daily portions. null = content API not configured. */
  meta?: QuranMeta | null;
  /** Hand-authored and corpus-generated Grammar Items, built once in app.ts. */
  grammar: GrammarCatalog;
}

type DailyPortionSettings = {
  unit: string;
  amount: number;
  reminder_time: string | null;
  timezone: string;
  start_position: string | null;
  position: string | null;
  ways: 'read' | 'memorize' | 'either';
  memorize_unit: 'ayahs' | 'pages' | null;
  memorize_amount: number | null;
  memorize_start_position: string | null;
  memorize_position: string | null;
  include_adhkar: boolean;
};

/** The columns of `daily_portion_settings` the app sees. */
const SETTINGS_COLUMNS = `unit, amount, to_char(reminder_time, 'HH24:MI') as reminder_time, timezone,
  start_position, position, ways, memorize_unit, memorize_amount, memorize_start_position,
  memorize_position, include_adhkar`;

/** One day's row as the single-query read returns it. */
type DayRead = {
  d: string;
  amount_done: number;
  completed: boolean;
  completed_by: Way | null;
  memorize_done: number;
  portion_from: string | null;
  memorize_from: string | null;
  adhkar_morning: boolean;
  adhkar_evening: boolean;
};
/** What the views would otherwise ask the database for, when a caller has it already. */
type PortionRead = { day: DayRead | undefined; done: { k: string; way: Way }[] };

/** `groups` is the pages or juz a portion is made of, one list of keys each; null for ayahs. */
type DayPortion = { from: string; to: string; keys: string[]; groups: string[][] | null };

/** What one way asks of the day: how much, counted in what, and where it starts and has got to. */
type Slice = { unit: string; amount: number; start: string | null; position: string | null };

/** Default place to start memorizing: the beginning of the last juz, short surahs first. */
const DEFAULT_MEMORIZE_START = '78:1';

const waysOf = (s: DailyPortionSettings) => ({
  read: s.ways !== 'memorize' && s.unit !== 'minutes',
  memorize: s.ways !== 'read' && s.memorize_unit !== null && s.memorize_amount !== null,
});

const sliceOf = (s: DailyPortionSettings, way: Way): Slice =>
  way === 'read'
    ? { unit: s.unit, amount: s.amount, start: s.start_position, position: s.position }
    : {
        unit: s.memorize_unit ?? 'ayahs',
        amount: s.memorize_amount ?? 1,
        start: s.memorize_start_position ?? DEFAULT_MEMORIZE_START,
        position: s.memorize_position,
      };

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

const startPosition = z
  .string()
  .regex(/^(\d{1,3}:\d{1,3}|p:\d{1,3})$/)
  .nullable()
  .optional();

// Everything is optional: what is not sent keeps its stored value (the route checks the whole).
const dailyPortionBody = z
  .object({
    unit: z.enum(['ayahs', 'pages', 'minutes', 'juz']).optional(),
    amount: z.number().int().min(1).max(604).optional(),
    reminder_time: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .nullable()
      .optional(),
    timezone: z.string().min(1).max(64).optional(),
    start_position: startPosition,
    ways: z.enum(['read', 'memorize', 'either']).optional(),
    memorize_unit: z.enum(['ayahs', 'pages']).optional(),
    memorize_amount: z.number().int().min(1).max(50).optional(),
    memorize_start_position: startPosition,
    include_adhkar: z.boolean().optional(),
  })
  .strict();

const adhkarBody = z
  .object({
    slot: z.enum(['morning', 'evening']),
    date: localDate,
    request_id: z.uuid(),
  })
  .strict();

const doneBody = z
  .object({
    verse_key: verseKey.optional(),
    verse_keys: z.array(verseKey).min(1).max(300).optional(),
    way: z.enum(['read', 'memorize']).default('read'),
    date: localDate.optional(),
    request_id: z.uuid().optional(),
  })
  .strict()
  .refine((b) => (b.verse_key === undefined) !== (b.verse_keys === undefined), {
    message: 'send exactly one of verse_key and verse_keys',
  });

export async function progressRoutes(app: FastifyInstance, deps: ProgressRouteDeps) {
  const { db } = deps;
  const now = deps.now ?? (() => new Date());
  const meta = deps.meta ?? null;

  // Public, read-only: which algorithm version is driving the rules (spec §22).
  app.get('/algorithm-version', async () => ({ config: getActiveAlgorithmConfig() }));

  /** Ensures the learner belongs to the caller (RLS hides others' rows). */
  async function ownLearner(q: Queryable, id: string) {
    const { rowCount } = await q.query('select 1 from learners where id = $1', [id]);
    if (rowCount !== 1) throw app.httpErrors.notFound('Profile not found');
  }

  async function dailyPortionSettings(q: Queryable, learnerId: string) {
    const { rows } = await q.query<DailyPortionSettings>(
      `select ${SETTINGS_COLUMNS} from daily_portion_settings where learner_id = $1`,
      [learnerId],
    );
    return rows[0] ?? null;
  }

  /** The streak as of `today`, from the completed days. Writes nothing. */
  async function readStreak(q: Queryable, learnerId: string, today: string): Promise<Streak> {
    const { rows } = await q.query<{ d: string }>(
      `select to_char(local_date, 'YYYY-MM-DD') as d from daily_portion_days
        where learner_id = $1 and completed order by local_date`,
      [learnerId],
    );
    return computeStreak(
      rows.map((r) => r.d),
      today,
    );
  }

  async function recomputeStreak(q: Queryable, learnerId: string, today: string): Promise<Streak> {
    const streak = await readStreak(q, learnerId, today);
    await saveStreak(q, learnerId, streak);
    return streak;
  }

  async function saveStreak(q: Queryable, learnerId: string, streak: Streak): Promise<void> {
    await q.query(
      `insert into streaks (learner_id, current_length, longest_length, last_completed_date, grace_used_on, updated_at)
       values ($1, $2, $3, $4, $5, now())
       on conflict (learner_id) do update set current_length = $2, longest_length = $3,
         last_completed_date = $4, grace_used_on = $5, updated_at = now()`,
      [learnerId, streak.current, streak.longest, streak.lastCompleted, streak.graceUsedOn],
    );
  }

  /** The learner's local "today": from the client if plausible, else from their time zone. */
  function resolveToday(
    clientDate: string | undefined,
    tz: string | undefined,
    daysAhead = 2,
  ): string {
    const serverToday = localToday(tz ?? 'Africa/Lagos', now());
    if (!clientDate) return serverToday;
    // Allow for time zones and travel, but not arbitrary dates.
    if (clientDate < addDays(serverToday, -2) || clientDate > addDays(serverToday, daysAhead)) {
      throw app.httpErrors.badRequest('date is too far from today');
    }
    return clientDate;
  }

  await readingRoutes(app, {
    db,
    meta,
    ownLearner,
    timezone: async (q, id) => (await dailyPortionSettings(q, id))?.timezone,
    resolveToday,
  });
  await vocabRoutes(app, { db, ownLearner, resolveToday });
  await vocabRecordsRoutes(app, { db, ownLearner, resolveToday });
  await wordPathRoutes(app, { db, ownLearner, resolveToday });
  await reviewRoutes(app, {
    db,
    grammar: deps.grammar,
    ownLearner,
    resolveToday,
    timezone: async (q, id) => (await dailyPortionSettings(q, id))?.timezone,
  });
  await grammarLearnerRoutes(app, {
    db,
    catalog: deps.grammar,
    ownLearner,
    resolveToday,
    timezone: async (q, id) => (await dailyPortionSettings(q, id))?.timezone,
  });
  await habitRoutes(app, {
    db,
    now,
    ownLearner,
    resolveToday,
    timezone: async (q, id) => (await dailyPortionSettings(q, id))?.timezone,
  });
  await planRoutes(app, {
    db,
    now,
    ownLearner,
    resolveToday,
    timezone: async (q, id) => (await dailyPortionSettings(q, id))?.timezone,
  });
  await profileRoutes(app, {
    db,
    now,
    ownLearner,
    resolveToday,
    timezone: async (q, id) => (await dailyPortionSettings(q, id))?.timezone,
  });

  // ---- Daily Portion -------------------------------------------------------------------------------

  app.get('/learners/:id/daily-portion', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const q0 = parseInput(app, z.object({ date: localDate.optional() }), req.query);
    return db.asUser(user.id, async (q) => {
      // Today opens with this at every launch, so it reads everything in one statement rather
      // than one per table: each statement is a round trip to the database. "Today" depends on
      // the settings' time zone, so the days around now are fetched and the right one picked here.
      const at = now();
      const { rows } = await q.query<{
        own: boolean;
        settings: DailyPortionSettings | null;
        completed: string[];
        days: DayRead[];
        done: { d: string; k: string; way: Way }[];
        streak: {
          current: number;
          longest: number;
          last: string | null;
          grace: string | null;
        } | null;
      }>(
        `select
           exists(select 1 from learners where id = $1) as own,
           (select row_to_json(s) from (
              select ${SETTINGS_COLUMNS}
                from daily_portion_settings where learner_id = $1) s) as settings,
           (select coalesce(json_agg(to_char(local_date, 'YYYY-MM-DD') order by local_date), '[]'::json)
              from daily_portion_days where learner_id = $1 and completed) as completed,
           (select coalesce(json_agg(json_build_object(
                     'd', to_char(local_date, 'YYYY-MM-DD'), 'amount_done', amount_done,
                     'completed', completed, 'completed_by', completed_by,
                     'memorize_done', memorize_done, 'portion_from', portion_from,
                     'memorize_from', memorize_from, 'adhkar_morning', adhkar_morning,
                     'adhkar_evening', adhkar_evening)), '[]'::json)
              from daily_portion_days where learner_id = $1 and local_date between $2 and $3) as days,
           (select coalesce(json_agg(json_build_object(
                     'd', to_char(local_date, 'YYYY-MM-DD'), 'k', verse_key, 'way', way)), '[]'::json)
              from daily_portion_ayah_done where learner_id = $1 and local_date between $2 and $3) as done,
           (select json_build_object(
                     'current', current_length, 'longest', longest_length,
                     'last', to_char(last_completed_date, 'YYYY-MM-DD'),
                     'grace', to_char(grace_used_on, 'YYYY-MM-DD'))
              from streaks where learner_id = $1) as streak`,
        [id, addDays(localToday('UTC', at), -4), addDays(localToday('UTC', at), 4)],
      );
      const r = rows[0]!;
      if (!r.own) throw app.httpErrors.notFound('Profile not found');
      const today = resolveToday(q0.date, r.settings?.timezone);
      const streak = computeStreak(r.completed, today);
      const saved = r.streak;
      // The stored streak is rewritten only when it has changed, not on every read.
      if (
        !saved ||
        saved.current !== streak.current ||
        saved.longest !== streak.longest ||
        saved.last !== streak.lastCompleted ||
        saved.grace !== streak.graceUsedOn
      ) {
        await saveStreak(q, id, streak);
      }
      return dailyPortionView(q, id, r.settings, today, streak, {
        day: r.days.find((x) => x.d === today),
        done: r.done.filter((x) => x.d === today).map((x) => ({ k: x.k, way: x.way })),
      });
    });
  });

  /** Settings, today's progress, streak and (when they can be computed) today's slices. */
  async function dailyPortionView(
    q: Queryable,
    id: string,
    settings: DailyPortionSettings | null,
    today: string,
    streak: Streak,
    read?: PortionRead,
  ) {
    const day: DayRead | undefined = read
      ? read.day
      : (
          await q.query<DayRead>(
            `select amount_done, completed, completed_by, memorize_done, portion_from, memorize_from,
                    adhkar_morning, adhkar_evening
               from daily_portion_days where learner_id = $1 and local_date = $2`,
            [id, today],
          )
        ).rows[0];
    const slices: Record<Way, Awaited<ReturnType<typeof portionView>> | null> = {
      read: null,
      memorize: null,
    };
    let portion_error: 'content_unavailable' | undefined;
    if (settings) {
      const on = waysOf(settings);
      for (const way of ['read', 'memorize'] as const) {
        if (!on[way]) continue;
        try {
          const dp = meta ? await dayPortion(q, id, settings, way, today, meta, read) : null;
          if (!dp) portion_error = 'content_unavailable';
          else slices[way] = await portionView(q, id, today, way, dp, read?.done);
        } catch (err) {
          app.log.warn({ err }, 'daily portion unavailable');
          portion_error = 'content_unavailable';
        }
      }
    }
    return {
      settings,
      today: {
        date: today,
        amount_done: day?.amount_done ?? 0,
        completed: day?.completed ?? false,
        completed_by: day?.completed_by ?? null,
        memorize_done: day?.memorize_done ?? 0,
        adhkar_morning: day?.adhkar_morning ?? false,
        adhkar_evening: day?.adhkar_evening ?? false,
      },
      streak,
      portion: slices.read,
      memorize: slices.memorize,
      ...(portion_error ? { portion_error } : {}),
    };
  }

  async function portionView(
    q: Queryable,
    id: string,
    today: string,
    way: Way,
    dp: DayPortion,
    doneRead?: { k: string; way: Way }[],
  ) {
    const ticked = new Set(
      (
        doneRead ??
        (
          await q.query<{ k: string; way: Way }>(
            `select verse_key as k, way from daily_portion_ayah_done where learner_id = $1 and local_date = $2`,
            [id, today],
          )
        ).rows
      )
        .filter((r) => r.way === way)
        .map((r) => r.k),
    );
    const done = dp.keys.filter((k) => ticked.has(k));
    return {
      from: dp.from,
      to: dp.to,
      keys: dp.keys,
      total: dp.keys.length,
      done,
      remaining: dp.keys.length - done.length,
    };
  }

  /**
   * One way's portion for a date. The start is anchored on the day's row once the learner has
   * started that way, so advancing its position on completion does not change a finished day.
   */
  async function dayPortion(
    q: Queryable,
    id: string,
    s: DailyPortionSettings,
    way: Way,
    date: string,
    m: QuranMeta,
    read?: PortionRead,
  ): Promise<DayPortion | null> {
    const slice = sliceOf(s, way);
    if (slice.unit === 'minutes') return null;
    const counts = await m.verseCounts();
    const anchorColumn = way === 'read' ? 'portion_from' : 'memorize_from';
    const anchored = read
      ? ((way === 'read' ? read.day?.portion_from : read.day?.memorize_from) ?? null)
      : ((
          await q.query<{ anchor: string | null }>(
            `select ${anchorColumn} as anchor from daily_portion_days where learner_id = $1 and local_date = $2`,
            [id, date],
          )
        ).rows[0]?.anchor ?? null);
    const start = await resolveStart(anchored ?? slice.position ?? slice.start, m);
    if (slice.unit === 'ayahs') {
      const p = ayahPortion(start, slice.amount, counts);
      return { ...p, groups: null };
    }
    const first = slice.unit === 'juz' ? await m.juzOf(start) : await m.pageOf(start);
    const groups: string[][] = [];
    for (const n of wrapRange(first, slice.amount, slice.unit === 'juz' ? 30 : 604)) {
      groups.push(slice.unit === 'juz' ? await m.juzKeys(n) : await m.pageKeys(n));
    }
    return { ...pagePortion(groups), groups };
  }

  /** A stored position (`c:v`, `p:N` or null) as a valid `c:v` start key. */
  async function resolveStart(raw: string | null, m: QuranMeta): Promise<string> {
    const counts = await m.verseCounts();
    const pageStart = raw ? /^p:(\d{1,3})$/.exec(raw) : null;
    if (pageStart) {
      const page = Number(pageStart[1]);
      raw = page >= 1 && page <= 604 ? ((await m.pageKeys(page))[0] ?? null) : null;
    }
    return normalizePosition(raw, counts);
  }

  /** The first key of the portion a stored position would produce (page or juz start for those). */
  async function portionStartFor(raw: string | null, unit: string, m: QuranMeta): Promise<string> {
    const start = await resolveStart(raw, m);
    if (unit === 'pages') return (await m.pageKeys(await m.pageOf(start)))[0] ?? start;
    if (unit === 'juz') return (await m.juzKeys(await m.juzOf(start)))[0] ?? start;
    return start;
  }

  app.post('/learners/:id/daily-portion/done', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const b = parseInput(app, doneBody, req.body);
    // "01:002" and "1:2" are the same ayah; a key sent twice is one tick.
    const keys = [
      ...new Set(
        (b.verse_keys ?? [b.verse_key!]).map((k) => {
          const [c, v] = k.split(':').map(Number);
          return `${c}:${v}`;
        }),
      ),
    ];
    const way: Way = b.way;
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      // Serialize done taps per learner so concurrent last taps see each other's rows.
      await q.query('select pg_advisory_xact_lock(hashtext($1))', [id]);
      // A buffered /daily-portion/done replay must not re-award badges or advance the position.
      // withReplay short-circuits when request_id repeats; with no id it just runs once.
      const { value } = await withReplay({
        q,
        learnerId: id,
        requestId: b.request_id,
        endpoint: 'daily-portion-done',
        mutate: async () => {
          const settings = await dailyPortionSettings(q, id);
          if (!settings) throw app.httpErrors.conflict('Set a daily goal first');
          const today = resolveToday(b.date, settings.timezone);
          if (!waysOf(settings)[way]) {
            throw app.httpErrors.badRequest(
              way === 'read' && settings.unit === 'minutes'
                ? "verse_key not in today's portion"
                : `this Daily Portion is not completed by ${way === 'read' ? 'reading' : 'memorizing'}`,
            );
          }
          let dp: DayPortion | null = null;
          try {
            dp = meta ? await dayPortion(q, id, settings, way, today, meta) : null;
          } catch (err) {
            app.log.warn({ err }, 'daily portion unavailable');
          }
          if (!dp) throw app.httpErrors.serviceUnavailable('Quran content is unavailable');
          const inSlice = new Set(dp.keys);
          if (!keys.every((k) => inSlice.has(k))) {
            throw app.httpErrors.badRequest("verse_key not in today's portion");
          }
          const { rows: fresh } = await q.query<{ verse_key: string }>(
            `insert into daily_portion_ayah_done (learner_id, local_date, verse_key, way)
             select $1, $2, unnest($3::text[]), $4
             on conflict do nothing returning verse_key`,
            [id, today, keys, way],
          );
          const { rows: doneRows } = await q.query<{ verse_key: string }>(
            `select verse_key from daily_portion_ayah_done
              where learner_id = $1 and local_date = $2 and way = $3`,
            [id, today, way],
          );
          const doneSet = new Set(doneRows.map((r) => r.verse_key));
          const doneCount = dp.keys.filter((k) => doneSet.has(k)).length;
          const allDone = doneCount === dp.keys.length;
          const amountDone = dp.groups ? groupsDone(dp.groups, doneSet) : doneCount;
          const { rows: before } = await q.query<{ completed_by: Way | null }>(
            `select completed_by from daily_portion_days where learner_id = $1 and local_date = $2`,
            [id, today],
          );
          // The way that finishes the day first keeps it; the other way is then only extra.
          const by = firstCompleted(before[0]?.completed_by ?? null, {
            read: way === 'read' && allDone,
            memorize: way === 'memorize' && allDone,
          });
          await q.query(
            `insert into daily_portion_days
               (learner_id, local_date, amount_done, memorize_done, completed, completed_by,
                portion_from, memorize_from, memorize_finished)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $10)
             on conflict (learner_id, local_date) do update set
               memorize_finished = daily_portion_days.memorize_finished or $10,
               amount_done = case when $9 = 'read' then $3 else daily_portion_days.amount_done end,
               memorize_done = case when $9 = 'memorize' then $4 else daily_portion_days.memorize_done end,
               completed = daily_portion_days.completed or $5,
               completed_by = coalesce(daily_portion_days.completed_by, $6),
               portion_from = coalesce(daily_portion_days.portion_from, $7),
               memorize_from = coalesce(daily_portion_days.memorize_from, $8)`,
            [
              id,
              today,
              way === 'read' ? amountDone : 0,
              way === 'memorize' ? amountDone : 0,
              by !== null,
              by,
              way === 'read' ? dp.from : null,
              way === 'memorize' ? dp.from : null,
              way,
              way === 'memorize' && allDone,
            ],
          );
          const streak = await recomputeStreak(q, id, today);
          const newBadges = allDone ? await awardBadges(q, id, streakBadges(streak.current)) : [];
          // Advance only while the stored position still yields this portion's start, so a
          // finished portion advances once even if the day was already completed via /daily-portion/log,
          // and a re-tap on an older day never moves the position back. For page and juz portions the
          // position may sit mid-page, so compare the start of its page or juz.
          const slice = sliceOf(settings, way);
          if (
            allDone &&
            (await portionStartFor(slice.position ?? slice.start, slice.unit, meta!)) === dp.from
          ) {
            const next = nextPosition(dp.to, await meta!.verseCounts());
            await q.query(
              `update daily_portion_settings set ${way === 'read' ? 'position' : 'memorize_position'} = $2,
                      updated_at = now() where learner_id = $1`,
              [id, next],
            );
            if (way === 'read') settings.position = next;
            else settings.memorize_position = next;
          }
          if (way === 'memorize') {
            await startLearning(
              q,
              id,
              fresh.map((r) => r.verse_key),
              today,
            );
          }
          return {
            ...(await dailyPortionView(q, id, settings, today, streak)),
            new_badges: newBadges,
          };
        },
      });
      return value;
    });
  });

  // Morning or evening adhkar done. Only ever turns a slot on; it neither completes the day nor
  // touches the portion, and a replayed request_id answers from the ledger.
  app.post('/learners/:id/daily-portion/adhkar', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const b = parseInput(app, adhkarBody, req.body);
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      await q.query('select pg_advisory_xact_lock(hashtext($1))', [id]);
      const { value } = await withReplay({
        q,
        learnerId: id,
        requestId: b.request_id,
        endpoint: 'daily-portion-adhkar',
        mutate: async () => {
          const settings = await dailyPortionSettings(q, id);
          // A late tick (offline outbox) may name a past day; a day ahead covers time-zone skew.
          const today = resolveToday(b.date, settings?.timezone, 1);
          const column = b.slot === 'morning' ? 'adhkar_morning' : 'adhkar_evening';
          await q.query(
            `insert into daily_portion_days (learner_id, local_date, ${column})
             values ($1, $2, true)
             on conflict (learner_id, local_date) do update set ${column} = true`,
            [id, today],
          );
          // Read only: the mark never completes a day, and the date may be a past one, so
          // recomputing against it would save a shorter streak than the real one.
          const realToday = localToday(settings?.timezone ?? 'Africa/Lagos', now());
          const streak = await readStreak(q, id, today > realToday ? today : realToday);
          return dailyPortionView(q, id, settings, today, streak);
        },
      });
      return value;
    });
  });

  /**
   * Memorizing an ayah starts it: a new or untracked one becomes `learning`, one the Learner already
   * knows is left alone. Each newly ticked ayah counts once in that day's `hifz_days`.
   */
  async function startLearning(q: Queryable, id: string, keys: string[], today: string) {
    if (keys.length === 0) return;
    const { rows } = await q.query<{ verse_key: string; status: string }>(
      `select verse_key, status from ayah_progress where learner_id = $1 and verse_key = any($2::text[])`,
      [id, keys],
    );
    const was = new Map(rows.map((r) => [r.verse_key, r.status]));
    const starting = keys.filter((k) => !was.has(k) || was.get(k) === 'new');
    if (starting.length > 0) {
      // A few lookups tell the juz of all of them, whatever order the client sends them in.
      const juzs = await juzOfKeys(starting, (k) => meta!.juzOf(k));
      const schedule = applyStatus('learning', today);
      for (const key of starting) {
        await q.query(
          `insert into ayah_progress (learner_id, verse_key, chapter, juz, status, box, next_review_on, updated_at)
           values ($1, $2, $3, $4, 'learning', $5, $6, now())
           on conflict (learner_id, verse_key) do update set status = 'learning', juz = $4,
             box = $5, next_review_on = $6, memorized_at = null, updated_at = now()
           where ayah_progress.status = 'new'`,
          [
            id,
            key,
            Number(key.split(':')[0]),
            juzs.get(key),
            schedule.box,
            schedule.next_review_on,
          ],
        );
      }
    }
    await addHifzDay(q, id, today, keys.length, (m) => app.log.warn(m));
  }

  app.put('/learners/:id/daily-portion', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    // The Daily Portion decides when a child's Quran Lock opens, so only the Parent sets it:
    // a Child Device that could make it "5 minutes" would have a lock that never locks.
    if (req.child) {
      return reply.status(403).send({
        error: { code: 'parent_only', message: 'Only a parent can change the Daily Portion' },
      });
    }
    const b = parseInput(app, dailyPortionBody, req.body);
    if (b.timezone && !isValidTimeZone(b.timezone))
      throw app.httpErrors.badRequest('unknown time zone');
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      // What is not sent keeps its stored value.
      const was = await dailyPortionSettings(q, id);
      const ways = b.ways ?? was?.ways ?? 'read';
      const memorizeUnit = b.memorize_unit ?? was?.memorize_unit ?? null;
      const memorizeAmount = b.memorize_amount ?? was?.memorize_amount ?? null;
      if (ways !== 'read' && (memorizeUnit === null || memorizeAmount === null)) {
        throw app.httpErrors.badRequest(
          'memorize_unit and memorize_amount are required to memorize',
        );
      }
      if (
        memorizeUnit &&
        memorizeAmount !== null &&
        memorizeAmount > (memorizeUnit === 'pages' ? 10 : 50)
      ) {
        throw app.httpErrors.badRequest(`memorize_amount is too large for ${memorizeUnit}`);
      }
      // A Learner who only memorizes may leave the reading goal out; the row still needs one.
      let unit = b.unit ?? was?.unit ?? null;
      let amount = b.amount ?? was?.amount ?? null;
      if (ways === 'memorize') {
        unit ??= 'ayahs';
        amount ??= 1;
      }
      if (unit === null || amount === null) {
        throw app.httpErrors.badRequest('unit and amount are required');
      }
      if (unit === 'juz' && amount > 30)
        throw app.httpErrors.badRequest('juz amount is at most 30');
      // A provided start that differs from the stored one restarts the position; an omitted one
      // leaves both the start and the position alone. Memorizing starts at DEFAULT_MEMORIZE_START.
      const start =
        b.start_position !== undefined ? b.start_position : (was?.start_position ?? null);
      const position =
        b.start_position !== undefined && (was?.start_position ?? null) !== start
          ? null
          : (was?.position ?? null);
      let memorizeStart =
        b.memorize_start_position !== undefined
          ? b.memorize_start_position
          : (was?.memorize_start_position ?? null);
      if (ways !== 'read') memorizeStart ??= DEFAULT_MEMORIZE_START;
      const memorizePosition =
        (was?.memorize_start_position ?? null) !== memorizeStart
          ? null
          : (was?.memorize_position ?? null);
      await q.query(
        `insert into daily_portion_settings
           (learner_id, unit, amount, reminder_time, timezone, start_position, position, ways,
            memorize_unit, memorize_amount, memorize_start_position, memorize_position, include_adhkar, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, now())
         on conflict (learner_id) do update set unit = $2, amount = $3, reminder_time = $4,
           timezone = $5, start_position = $6, position = $7, ways = $8, memorize_unit = $9,
           memorize_amount = $10, memorize_start_position = $11, memorize_position = $12,
           include_adhkar = $13, updated_at = now()`,
        [
          id,
          unit,
          amount,
          b.reminder_time !== undefined ? b.reminder_time : (was?.reminder_time ?? null),
          b.timezone ?? was?.timezone ?? 'Africa/Lagos',
          start,
          position,
          ways,
          memorizeUnit,
          memorizeAmount,
          memorizeStart,
          memorizePosition,
          b.include_adhkar ?? was?.include_adhkar ?? false,
        ],
      );
      return { settings: await dailyPortionSettings(q, id) };
    });
  });

  app.post('/learners/:id/daily-portion/log', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const b = parseInput(
      app,
      z
        .object({
          date: localDate.optional(),
          amount: z.number().int().min(-604).max(604),
          request_id: z.uuid().optional(),
        })
        .strict(),
      req.body,
    );
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      const settings = await dailyPortionSettings(q, id);
      if (!settings) throw app.httpErrors.conflict('Set a daily goal first');
      // A buffered /daily-portion/log replay must not add the same amount twice (additive counter).
      const { value } = await withReplay({
        q,
        learnerId: id,
        requestId: b.request_id,
        endpoint: 'daily-portion-log',
        mutate: async () => {
          const today = resolveToday(b.date, settings.timezone);
          // Reading only counts toward the day when reading is a way of completing it. A day whose
          // memorize slice was finished (first, or after reading finished it) stays finished
          // whatever is logged: undoing reading then leaves it completed by memorizing.
          const readCounts = settings.ways !== 'memorize';
          const memorizeCounts = settings.ways !== 'read';
          const { rows } = await q.query<{ amount_done: number; completed: boolean }>(
            `insert into daily_portion_days (learner_id, local_date, amount_done, completed, completed_by)
             values ($1, $2, greatest($3, 0), $5 and greatest($3, 0) >= $4,
                     case when $5 and greatest($3, 0) >= $4 then 'read' end)
             on conflict (learner_id, local_date) do update set
               amount_done = greatest(daily_portion_days.amount_done + $3, 0),
               completed = daily_portion_days.completed_by is not distinct from 'memorize'
                 or ($6 and daily_portion_days.memorize_finished)
                 or ($5 and greatest(daily_portion_days.amount_done + $3, 0) >= $4),
               completed_by = case
                 when daily_portion_days.completed_by = 'memorize' then 'memorize'
                 when $5 and greatest(daily_portion_days.amount_done + $3, 0) >= $4
                   then coalesce(daily_portion_days.completed_by, 'read')
                 when $6 and daily_portion_days.memorize_finished then 'memorize'
                 else null end
             returning amount_done, completed, completed_by`,
            [id, today, b.amount, settings.amount, readCounts, memorizeCounts],
          );
          const streak = await recomputeStreak(q, id, today);
          const newBadges = await awardBadges(q, id, streakBadges(streak.current));
          return { today: { date: today, ...rows[0] }, streak, new_badges: newBadges };
        },
      });
      return value;
    });
  });

  app.get('/learners/:id/daily-portion/history', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const r = parseInput(app, z.object({ from: localDate, to: localDate }), req.query);
    if (r.from > r.to || r.from < addDays(r.to, -400)) {
      throw app.httpErrors.badRequest('invalid date range (max 400 days)');
    }
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      const { rows } = await q.query(
        `select to_char(local_date, 'YYYY-MM-DD') as date, amount_done, completed, completed_by from daily_portion_days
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
        `select verse_key, chapter, juz, status, box, to_char(next_review_on, 'YYYY-MM-DD') as next_review_on,
              to_char(last_reviewed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as last_reviewed_at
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
      const keys = b.items.map((item) => item.verse_key);
      const { rows: before } = await q.query<{ verse_key: string; status: string }>(
        `select verse_key, status from ayah_progress where learner_id = $1 and verse_key = any($2::text[])`,
        [id, keys],
      );
      const was = new Map(before.map((r) => [r.verse_key, r.status]));
      // Only a change into learning or memorized is practice; re-posting or un-marking is not.
      const practised =
        b.status === 'learning' || b.status === 'memorized'
          ? new Set(keys.filter((k) => was.get(k) !== b.status)).size
          : 0;
      for (const item of b.items) {
        const chapter = Number(item.verse_key.split(':')[0]);
        await q.query(
          `insert into ayah_progress (learner_id, verse_key, chapter, juz, status, box, next_review_on, updated_at, memorized_at)
           values ($1, $2, $3, $4, $5, $6, $7, now(), case when $5 = 'memorized' then now() end)
           on conflict (learner_id, verse_key) do update set status = $5, juz = $4,
             box = case when ayah_progress.status = $5 then ayah_progress.box else $6 end,
             next_review_on = case when ayah_progress.status = $5 then ayah_progress.next_review_on else $7 end,
             memorized_at = case
               when $5 = 'memorized' and ayah_progress.status is distinct from 'memorized' then now()
               when $5 = 'memorized' then ayah_progress.memorized_at
               else null end,
             updated_at = now()`,
          [id, item.verse_key, chapter, item.juz, b.status, schedule.box, schedule.next_review_on],
        );
      }
      await addHifzDay(q, id, today, practised, (m) => req.log.warn(m));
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
      const who = literal(id);
      // The ownership check and the due ayat in one trip.
      const [own, due] = await readTogether(q, [
        `select 1 from learners where id = ${who}`,
        `select verse_key, chapter, juz, box, to_char(next_review_on, 'YYYY-MM-DD') as next_review_on
           from ayah_progress
          where learner_id = ${who} and status = 'memorized' and next_review_on <= ${literal(today)}::date
          order by next_review_on, chapter, split_part(verse_key, ':', 2)::int
          limit 200`,
      ]);
      if (own!.rowCount !== 1) throw app.httpErrors.notFound('Profile not found');
      const rows = due!.rows;
      return { date: today, due: rows };
    });
  });

  app.post('/learners/:id/hifz/:verse/review', async (req) => {
    const user = currentUser(req);
    const p = parseInput(app, z.object({ id: z.uuid(), verse: verseKey }), req.params);
    const b = parseInput(
      app,
      z
        .object({
          result: z.enum(['good', 'hard']),
          date: localDate.optional(),
          request_id: z.uuid().optional(),
        })
        .strict(),
      req.body,
    );
    const today = resolveToday(b.date, undefined);
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, p.id);
      // A buffered replay must not advance the memorization box twice.
      const { value } = await withReplay({
        q,
        learnerId: p.id,
        requestId: b.request_id,
        endpoint: 'hifz-review',
        mutate: async () => {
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
          await addHifzDay(q, p.id, today, 1, (m) => req.log.warn(m));
          return { verse_key: p.verse, ...s };
        },
      });
      return value;
    });
  });

  // ---- Memorization target -----------------------------------------------------------------

  const chapter = z.number().int().min(1).max(114);
  const targetBody = z
    .object({
      scope: z.enum(['juz', 'surahs']),
      juz: juz.optional(),
      from_chapter: chapter.optional(),
      to_chapter: chapter.optional(),
      weekly_pace: z.number().int().min(1).max(50).optional(),
    })
    .strict()
    .superRefine((b, ctx) => {
      const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
      if (b.scope === 'juz') {
        if (b.juz === undefined) issue('juz is required for a juz target');
        if (b.from_chapter !== undefined || b.to_chapter !== undefined)
          issue('chapters are not allowed for a juz target');
      } else {
        if (b.from_chapter === undefined || b.to_chapter === undefined)
          issue('from_chapter and to_chapter are required for a surahs target');
        else if (b.from_chapter > b.to_chapter) issue('from_chapter must not exceed to_chapter');
        if (b.juz !== undefined) issue('juz is not allowed for a surahs target');
      }
    });

  async function targetResponse(q: Queryable, id: string) {
    const { rows } = await q.query<Target>(
      `select scope, juz, from_chapter, to_chapter, weekly_pace
         from memorization_targets where learner_id = $1`,
      [id],
    );
    const target = rows[0];
    if (!target) return { target: null };
    if (!meta) throw app.httpErrors.serviceUnavailable('Quran data is not available');
    const total = scopeTotal(target, await meta.verseCounts());
    const progress = await q.query<ProgressRow>(
      `select verse_key, chapter, status, memorized_at from ayah_progress
        where learner_id = $1 and status = 'memorized'`,
      [id],
    );
    return { target, progress: targetProgress(target, progress.rows, total, now()) };
  }

  app.get('/learners/:id/hifz/target', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      return targetResponse(q, id);
    });
  });

  app.put('/learners/:id/hifz/target', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const b = parseInput(app, targetBody, req.body);
    if (!meta) throw app.httpErrors.serviceUnavailable('Quran data is not available');
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      await q.query(
        `insert into memorization_targets (learner_id, scope, juz, from_chapter, to_chapter, weekly_pace, updated_at)
         values ($1, $2, $3, $4, $5, $6, now())
         on conflict (learner_id) do update set scope = $2, juz = $3, from_chapter = $4,
           to_chapter = $5, weekly_pace = $6, updated_at = now()`,
        [
          id,
          b.scope,
          b.juz ?? null,
          b.from_chapter ?? null,
          b.to_chapter ?? null,
          b.weekly_pace ?? null,
        ],
      );
      return targetResponse(q, id);
    });
  });

  app.delete('/learners/:id/hifz/target', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    await db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      await q.query('delete from memorization_targets where learner_id = $1', [id]);
    });
    return reply.code(204).send();
  });

  const profileQuery = z
    .object({ date: localDate.optional(), from: localDate, to: localDate })
    .strict()
    .refine((r) => r.from <= r.to && r.to <= addDays(r.from, 30), {
      message: 'from must be on or before to, at most 31 days apart',
    });

  // Your memorizing: practice days in a month, strength per surah, and milestones.
  app.get('/learners/:id/hifz/profile', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const r = parseInput(app, profileQuery, req.query);
    const today = resolveToday(r.date, undefined);
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      if (!meta) throw app.httpErrors.serviceUnavailable('Quran data is not available');
      const verseCounts = await meta.verseCounts();
      const iso = (col: string) =>
        `to_char(${col} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
      const { rows } = await q.query<ProfileAyah & { last_reviewed_at: string | null }>(
        `select verse_key, chapter, status, box, to_char(next_review_on, 'YYYY-MM-DD') as next_review_on,
                ${iso('memorized_at')} as memorized_at, ${iso('updated_at')} as updated_at,
                ${iso('last_reviewed_at')} as last_reviewed_at
           from ayah_progress
          where learner_id = $1 and status in ('learning', 'memorized')`,
        [id],
      );
      const days = await q.query<{ date: string; ayat: number }>(
        `select to_char(day, 'YYYY-MM-DD') as date, ayat from hifz_days
          where learner_id = $1 and day between $2 and $3 and ayat > 0
          order by day`,
        [id, r.from, r.to],
      );
      const total = await q.query<{ n: number }>(
        `select count(*)::int as n from hifz_days where learner_id = $1 and ayat > 0`,
        [id],
      );

      const strength = chapterStrength(rows, today);
      const byChapter = new Map<
        number,
        { chapter: number; memorized: number; learning: number; last_reviewed_at: string | null }
      >();
      for (const row of rows) {
        const c = byChapter.get(row.chapter) ?? {
          chapter: row.chapter,
          memorized: 0,
          learning: 0,
          last_reviewed_at: null,
        };
        if (row.status === 'memorized') c.memorized += 1;
        else c.learning += 1;
        if (
          row.last_reviewed_at &&
          (!c.last_reviewed_at || row.last_reviewed_at > c.last_reviewed_at)
        ) {
          c.last_reviewed_at = row.last_reviewed_at;
        }
        byChapter.set(row.chapter, c);
      }
      const chapters = [...byChapter.values()]
        .sort((a, b) => a.chapter - b.chapter)
        .map((c) => ({ ...c, strength: strength[c.chapter] ?? null }));

      return {
        since: memorizingSince(rows),
        days_total: total.rows[0]?.n ?? 0,
        days: days.rows,
        chapters,
        milestones: milestones(rows, verseCounts),
      };
    });
  });

  app.get('/learners/:id/hifz/summary', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    return db.asUser(user.id, async (q) => {
      await ownLearner(q, id);
      const byChapter = await q.query(
        `select chapter, count(*) filter (where status = 'learning')::int as learning,
                count(*) filter (where status = 'memorized')::int as memorized,
                to_char(max(last_reviewed_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as last_reviewed_at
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
