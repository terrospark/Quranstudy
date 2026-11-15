import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { Db, Queryable } from '../db/db.js';
import type { ChatMessage, ChatOptions } from '../llm/openRouterClient.js';
import { currentUser, parseInput } from '../http.js';
import { meaningOf } from '../roots/routes.js';
import { buildMessages, checkExplanation, PROMPT_VERSION, type WordFacts } from './explain.js';

/** New notes one account may generate per UTC day; stored notes are free. */
export const DAILY_EXPLAIN_LIMIT = 30;
const SIBLINGS = 5;
const MODEL_TIMEOUT_MS = 25_000;

/** What the routes need from the model client (the OpenRouter client, or a fake in tests). */
export interface ExplainLlm {
  /** The configured model, stored beside each note. */
  model: string;
  chat(messages: ChatMessage[], options?: ChatOptions): Promise<string>;
}

export interface WordRouteDeps {
  db: Db;
  llm: ExplainLlm | null;
  now?: () => Date;
}

const params = z.object({
  location: z.string().regex(/^\d{1,3}:\d{1,3}:\d{1,3}$/, 'must look like 2:255:3'),
});

type Key = { lemma: string; form_label: string; root: string };
type Explanation = { text: string; model: string };

const fail = (reply: FastifyReply, status: number, code: string, message: string) =>
  reply.status(status).send({ error: { code, message } });

/**
 * "Explain this word" (spec 2026-11-15-explain-word-design.md), signed in, under /words/:location.
 * The model is told reference facts only; notes are stored per word form and prompt version and
 * shared by everyone.
 */
