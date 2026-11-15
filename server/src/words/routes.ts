import type { FastifyBaseLogger, FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { Db, Queryable } from '../db/db.js';
import { ChatError, type ChatClient } from '../llm/chat.js';
import { currentUser, parseInput } from '../http.js';
import { meaningOf } from '../roots/routes.js';
import { buildMessages, checkExplanation, PROMPT_VERSION, type WordFacts } from './explain.js';

/** New notes one account may generate per UTC day; stored notes are free. */
export const DAILY_EXPLAIN_LIMIT = 30;
/** A small model lists every sibling it is given, so it is given only the two it should name. */
const SIBLINGS = 2;

/** The corpus writes glosses in lower case; the name of God is written as a name. */
export function properNames(meaning: string): string {
  return meaning.replace(/\ballah\b/gi, 'Allah');
}

/** The root's most frequent other words that have a meaning, most frequent first. */
export function pickSiblings(
  rows: { lemma: string | null; gloss: string | null }[],
  lemma: string,
): { lemma: string; meaning: string | null }[] {
  const byLemma = new Map<string, (string | null)[]>();
  for (const r of rows) {
    if (!r.lemma || r.lemma === lemma) continue;
    byLemma.set(r.lemma, [...(byLemma.get(r.lemma) ?? []), r.gloss]);
  }
  return [...byLemma]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([l, glosses]) => ({ lemma: l, meaning: meaningOf(glosses, 1)[0] ?? null }))
    .filter((s) => s.meaning !== null)
    .slice(0, SIBLINGS)
    .map((s) => ({ ...s, meaning: s.meaning && properNames(s.meaning) }));
}
const MODEL_TIMEOUT_MS = 60_000;
/** A small local model often misses the strict output checks; a retry is cheap next to a stored note. */
const MODEL_ATTEMPTS = 3;

export interface WordRouteDeps {
  db: Db;
  llm: ChatClient | null;
  /** Abort a model call after this long; defaults to MODEL_TIMEOUT_MS. */
  timeoutMs?: number;
  now?: () => Date;
}

const params = z.object({
  location: z.string().regex(/^\d{1,3}:\d{1,3}:\d{1,3}$/, 'must look like 2:255:3'),
});

type Key = { lemma: string; form_label: string; root: string; pos: string };
type Explanation = { text: string; model: string };

/** A failure the caller turns into JSON or an SSE `error` event; thrown by the shared job. */
class ExplainFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly message: string,
  ) {
    super(message);
  }
}


const fail = (reply: FastifyReply, status: number, code: string, message: string) =>
  reply.status(status).send({ error: { code, message } });

/**
 * "Explain this word" (spec 2026-11-15-explain-word-design.md), signed in, under /words/:location.
 * The model is told reference facts only; notes are stored per word form and prompt version and
 * shared by everyone.
 */
