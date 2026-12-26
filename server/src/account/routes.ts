import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { QueryResult } from 'pg';
import { literal, readTogether, type Db } from '../db/db.js';
import type { Mailer } from '../email/mailer.js';
import { currentUser, parseInput } from '../http.js';
import { parentTryKey, revokeDevices } from '../child/devices.js';
import type { AppleRevoker } from '../auth/appleRevoke.js';

export interface DeviceSession {
  userId: string;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AuthAdmin {
  /** Deletes the user's login (Supabase Auth). */
  deleteUser(userId: string): Promise<void>;
  /** Creates a hidden login (no email, random password) for a child device and signs it in. */
  createDeviceSession(): Promise<DeviceSession>;
}

export interface AccountRouteDeps {
  db: Db;
  mailer: Mailer;
  authAdmin: AuthAdmin;
  /** Revokes Sign in with Apple on account deletion; absent until the Apple key is configured. */
  appleRevoker?: AppleRevoker;
  publicBaseUrl: string;
  policyVersion: string;
  now?: () => Date;
}

export const CONSENT_TOKEN_TTL_HOURS = 48;
export const MAX_CONSENT_REQUESTS_PER_HOUR = 3;
export const MAX_CHILDREN_PER_ACCOUNT = 10;

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

const LEVELS = [
  'cannot_read',
  'learning_letters',
  'reads_slowly',
  'reads_fluently',
  'memorizing',
] as const;
const GOALS = ['learn_to_read', 'understand', 'memorize', 'daily_reading'] as const;

const nickname = z
  .string()
  .trim()
  .min(1)
  .max(30)
  // Nicknames only: discourage full names, block links and markup.
  .refine((s) => !/[<>@/\\]|https?:/i.test(s), 'nickname contains characters that are not allowed');

const deleteAccountBody = z.object({
  /** One-time code from Apple's sheet, sent by the app when the person signed in with Apple. */
  apple_authorization_code: z.string().min(1).max(2048).optional(),
});

const createAccountBody = z
  .object({
    role: z.enum(['learner', 'parent']),
    adult_attested: z.literal(true, {
      error: 'The account holder must confirm they are 18 or older',
    }),
    display_name: z.string().trim().min(1).max(40).optional(),
    locale: z
      .string()
      .regex(/^[a-z]{2,3}$/)
      .optional(),
  })
  .strict();

const createLearnerBody = z
  .object({
    kind: z.enum(['self', 'child']),
    nickname,
    age_band: z.enum(['under_13', '13_17', '18_plus']),
    level: z.enum(LEVELS),
    goal: z.enum(GOALS),
    child_mode: z.boolean().optional(),
    avatar_key: z
      .string()
      .regex(/^[a-z0-9_]{1,30}$/)
      .optional(),
  })
  .strict()
  .refine((b) => (b.kind === 'self') === (b.age_band === '18_plus'), {
    message: 'A personal profile must be 18+, a child profile must be under 18',
  });

const updateLearnerBody = z
  .object({
    nickname: nickname.optional(),
    level: z.enum(LEVELS).optional(),
    goal: z.enum(GOALS).optional(),
    child_mode: z.boolean().optional(),
    avatar_key: z
      .string()
      .regex(/^[a-z0-9_]{1,30}$/)
      .nullable()
      .optional(),
  })
  .strict();

const settingsBody = z
  .object({
    translation_id: z.number().int().positive().nullable().optional(),
    reciter_id: z.number().int().positive().nullable().optional(),
    playback_rate: z.number().min(0.5).max(1.5).optional(),
    font_scale: z.number().min(0.8).max(2).optional(),
    reader_mode: z.enum(['verse', 'mushaf']).optional(),
    new_words_per_day: z.number().int().min(0).max(50).optional(),
    max_vocab_reviews: z.number().int().min(0).max(200).optional(),
    max_new_words: z.number().int().min(0).max(50).optional(),
    min_new_words: z.number().int().min(0).max(50).optional(),
    daily_study_minutes: z.number().int().min(0).max(480).nullable().optional(),
  })
  .strict();

const learnerParams = z.object({ id: z.uuid() });

const LEARNER_COLUMNS =
  'id, kind, nickname, age_band, level, goal, child_mode, avatar_key, created_at';

export type ConsentStatus = 'none' | 'pending' | 'confirmed' | 'revoked';

export async function accountRoutes(app: FastifyInstance, deps: AccountRouteDeps) {
  const { db } = deps;
  const now = deps.now ?? (() => new Date());

  async function consentStatus(userId: string): Promise<ConsentStatus> {
    const rows = await db.asUser(userId, async (q) => {
      const r = await q.query<{
        confirmed_at: Date | null;
        revoked_at: Date | null;
        expires_at: Date;
      }>(
        'select confirmed_at, revoked_at, expires_at from parental_consents where account_id = $1',
        [userId],
      );
      return r.rows;
    });
    return deriveConsentStatus(rows, now());
  }

  // ---- Account ---------------------------------------------------------------------------

  app.get('/me', async (req) => {
    const user = currentUser(req);
    if (req.child) {
      // A child device sees only its own profile: no account, email or other learners.
      const own = req.child.learnerId;
      const learners = await db.asUser(user.id, async (q) => {
        const { rows } = await q.query(`select ${LEARNER_COLUMNS} from learners where id = $1`, [
          own,
        ]);
        return rows;
      });
      return {
        account: null,
        learners,
        consent: { status: 'confirmed' },
        email: null,
        child: true,
      };
    }
    const { account, learners, consent } = await db.asUser(user.id, async (q) => {
      const me = literal(user.id);
      const [accountRes, learnersRes, consentRes] = (await readTogether(q, [
        `select id, display_name, locale, role, created_at from accounts where id = ${me}`,
        `select ${LEARNER_COLUMNS} from learners order by kind desc, created_at`,
        `select confirmed_at, revoked_at, expires_at from parental_consents where account_id = ${me}`,
      ])) as [
        QueryResult,
        QueryResult,
        QueryResult<{ confirmed_at: Date | null; revoked_at: Date | null; expires_at: Date }>,
      ];
      return {
        account: accountRes.rows[0] ?? null,
        learners: learnersRes.rows,
        consent: deriveConsentStatus(consentRes.rows, now()),
      };
    });
    return { account, learners, consent: { status: consent }, email: user.email };
  });

  app.post('/me', async (req, reply) => {
    const user = currentUser(req);
    const body = parseInput(app, createAccountBody, req.body);
    const row = await db.asUser(user.id, async (q) => {
      const { rows } = await q.query(
        `insert into accounts (id, role, display_name, locale) values ($1, $2, $3, coalesce($4, 'en'))
         on conflict (id) do update set role = excluded.role,
           display_name = coalesce(excluded.display_name, accounts.display_name),
           locale = excluded.locale
         returning id, display_name, locale, role, created_at`,
        [user.id, body.role, body.display_name ?? null, body.locale ?? null],
      );
      return rows[0];
    });
    return reply.status(201).send({ account: row });
  });

  app.delete('/me', async (req, reply) => {
    const user = currentUser(req);
    const body = parseInput(app, deleteAccountBody, req.body);
    await revokeDevices(db, deps.authAdmin, { accountId: user.id }, now(), req.log);
    await db.asService(async (q) => {
      await q.query('delete from accounts where id = $1', [user.id]);
      // Wrong PIN tries are keyed by text, not linked to the account, so they do not go with it.
      await q.query('delete from child_login_attempts where key = $1', [parentTryKey(user.id)]);
    });
    await deps.authAdmin.deleteUser(user.id);
    // Best effort: the account is already gone, so a failure here must not fail the request.
    if (body.apple_authorization_code) {
      if (!deps.appleRevoker) {
        req.log.warn('Apple authorization code sent but Apple revoke is not configured');
      } else {
        try {
          await deps.appleRevoker.revokeWithCode(body.apple_authorization_code);
        } catch (err) {
          req.log.warn({ err }, 'Sign in with Apple revoke failed after account deletion');
        }
      }
    }
    return reply.status(204).send();
  });

  app.get('/me/export', async (req, reply) => {
    const user = currentUser(req);
    const data = await db.asUser(user.id, async (q) => {
      const one = async (sql: string) => (await q.query(sql)).rows;
      return {
        exported_at: now().toISOString(),
        account: await one('select * from accounts'),
        parental_consents: await one(
          'select policy_version, requested_at, confirmed_at, revoked_at from parental_consents',
        ),
        learners: await one('select * from learners'),
        learner_settings: await one('select * from learner_settings'),
        daily_portion_settings: await one('select * from daily_portion_settings'),
        daily_portion_days: await one('select * from daily_portion_days order by local_date'),
        daily_portion_ayah_done: await one(
          'select * from daily_portion_ayah_done order by local_date',
        ),
        reading_time: await one('select * from reading_time order by local_date'),
        streaks: await one('select * from streaks'),
        ayah_progress: await one('select * from ayah_progress'),
        memorization_targets: await one('select * from memorization_targets'),
        word_progress: await one('select * from word_progress order by lemma'),
        lesson_progress: await one('select * from lesson_progress'),
        learner_ayah_journey: await one('select * from learner_ayah_journey order by verse_key'),
        learner_slate: await one('select * from learner_slate order by verse_key'),
        badges: await one('select * from badges'),
        progress_review_events: await one('select * from progress_review_events'),
        reading_sessions: await one('select * from reading_sessions order by started_at'),
        habit_daily_summaries: await one(
          'select * from habit_daily_summaries order by activity_date',
        ),
        habit_goal_recommendations: await one('select * from habit_goal_recommendations'),
        user_vocab_records: await one('select * from user_vocab_records order by lemma'),
        contextual_assessments: await one('select * from contextual_assessments order by lemma'),
        vocab_exercise_events: await one('select * from vocab_exercise_events order by created_at'),
        daily_learning_plans: await one('select * from daily_learning_plans order by plan_date'),
        plan_activities: await one(
          'select * from plan_activities order by plan_id, activity_order',
        ),
        offline_replay_events: await one('select * from offline_replay_events'),
        grammar_progress: await one('select * from grammar_progress order by item_id'),
        hifz_days: await one('select * from hifz_days order by day'),
        learner_teacher_prefs: await one('select * from learner_teacher_prefs'),
        learner_queued_words: await one('select * from learner_queued_words order by lemma'),
        skill_progress: await one('select * from skill_progress order by node_id'),
        fire_credit_events: await one('select * from fire_credit_events order by created_at'),
        tutor_daily_usage: await one('select * from tutor_daily_usage order by local_date'),
        tutor_inaccuracy_reports: await one(
          'select * from tutor_inaccuracy_reports order by created_at',
        ),
      };
    });
    // Tables only the server can read. Named columns, never `*`: PIN and token hashes and the
    // hidden login ids of the phones must not leave the server.
    const family = await db.asService(async (q) => {
      const mine = async (sql: string) => (await q.query(sql, [user.id])).rows;
      const learners = 'learner_id in (select id from learners where account_id = $1)';
      return {
        parent_pins: await mine('select updated_at from parent_pins where account_id = $1'),
        child_credentials: await mine(
          `select learner_id, username, updated_at from child_credentials where ${learners}`,
        ),
        child_devices: await mine(
          `select id, learner_id, label, platform, created_at, last_seen_at, revoked_at
             from child_devices where parent_account_id = $1 order by created_at`,
        ),
        child_pairings: await mine(
          `select learner_id, created_at, expires_at, used_at
             from child_pairings where ${learners} order by created_at`,
        ),
        quran_lock_settings: await mine(`select * from quran_lock_settings where ${learners}`),
        quran_lock_overrides: await mine(
          `select learner_id, created_at, expires_at, source
             from quran_lock_overrides where ${learners} order by created_at`,
        ),
        quran_lock_tamper: await mine(
          `select learner_id, type, at from quran_lock_tamper where ${learners} order by at`,
        ),
      };
    });
    void reply.header('content-disposition', 'attachment; filename="jariya-export.json"');
    return { ...data, ...family };
  });

  // ---- Parental consent ------------------------------------------------------------------

  app.get('/consent', async (req) => ({ status: await consentStatus(currentUser(req).id) }));

  app.post('/consent/request', async (req, reply) => {
    const user = currentUser(req);
    if (!user.email) throw app.httpErrors.badRequest('Your account has no email address');
    const status = await consentStatus(user.id);
    if (status === 'confirmed') return { status };

    const hasAccount = await db.asUser(user.id, async (q) => {
      const { rowCount } = await q.query('select 1 from accounts where id = $1', [user.id]);
      return rowCount === 1;
    });
    if (!hasAccount) throw app.httpErrors.conflict('Create your account first');

    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now().getTime() + CONSENT_TOKEN_TTL_HOURS * 3600_000);
    const limited = await db.asService(async (q) => {
      const { rows } = await q.query<{ n: string }>(
        `select count(*) as n from parental_consents
          where account_id = $1 and requested_at > $2`,
        [user.id, new Date(now().getTime() - 3600_000)],
      );
      if (Number(rows[0]!.n) >= MAX_CONSENT_REQUESTS_PER_HOUR) return true;
      await q.query(
        `insert into parental_consents (account_id, policy_version, token_hash, requested_at, expires_at)
         values ($1, $2, $3, $4, $5)`,
        [user.id, deps.policyVersion, hashToken(token), now(), expiresAt],
      );
      return false;
    });
    if (limited) {
      return reply.status(429).send({
        error: { code: 'too_many_requests', message: 'Please check your email or try again later' },
      });
    }

    const link = `${deps.publicBaseUrl.replace(/\/$/, '')}/v1/consent/confirm?token=${token}`;
    await deps.mailer.send({
      to: user.email,
      subject: 'Jariya: please confirm consent for your child’s profile',
      text: [
        'Assalamu alaikum,',
        '',
        'You asked to add a child or teen profile in Jariya, the free Quran learning app run by',
        'Alameen Foundation. Under the Nigeria Data Protection Act 2023 we need your consent as',
        'their parent or guardian.',
        '',
        'For each child we keep:',
        '- a nickname, an age band (under 13 or 13–17), and their reading level and goal',
        '- their learning and reading progress, and their settings',
        '- if you set up their sign-in: a sign-in name, their PIN (scrambled, so we cannot read',
        '  it), and the devices they are signed in on, with when each was last used',
        '- if you turn on Quran Lock: its settings, any apps you choose to keep open, when the',
        '  phone last connected, when you opened the apps early, and whether a permission was',
        '  turned off',
        '',
        'We never see which apps your child uses. Please use a nickname, not their full name. We',
        'do not ask for photos, location or contacts. No ads, no tracking, no chat, and nothing',
        'is ever sold. You can delete a profile or withdraw consent at any time.',
        '',
        `To give consent, open this link within ${CONSENT_TOKEN_TTL_HOURS} hours:`,
        link,
        '',
        `Privacy policy version: ${deps.policyVersion}`,
        'If you did not ask for this, ignore this email and nothing will change.',
      ].join('\n'),
    });
    return reply.status(202).send({ status: 'pending' });
  });