export async function wordRoutes(app: FastifyInstance, deps: WordRouteDeps) {
  const { db, llm } = deps;
  const now = deps.now ?? (() => new Date());
  const service = <T>(fn: (q: Queryable) => Promise<T>) => db.asService(fn);

  if (!llm) {
    app.all('/words/*', async (_req, reply) =>
      fail(reply, 503, 'explain_not_configured', 'Word explanations are not configured'),
    );
    return;
  }

  /** The word's form key, or a reply already sent (404 unknown, 404 no lemma). */
  async function keyOf(
    location: string,
    reply: FastifyReply,
  ): Promise<(Key & { pos: string | null }) | null> {
    const [w] = await service(
      async (q) =>
        (
          await q.query<{
            lemma: string | null;
            form_label: string;
            root: string | null;
            pos: string | null;
          }>('select lemma, form_label, root, pos from quran_words where location = $1', [location])
        ).rows,
    );
    if (!w) {
      await fail(reply, 404, 'not_found', 'Not found');
      return null;
    }
    if (!w.lemma) {
      await fail(reply, 404, 'not_explainable', 'This word has no dictionary form to explain');
      return null;
    }
    return { lemma: w.lemma, form_label: w.form_label, root: w.root ?? '', pos: w.pos };
  }

  const stored = (q: Queryable, k: Key) =>
    q
      .query<Explanation>(
        `select body as text, model from word_explanations
          where lemma = $1 and form_label = $2 and root = $3 and prompt_version = $4`,
        [k.lemma, k.form_label, k.root, PROMPT_VERSION],
      )
      .then((r) => r.rows[0] ?? null);

  async function factsOf(k: Key & { pos: string | null }): Promise<WordFacts> {
    return service(async (q) => {
      const lemmaGlosses = (
        await q.query<{ gloss: string | null }>(
          `select gloss from quran_words where lemma = $1 and coalesce(root, '') = $2`,
          [k.lemma, k.root],
        )
      ).rows;
      let rootMeanings: string[] = [];
      let rootOccurrences = 0;
      let siblings: WordFacts['siblings'] = [];
      if (k.root) {
        const rows = (
          await q.query<{ lemma: string | null; gloss: string | null }>(
            'select lemma, gloss from quran_words where root = $1',
            [k.root],
          )
        ).rows;
        rootMeanings = meaningOf(rows.map((r) => r.gloss));
        rootOccurrences = rows.length;
        const byLemma = new Map<string, (string | null)[]>();
        for (const r of rows) {
          if (!r.lemma || r.lemma === k.lemma) continue;
          byLemma.set(r.lemma, [...(byLemma.get(r.lemma) ?? []), r.gloss]);
        }
        siblings = [...byLemma]
          .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
          .slice(0, SIBLINGS)
          .map(([lemma, glosses]) => ({ lemma, meaning: meaningOf(glosses, 1)[0] ?? null }));
      }
      return {
        lemma: k.lemma,
        root: k.root || null,
        formLabel: k.form_label,
        pos: k.pos,
        meanings: meaningOf(lemmaGlosses.map((g) => g.gloss)),
        rootMeanings,
        wordOccurrences: lemmaGlosses.length,
        rootOccurrences,
        siblings,
      };
    });
  }

  app.get('/words/:location/explanation', async (req, reply) => {
    currentUser(req);
    const { location } = parseInput(app, params, req.params);
    const k = await keyOf(location, reply);
    if (!k) return reply;
    return { explanation: await service((q) => stored(q, k)) };
  });

  app.post('/words/:location/explanation', async (req, reply) => {
    const user = currentUser(req);
    const { location } = parseInput(app, params, req.params);
    const k = await keyOf(location, reply);
    if (!k) return reply;
    const existing = await service((q) => stored(q, k));
    if (existing) return { explanation: existing };

    const day = now().toISOString().slice(0, 10);
    // Take one from today's allowance up front, so parallel requests cannot pass the limit.
    const allowed = await service(async (q) => {
      const { rows } = await q.query<{ count: number }>(
        `insert into word_explanation_usage (account_id, day, count) values ($1, $2, 1)
         on conflict (account_id, day) do update set count = word_explanation_usage.count + 1
           where word_explanation_usage.count < $3
         returning count`,
        [user.id, day, DAILY_EXPLAIN_LIMIT],
      );
      return rows.length > 0;
    });
    if (!allowed) {
      return fail(
        reply,
        429,
        'explain_limit',
        'You have explained many new words today. Try again tomorrow.',
      );
    }
    const giveBack = () =>
      service((q) =>
        q.query(
          'update word_explanation_usage set count = count - 1 where account_id = $1 and day = $2 and count > 0',
          [user.id, day],
        ),
      );

    const facts = await factsOf(k);
    let note: string | null = null;
    try {
      const text = await llm.chat(buildMessages(facts), {
        temperature: 0.2,
        maxTokens: 400,
        signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
      });
      const checked = checkExplanation(text, facts);
      if ('note' in checked) note = checked.note;
      else
        req.log.warn(
          { lemma: k.lemma, reason: checked.reason },
          'word explanation failed its check',
        );
    } catch (err) {
      req.log.warn({ err: (err as Error).message }, 'word explanation model call failed');
    }
    if (!note) {
      await giveBack();
      return fail(reply, 502, 'explain_failed', "Couldn't explain this word right now");
    }

    // The first insert wins if two people asked at once; both get the stored note.
    const explanation = await service(async (q) => {
      await q.query(
        `insert into word_explanations (lemma, form_label, root, prompt_version, model, body)
         values ($1, $2, $3, $4, $5, $6) on conflict do nothing`,
        [k.lemma, k.form_label, k.root, PROMPT_VERSION, llm.model, note],
      );
      return stored(q, k);
    });
    return { explanation };
  });

  app.post('/words/:location/explanation/report', async (req, reply) => {
    const user = currentUser(req);
    const { location } = parseInput(app, params, req.params);
    const k = await keyOf(location, reply);
    if (!k) return reply;
    const ok = await service(async (q) => {
      if (!(await stored(q, k))) return false;
      await q.query(
        `insert into word_explanation_reports (account_id, lemma, form_label, root, prompt_version)
         values ($1, $2, $3, $4, $5)`,
        [user.id, k.lemma, k.form_label, k.root, PROMPT_VERSION],
      );
      return true;
    });
    if (!ok) return fail(reply, 404, 'not_found', 'There is no explanation to report');
    return reply.status(204).send();
  });
}