export async function wordRoutes(app: FastifyInstance, deps: WordRouteDeps) {
  const { db, llm: maybeLlm } = deps;
  const now = deps.now ?? (() => new Date());
  const timeoutMs = deps.timeoutMs ?? MODEL_TIMEOUT_MS;
  const service = <T>(fn: (q: Queryable) => Promise<T>) => db.asService(fn);
  /** Generations in flight, by word-form key, so a double tap joins the first one. */
  const inflight = new Map<string, Promise<Explanation>>();

  if (!maybeLlm) {
    app.all('/words/*', async (_req, reply) =>
      fail(reply, 503, 'explain_not_configured', 'Word explanations are not configured'),
    );
    return;
  }
  const llm = maybeLlm;

  /** The word's form key, or a reply already sent (404 unknown, 404 no lemma). */
  async function keyOf(location: string, reply: FastifyReply): Promise<Key | null> {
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
    return { lemma: w.lemma, form_label: w.form_label, root: w.root ?? '', pos: w.pos ?? '' };
  }

  const stored = (q: Queryable, k: Key) =>
    q
      .query<Explanation>(
        `select body as text, model from word_explanations
          where lemma = $1 and form_label = $2 and root = $3 and pos = $4 and prompt_version = $5`,
        [k.lemma, k.form_label, k.root, k.pos, PROMPT_VERSION],
      )
      .then((r) => r.rows[0] ?? null);

  async function factsOf(k: Key): Promise<WordFacts> {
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
        siblings = pickSiblings(rows, k.lemma);
      }
      return {
        lemma: k.lemma,
        root: k.root || null,
        formLabel: k.form_label,
        pos: k.pos,
        meanings: meaningOf(lemmaGlosses.map((g) => g.gloss)).map(properNames),
        rootMeanings: rootMeanings.map(properNames),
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

    // A client that asks for events sees the note while the model writes it; everyone else gets JSON.
    const streaming = String(req.headers.accept ?? '').includes('text/event-stream');
    let emit: (event: string, data: unknown) => void = () => {};
    const open = () => {
      reply.hijack();
      reply.raw.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      });
      emit = (event, data) => {
        if (!reply.raw.writableEnded) {
          reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        }
      };
    };
    const finish = (event: string, data: unknown) => {
      if (!streaming) return reply;
      if (!reply.raw.headersSent) open();
      emit(event, data);
      reply.raw.end();
      return reply;
    };

    const existing = await service((q) => stored(q, k));
    if (existing) {
      if (streaming) return finish('note', { explanation: existing });
      return { explanation: existing };
    }

    // One generation per word form at a time: a double tap waits for the first note instead of
    // paying for a second one.
    const cache = JSON.stringify([k.lemma, k.form_label, k.root, k.pos, PROMPT_VERSION]);
    let job = inflight.get(cache);
    if (!job) {
      if (streaming) open();
      job = generate(k, user.id, streaming ? emit : () => {}, req.log);
      inflight.set(cache, job);
      const forget = () => inflight.delete(cache);
      void job.then(forget, forget);
    }
    try {
      const explanation = await job;
      if (streaming) return finish('note', { explanation });
      return { explanation };
    } catch (err) {
      if (!(err instanceof ExplainFailure)) throw err;
      if (streaming) {
        return finish('error', { status: err.status, code: err.code, message: err.message });
      }
      return fail(reply, err.status, err.code, err.message);
    }
  });

  /** Charges the allowance, asks the model, and stores the note; refunds whatever it did not use. */
  async function generate(
    k: Key,
    accountId: string,
    send: (event: string, data: unknown) => void,
    log: FastifyBaseLogger,
  ): Promise<Explanation> {
    const day = now().toISOString().slice(0, 10);
    // Take one from today's allowance up front, so parallel requests cannot pass the limit.
    const allowed = await service(async (q) => {
      const { rows } = await q.query<{ count: number }>(
        `insert into word_explanation_usage (account_id, day, count) values ($1, $2, 1)
         on conflict (account_id, day) do update set count = word_explanation_usage.count + 1
           where word_explanation_usage.count < $3
         returning count`,
        [accountId, day, DAILY_EXPLAIN_LIMIT],
      );
      return rows.length > 0;
    });
    if (!allowed) {
      throw new ExplainFailure(
        429,
        'explain_limit',
        'You have explained many new words today. Try again tomorrow.',
      );
    }
    const giveBack = () =>
      service((q) =>
        q.query(
          'update word_explanation_usage set count = count - 1 where account_id = $1 and day = $2 and count > 0',
          [accountId, day],
        ),
      );

    try {
      const facts = await factsOf(k);
      const messages = buildMessages(facts);

      let note: string | null = null;
      for (let attempt = 0; attempt < MODEL_ATTEMPTS && !note; attempt++) {
        try {
          const options = {
            temperature: 0.2,
            maxTokens: 220,
            signal: AbortSignal.timeout(timeoutMs),
          };
          let text = '';
          if (llm.stream) {
            for await (const piece of llm.stream(messages, options)) {
              text += piece;
              send('delta', { text: piece });
            }
          } else {
            text = await llm.chat(messages, options);
            send('delta', { text });
          }
          const checked = checkExplanation(text, facts);
          if ('note' in checked) note = checked.note;
          else {
            log.warn(
              { lemma: k.lemma, reason: checked.reason, attempt },
              'word explanation failed its check',
            );
            // A small local model may swap in a word it was not given; naming it back is what fixes it.
            const invented = /^Arabic not given: (.+)$/u.exec(checked.reason)?.[1];
            if (invented) {
              messages[0] = {
                role: 'system',
                content: `${messages[0]!.content}\nYou wrote the Arabic word ${invented}; it is not in the JSON. Do not use it.`,
              };
            }
            // What was written stays on screen until the retry starts; then it is replaced.
            if (attempt + 1 < MODEL_ATTEMPTS) send('reset', {});
          }
        } catch (err) {
          log.warn({ err: (err as Error).message, attempt }, 'word explanation model call failed');
          // A rejected request (bad model slug, auth) will not change on a retry.
          if (err instanceof ChatError && err.status >= 400 && err.status < 500) break;
          // A stop, a timeout or an empty answer may.
        }
      }
      if (!note) throw new ExplainFailure(502, 'explain_failed', "Couldn't explain this word right now");

      // The first insert wins if two people asked at once; both get the stored note.
      return await service(async (q) => {
        await q.query(
          `insert into word_explanations (lemma, form_label, root, pos, prompt_version, model, body)
           values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing`,
          [k.lemma, k.form_label, k.root, k.pos, PROMPT_VERSION, llm.model, note],
        );
        return (await stored(q, k))!;
      });
    } catch (err) {
      await giveBack();
      if (err instanceof ExplainFailure) throw err;
      log.error({ err: (err as Error).message }, 'word explanation failed');
      throw new ExplainFailure(500, 'explain_failed', "Couldn't explain this word right now");
    }
  }

  app.post('/words/:location/explanation/report', async (req, reply) => {
    const user = currentUser(req);
    const { location } = parseInput(app, params, req.params);
    const k = await keyOf(location, reply);
    if (!k) return reply;
    const ok = await service(async (q) => {
      if (!(await stored(q, k))) return false;
      await q.query(
        `insert into word_explanation_reports (account_id, lemma, form_label, root, pos, prompt_version)
         values ($1, $2, $3, $4, $5, $6)`,
        [user.id, k.lemma, k.form_label, k.root, k.pos, PROMPT_VERSION],
      );
      return true;
    });
    if (!ok) return fail(reply, 404, 'not_found', 'There is no explanation to report');
    return reply.status(204).send();
  });
}