  app.post('/consent/revoke', async (req) => {
    const user = currentUser(req);
    await revokeDevices(db, deps.authAdmin, { accountId: user.id }, now(), req.log);
    await db.asService(async (q) => {
      // The database trigger deletes all child profiles and their progress.
      await q.query(
        `update parental_consents set revoked_at = $2
          where account_id = $1 and revoked_at is null`,
        [user.id, now()],
      );
    });
    return { status: await consentStatus(user.id) };
  });

  // ---- Learners --------------------------------------------------------------------------

  app.get('/learners', async (req) => {
    const user = currentUser(req);
    const learners = await db.asUser(user.id, async (q) => {
      const { rows } = await q.query(`select ${LEARNER_COLUMNS} from learners order by created_at`);
      return rows;
    });
    return { learners };
  });

  app.post('/learners', async (req, reply) => {
    const user = currentUser(req);
    const body = parseInput(app, createLearnerBody, req.body);
    if (body.kind === 'child' && (await consentStatus(user.id)) !== 'confirmed') {
      return reply.status(403).send({
        error: { code: 'consent_required', message: 'Parental consent must be confirmed first' },
      });
    }
    const learner = await db.asUser(user.id, async (q) => {
      if (body.kind === 'child') {
        const { rows } = await q.query<{ n: string }>(
          `select count(*) as n from learners where kind = 'child'`,
        );
        if (Number(rows[0]!.n) >= MAX_CHILDREN_PER_ACCOUNT) {
          throw app.httpErrors.conflict(`At most ${MAX_CHILDREN_PER_ACCOUNT} child profiles`);
        }
      }
      const { rows } = await q.query(
        `insert into learners (account_id, kind, nickname, age_band, level, goal, child_mode, avatar_key)
         values ($1, $2, $3, $4, $5, $6, $7, $8)
         returning ${LEARNER_COLUMNS}`,
        [
          user.id,
          body.kind,
          body.nickname,
          body.age_band,
          body.level,
          body.goal,
          body.child_mode ?? body.age_band === 'under_13',
          body.avatar_key ?? null,
        ],
      );
      return rows[0];
    });
    return reply.status(201).send({ learner });
  });

