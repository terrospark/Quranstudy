/**
 * Adult-only (18+ opt-in), strictly Arabic-linguistics-grounded AI "Ustadh" routes
 * (/v1/learners/:id/tutor/*, Q12-Q13 & ADR 0008).
 *
 * Hard guardrails:
 * - age_band !== '18_plus' -> 403 child_tutor_forbidden
 * - ai_ustadh_opt_in !== true -> 403 tutor_opt_in_required
 * - Out-of-scope fiqh/tafsir or unverified i'rab -> deterministic refusal (0 LLM calls, 0 quota spent)
 * - Cache hit on (verse_key, word_pos, intent, lang, question) -> 0 LLM calls
 * - Daily fair-use quota -> 429 too_many_requests
 * - 1-tap inaccuracy report endpoint per QF AI Derived Material terms
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Db, Queryable } from '../db/db.js';
import { currentUser, parseInput } from '../http.js';
import {
  buildCitationsFromFacts,
  buildGroundedPrompt,
  buildRefusalPayload,
  buildTutorCacheKey,
  classifyTutorIntent,
  type GroundedFragmentFact,
  type GroundedWordFact,
  type TutorCitation,
} from './grounding.js';
import type { TutorModelAdapter } from './provider.js';

export interface TutorRouteDeps {
  db: Db;
  adapter?: TutorModelAdapter | null;
  dailyLimit?: number;
  now?: () => Date;
}

async function requireAdultLearner(app: FastifyInstance, q: Queryable, learnerId: string) {
  const { rows } = await q.query<{ id: string; age_band: string }>(
    'select id, age_band from learners where id = $1',
    [learnerId],
  );
  if (!rows[0]) throw app.httpErrors.notFound('Profile not found');
  if (rows[0].age_band !== '18_plus') {
    throw Object.assign(
      app.httpErrors.forbidden('AI Ustādh is available only for adult (18+) profiles'),
      {
        errorCode: 'child_tutor_forbidden',
      },
    );
  }
}

export async function tutorRoutes(app: FastifyInstance, deps: TutorRouteDeps) {
  const { db } = deps;
  const dailyLimit = deps.dailyLimit ?? 15;
  const nowFn = deps.now ?? (() => new Date());
  const learnerParams = z.object({ id: z.uuid() });

  app.patch('/learners/:id/tutor/opt-in', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const body = parseInput(app, z.object({ optIn: z.boolean() }), req.body);

    return db.asUser(user.id, async (q) => {
      await requireAdultLearner(app, q, id);
      await q.query(
        `insert into learner_teacher_prefs (learner_id, ai_ustadh_opt_in, updated_at)
         values ($1, $2, now())
         on conflict (learner_id) do update set
           ai_ustadh_opt_in = excluded.ai_ustadh_opt_in,
           updated_at = now()`,
        [id, body.optIn],
      );
      return { aiUstadhOptIn: body.optIn };
    });
  });

  app.post('/learners/:id/tutor/ask', async (req) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const body = parseInput(
      app,
      z.object({
        verseKey: z.string().regex(/^\d{1,3}:\d{1,3}$/),
        wordPos: z.number().int().min(1).max(200).nullable().optional(),
        question: z.string().trim().min(3).max(400),
        lang: z.enum(['en', 'ar', 'ha']).default('en'),
      }),
      req.body,
    );
    const today = nowFn().toISOString().slice(0, 10);
    const wordPos = body.wordPos ?? null;

    // Step 1: Verify adult 18+ + explicit opt-in via RLS
    const { usageCount } = await db.asUser(user.id, async (q) => {
      await requireAdultLearner(app, q, id);
      const { rows: prefRows } = await q.query<{ ai_ustadh_opt_in: boolean }>(
        'select ai_ustadh_opt_in from learner_teacher_prefs where learner_id = $1',
        [id],
      );
      if (!prefRows[0]?.ai_ustadh_opt_in) {
        throw Object.assign(
          app.httpErrors.forbidden('Opt in to AI Ustādh before asking questions'),
          {
            errorCode: 'tutor_opt_in_required',
          },
        );
      }
      const { rows: usageRows } = await q.query<{ count: number }>(
        'select count from tutor_daily_usage where learner_id = $1 and local_date = $2::date',
        [id, today],
      );
      return { usageCount: usageRows[0]?.count ?? 0 };
    });

    // Step 2: Classify intent deterministically (zero LLM spend on fiqh/tafsir)
    const intent = classifyTutorIntent(body.question);
    if (intent === 'out_of_scope_fiqh_tafsir') {
      return buildRefusalPayload('out_of_scope_fiqh_tafsir', body.verseKey, body.lang);
    }

    // Step 3: Enforce fair-use daily quota
    if (usageCount >= dailyLimit) {
      throw app.httpErrors.tooManyRequests(
        'Daily AI Ustādh question limit reached. Please try again tomorrow.',
      );
    }

    // Step 4: Load ONLY verified MAQAM + scholar_reviewed fragments (service role)
    const cacheKey = buildTutorCacheKey({
      verseKey: body.verseKey,
      wordPos,
      intent,
      lang: body.lang,
      question: body.question,
    });

    const grounded = await db.asService(async (q) => {
      const { rows: cachedRows } = await q.query<{
        answer_text: string;
        citations: TutorCitation[];
      }>('select answer_text, citations from tutor_response_cache where cache_key = $1', [
        cacheKey,
      ]);
      if (cachedRows[0]) {
        return {
          cached: true as const,
          answer: cachedRows[0].answer_text,
          citations: cachedRows[0].citations ?? [],
        };
      }

      const [wordRes, fragRes] = await Promise.all([
        wordPos !== null
          ? q.query<{
              location: string;
              lemma: string | null;
              root: string | null;
              wazn: string | null;
              verb_form: string | null;
              pos: string;
              form_label: string;
              gloss: string | null;
              clitics: unknown;
              maqam_features: unknown;
            }>(
              `select location, lemma, root, wazn, verb_form, pos, form_label, gloss, clitics, maqam_features
                 from quran_words
                where location = $1`,
              [`${body.verseKey}:${wordPos}`],
            )
          : Promise.resolve({ rows: [] }),
        q.query<{
          id: string;
          fragment_type: string;
          start_pos: number;
          end_pos: number;
          governor_pos: number | null;
          governed_pos: number | null;
          consensus_status: string;
          ikhtilaf_note: unknown;
          reviewer_id: string | null;
        }>(
          `select id, fragment_type, start_pos, end_pos, governor_pos, governed_pos,
                  consensus_status, ikhtilaf_note, reviewer_id
             from quran_fragments
            where verse_key = $1 and scholar_reviewed = true
            order by start_pos, end_pos`,
          [body.verseKey],
        ),
      ]);

      const wordRow = wordRes.rows[0];
      const wordFact: GroundedWordFact | null = wordRow
        ? {
            location: wordRow.location,
            lemma: wordRow.lemma,
            root: wordRow.root,
            wazn: wordRow.wazn,
            verbForm: wordRow.verb_form,
            pos: wordRow.pos,
            formLabel: wordRow.form_label,
            gloss: wordRow.gloss,
            clitics: wordRow.clitics,
            maqamFeatures: wordRow.maqam_features,
          }
        : null;

      const fragFacts: GroundedFragmentFact[] = fragRes.rows.map((f) => ({
        id: f.id,
        fragmentType: f.fragment_type,
        startPos: f.start_pos,
        endPos: f.end_pos,
        governorPos: f.governor_pos,
        governedPos: f.governed_pos,
        consensusStatus: f.consensus_status,
        ikhtilafNote: f.ikhtilaf_note,
        reviewerId: f.reviewer_id,
      }));

      return { cached: false as const, wordFact, fragFacts };
    });

    if (grounded.cached) {
      return {
        refused: false,
        cacheKey,
        answer: grounded.answer,
        citations: grounded.citations,
        aiLabel: true,
        canReport: true,
        cached: true,
      };
    }

    // Refuse syntax/i'rab questions when no scholar_reviewed fragments exist for this ayah
    if (intent === 'syntax_irab' && grounded.fragFacts.length === 0) {
      return buildRefusalPayload('unverified_irab', body.verseKey, body.lang);
    }

    if (!deps.adapter) {
      throw app.httpErrors.serviceUnavailable('AI Ustādh model provider is not configured');
    }

    const prompt = buildGroundedPrompt({
      verseKey: body.verseKey,
      question: body.question,
      lang: body.lang,
      word: grounded.wordFact,
      fragments: grounded.fragFacts,
    });
    const citations = buildCitationsFromFacts(grounded.wordFact, grounded.fragFacts);

    // Counted before asking, in one step, so questions sent side by side cannot pass the limit.
    // The learner was checked above; the count is the server's to keep (no client grant).
    const { rows: counted } = await db.asService((q) =>
      q.query(
        `insert into tutor_daily_usage (learner_id, local_date, count, updated_at)
         values ($1, $2::date, 1, now())
         on conflict (learner_id, local_date) do update set
           count = tutor_daily_usage.count + 1,
           updated_at = now()
         where tutor_daily_usage.count < $3
         returning count`,
        [id, today, dailyLimit],
      ),
    );
    if (counted.length === 0) {
      throw app.httpErrors.tooManyRequests(
        'Daily AI Ustādh question limit reached. Please try again tomorrow.',
      );
    }
    const { answer } = await deps.adapter.generate(prompt).catch(async (err: unknown) => {
      // No answer, no charge.
      await db
        .asService((q) =>
          q.query(
            `update tutor_daily_usage set count = greatest(count - 1, 0)
              where learner_id = $1 and local_date = $2::date`,
            [id, today],
          ),
        )
        .catch(() => undefined);
      throw err;
    });

    await db.asService((q) =>
      q.query(
        `insert into tutor_response_cache
             (cache_key, verse_key, word_pos, question_intent, lang, schema_version, answer_text, citations)
           values ($1, $2, $3, $4, $5, 1, $6, $7::jsonb)
           on conflict (cache_key) do nothing`,
        [cacheKey, body.verseKey, wordPos, intent, body.lang, answer, JSON.stringify(citations)],
      ),
    );

    return {
      refused: false,
      cacheKey,
      answer,
      citations,
      aiLabel: true,
      canReport: true,
      cached: false,
    };
  });

  app.post('/learners/:id/tutor/report', async (req, reply) => {
    const user = currentUser(req);
    const { id } = parseInput(app, learnerParams, req.params);
    const body = parseInput(
      app,
      z.object({
        verseKey: z.string().regex(/^\d{1,3}:\d{1,3}$/),
        wordPos: z.number().int().min(1).max(200).nullable().optional(),
        cacheKey: z.string().max(128).nullable().optional(),
        reason: z.string().trim().min(3).max(1000),
      }),
      req.body,
    );

    await db.asUser(user.id, async (q) => {
      await requireAdultLearner(app, q, id);
      await q.query(
        `insert into tutor_inaccuracy_reports (learner_id, verse_key, word_pos, cache_key, reason)
         values ($1, $2, $3, $4, $5)`,
        [id, body.verseKey, body.wordPos ?? null, body.cacheKey ?? null, body.reason],
      );
    });

    return reply.code(201).send({ reported: true });
  });
}