  app.patch('/learners/:id', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const body = parseInput(app, updateLearnerBody, req.body);
    const entries = Object.entries(body).filter(([, v]) => v !== undefined);
    if (entries.length === 0) throw app.httpErrors.badRequest('Nothing to update');
    const sets = entries.map(([k], i) => `${k} = $${i + 2}`).join(', ');
    const learner = await db.asUser(user.id, async (q) => {
      const { rows } = await q.query(
        `update learners set ${sets} where id = $1 returning ${LEARNER_COLUMNS}`,
        [id, ...entries.map(([, v]) => v)],
      );
      return rows[0];
    });
    if (!learner) throw app.httpErrors.notFound('Profile not found');
    return { learner };
  });

  app.delete('/learners/:id', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    await revokeDevices(db, deps.authAdmin, { accountId: user.id, learnerId: id }, now(), req.log);
    const deleted = await db.asUser(user.id, async (q) => {
      const { rowCount } = await q.query('delete from learners where id = $1', [id]);
      return rowCount === 1;
    });
    if (!deleted) throw app.httpErrors.notFound('Profile not found');
    return reply.status(204).send();
  });

  app.get('/learners/:id/settings', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const settings = await db.asUser(user.id, async (q) => {
      const { rows } = await q.query(
        `select translation_id, reciter_id, playback_rate::float, font_scale::float, reader_mode,
                coalesce(new_words_per_day, 10)::int as new_words_per_day,
                coalesce(max_vocab_reviews, 30)::int as max_vocab_reviews,
                coalesce(max_new_words, 10)::int as max_new_words,
                coalesce(min_new_words, 0)::int as min_new_words,
                daily_study_minutes
           from learner_settings where learner_id = $1`,
        [id],
      );
      return rows[0] ?? null;
    });
    return { settings };
  });

  app.put('/learners/:id/settings', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const b = parseInput(app, settingsBody, req.body);
    const settings = await db.asUser(user.id, async (q) => {
      const { rows } = await q.query(
        `insert into learner_settings
           (learner_id, translation_id, reciter_id, playback_rate, font_scale, reader_mode, new_words_per_day,
            max_vocab_reviews, max_new_words, min_new_words, daily_study_minutes)
         values ($1, $2, $3, coalesce($4, 1.0), coalesce($5, 1.0), coalesce($6, 'verse'), coalesce($7, 10),
                 coalesce($8, 30), coalesce($9, 10), coalesce($10, 0), $11)
         on conflict (learner_id) do update set
           translation_id = coalesce($2, learner_settings.translation_id),
           reciter_id = coalesce($3, learner_settings.reciter_id),
           playback_rate = coalesce($4, learner_settings.playback_rate),
           font_scale = coalesce($5, learner_settings.font_scale),
           reader_mode = coalesce($6, learner_settings.reader_mode),
           new_words_per_day = coalesce($7, learner_settings.new_words_per_day),
           max_vocab_reviews = coalesce($8, learner_settings.max_vocab_reviews),
           max_new_words = coalesce($9, learner_settings.max_new_words),
           min_new_words = coalesce($10, learner_settings.min_new_words),
           daily_study_minutes = case when $11 is null then learner_settings.daily_study_minutes else $11 end,
           updated_at = now()
         returning translation_id, reciter_id, playback_rate::float, font_scale::float, reader_mode,
                   new_words_per_day, max_vocab_reviews, max_new_words, min_new_words, daily_study_minutes`,
        [
          id,
          b.translation_id ?? null,
          b.reciter_id ?? null,
          b.playback_rate ?? null,
          b.font_scale ?? null,
          b.reader_mode ?? null,
          b.new_words_per_day ?? null,
          b.max_vocab_reviews ?? null,
          b.max_new_words ?? null,
          b.min_new_words ?? null,
          b.daily_study_minutes ?? null,
        ],
      );
      return rows[0];
    });
    return { settings };
  });
}

/**
 * Public routes opened from the consent email (no app session needed). Opening the link only
 * shows a page with a button; the button's POST confirms. Mail scanners and link previews
 * open links by themselves, and must not give consent in the parent's place.
 */
export async function consentConfirmRoute(
  app: FastifyInstance,
  deps: Pick<AccountRouteDeps, 'db' | 'now'>,
) {
  const { db } = deps;
  const now = deps.now ?? (() => new Date());
  const tokenSchema = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{20,100}$/) });

  // The confirm button posts a plain HTML form.
  app.addContentTypeParser(
    'application/x-www-form-urlencoded',
    { parseAs: 'string', bodyLimit: 1024 },
    (_req, body, done) => done(null, Object.fromEntries(new URLSearchParams(body as string))),
  );

  type State = 'pending' | 'confirmed' | 'already' | 'expired' | 'invalid';
  const lookup = async (token: string, confirm: boolean): Promise<State> =>
    db.asService(async (q) => {
      const { rows } = await q.query<{ id: string; expires_at: Date; confirmed_at: Date | null }>(
        `select id, expires_at, confirmed_at from parental_consents
          where token_hash = $1 and revoked_at is null
          ${confirm ? 'for update' : ''}`,
        [hashToken(token)],
      );
      const row = rows[0];
      if (!row) return 'invalid';
      if (row.confirmed_at) return 'already';
      if (row.expires_at <= now()) return 'expired';
      if (!confirm) return 'pending';
      await q.query('update parental_consents set confirmed_at = $2 where id = $1', [
        row.id,
        now(),
      ]);
      return 'confirmed';
    });

  const page = (state: State, token: string) => {
    const messages: Record<State, readonly [string, string]> = {
      pending: [
        'Confirm consent',
        'Press the button to confirm that you are the parent or guardian and agree to the privacy policy described in the email.',
      ],
      confirmed: [
        'Thank you',
        'Consent confirmed. You can now add child profiles in the Jariya app.',
      ],
      already: ['Already confirmed', 'Consent was already confirmed. You can return to the app.'],
      expired: ['Link expired', 'This link has expired. Please request a new one in the app.'],
      invalid: ['Link not valid', 'This link is not valid. Please request a new one in the app.'],
    };
    const [title, message] = messages[state];
    // The token is base64url (checked above), so it is safe inside an attribute as is.
    const form =
      state === 'pending'
        ? `<form method="post" action="confirm"><input type="hidden" name="token" value="${token}"><button type="submit" style="font-size:1.1rem;padding:.6rem 1.2rem">Confirm consent</button></form>`
        : '';
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Jariya – ${title}</title></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 1rem"><h1>${title}</h1><p>${message}</p>${form}</body></html>`;
  };

  const send = (reply: FastifyReply, state: State, token: string) =>
    reply
      .status(state === 'expired' || state === 'invalid' ? 400 : 200)
      .type('text/html; charset=utf-8')
      .header('cache-control', 'no-store')
      .header('referrer-policy', 'no-referrer')
      .header(
        'content-security-policy',
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
      )
      .send(page(state, token));

  app.get('/consent/confirm', async (req, reply) => {
    const parsed = tokenSchema.safeParse(req.query);
    if (!parsed.success) return send(reply, 'invalid', '');
    return send(reply, await lookup(parsed.data.token, false), parsed.data.token);
  });

  app.post('/consent/confirm', async (req, reply) => {
    const parsed = tokenSchema.safeParse(req.body);
    if (!parsed.success) return send(reply, 'invalid', '');
    return send(reply, await lookup(parsed.data.token, true), '');
  });
}

export function deriveConsentStatus(
  rows: { confirmed_at: Date | null; revoked_at: Date | null; expires_at: Date }[],
  now: Date,
): ConsentStatus {
  if (rows.some((r) => r.confirmed_at && !r.revoked_at)) return 'confirmed';
  if (rows.some((r) => !r.confirmed_at && !r.revoked_at && r.expires_at > now)) return 'pending';
  if (rows.some((r) => r.revoked_at)) return 'revoked';
  return 'none';
}
