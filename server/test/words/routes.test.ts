import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { Db, Queryable } from '../../src/db/db.js';
import { importRoots } from '../../src/roots/importRoots.js';
import { bwToArabic } from '../../src/roots/corpus.js';
import { ChatError, type ChatMessage } from '../../src/llm/chat.js';
import { DAILY_EXPLAIN_LIMIT } from '../../src/words/routes.js';
import { PROMPT_VERSION } from '../../src/words/explain.js';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';
import { fakeQf, MINI_CORPUS } from '../roots/helpers.js';

const RAHMAN = bwToArabic('r~aHoma`n');
const NOTE =
  'Ar-Rahman comes from a root about mercy. It names the One whose mercy is vast. A sibling word, rahim, means merciful too.';

interface SseEvent {
  event: string;
  data: { text?: string; explanation?: unknown; status?: number; code?: string };
}

/** The events in an `text/event-stream` body, in order. */
function sse(body: string): SseEvent[] {
  return body
    .split('\n\n')
    .filter((frame) => frame.trim() !== '')
    .map((frame) => {
      const lines = frame.split('\n');
      return {
        event: lines.find((l) => l.startsWith('event:'))?.slice(6).trim() ?? 'message',
        data: JSON.parse(lines.find((l) => l.startsWith('data:'))?.slice(5) ?? 'null') as SseEvent['data'],
      };
    });
}

/** A fake model: answers from a queue (a string, or an Error to throw) and records each request. */
function fakeLlm() {
  const calls: ChatMessage[][] = [];
  const answers: (string | Error)[] = [];
  const llm = {
    calls,
    answers,
    model: 'test/model',
    async chat(messages: ChatMessage[]) {
      calls.push(messages);
      const next = answers.shift() ?? NOTE;
      if (next instanceof Error) throw next;
      return next;
    },
    /** The same answer, a word at a time, as the model would send it. */
    async *stream(messages: ChatMessage[]) {
      calls.push(messages);
      const next = answers.shift() ?? NOTE;
      if (next instanceof Error) throw next;
      for (const piece of next.match(/\S+\s*/g) ?? []) yield piece;
    },
  };
  return llm;
}

/** The real database, except service queries matching `pattern` fail (to test refunds). */
function failingDb(db: Db, pattern: RegExp): Db {
  const breakQuery = (q: Queryable): Queryable =>
    new Proxy(q, {
      get(target, prop) {
        if (prop !== 'query') return Reflect.get(target, prop);
        return (...args: unknown[]) => {
          if (typeof args[0] === 'string' && pattern.test(args[0])) {
            throw new Error('database down');
          }
          return (target.query as (...a: unknown[]) => unknown)(...args);
        };
      },
    });
  return new Proxy(db, {
    get(target, prop, receiver) {
      if (prop !== 'asService') return Reflect.get(target, prop, receiver);
      return <T>(fn: (q: Queryable) => Promise<T>) => db.asService((q) => fn(breakQuery(q)));
    },
  });
}

describe.skipIf(!TEST_DATABASE_URL)('word explanations (Postgres)', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let app: FastifyInstance;
  let bare: FastifyInstance;
  let llm: ReturnType<typeof fakeLlm>;
  const clock = new Date('2026-11-15T10:00:00Z');

  const req = (method: 'GET' | 'POST', url: string, user: typeof USER_A | null = USER_A) =>
    app.inject({ method, url, headers: user ? auth(user) : {} });

  beforeAll(async () => {
    t = await createTestDb();
    await createAuthUsers(t.url, [USER_A, USER_B]);
    await importRoots({ db: t.db, corpusText: MINI_CORPUS, qf: fakeQf(), chapters: [1] });
    await t.db.asService(async (q) => {
      await q.query(
        `insert into quran_words (location, chapter, verse, position, pos, form_label, gloss)
         values ('2:9:1', 2, 9, 1, 'P', 'word', 'and')`,
      );
    });
    llm = fakeLlm();
    app = (await buildUserDataApp(t.db, { now: () => clock, llm })).app;
    bare = (await buildUserDataApp(t.db, { llm: null })).app;
    for (const user of [USER_A, USER_B]) {
      await app.inject({
        method: 'POST',
        url: '/v1/me',
        headers: auth(user),
        payload: { role: 'learner', adult_attested: true },
      });
    }
  });
  afterAll(async () => {
    await app.close();
    await bare.close();
    await t.drop();
  });
  beforeEach(async () => {
    llm.calls.length = 0;
    llm.answers.length = 0;
    await t.db.asService(async (q) => {
      await q.query('delete from word_explanations');
      await q.query('delete from word_explanation_usage');
      await q.query('delete from word_explanation_reports');
    });
  });

  it('needs a sign-in', async () => {
    expect((await req('GET', '/v1/words/1:1:3/explanation', null)).statusCode).toBe(401);
  });

  it('answers 503 when no model is configured', async () => {
    const res = await bare.inject({
      method: 'GET',
      url: '/v1/words/1:1:3/explanation',
      headers: auth(USER_A),
    });
    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe('explain_not_configured');
  });

  it('has no note until one is asked for', async () => {
    const res = await req('GET', '/v1/words/1:1:3/explanation');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ explanation: null });
  });

  it('generates a note from the word facts only, stores it, and serves it to everyone after', async () => {
    const res = await req('POST', '/v1/words/1:1:3/explanation');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ explanation: { text: NOTE, model: 'test/model' } });
    expect(llm.calls).toHaveLength(1);
    const facts = JSON.parse(llm.calls[0]![1]!.content);
    expect(facts).toMatchObject({ lemma: RAHMAN, root: bwToArabic('rHm') });
    expect(facts.siblings.map((s: { lemma: string }) => s.lemma)).toEqual([bwToArabic('r~aHiym')]);
    // Nothing about the user reaches the model.
    expect(JSON.stringify(llm.calls[0])).not.toContain(USER_A.id);
    expect(JSON.stringify(llm.calls[0])).not.toContain(USER_A.email);

    expect((await req('GET', '/v1/words/1:1:3/explanation', USER_B)).json().explanation.text).toBe(
      NOTE,
    );
    expect((await req('POST', '/v1/words/1:1:3/explanation', USER_B)).statusCode).toBe(200);
    expect(llm.calls).toHaveLength(1);
    const usage = await t.db.asService(
      async (q) => (await q.query('select account_id, count from word_explanation_usage')).rows,
    );
    expect(usage).toEqual([{ account_id: USER_A.id, count: 1 }]);
  });

  it('streams the note while the model writes it, then stores it', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/v1/words/1:1:3/explanation',
      headers: { ...auth(USER_A), accept: 'text/event-stream' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/event-stream');
    const events = sse(res.payload);
    expect(events.length).toBeGreaterThan(1);
    expect(events.filter((e) => e.event === 'delta').map((e) => e.data.text ?? '').join('')).toBe(NOTE);
    expect(events.at(-1)).toEqual({
      event: 'note',
      data: { explanation: { text: NOTE, model: 'test/model' } },
    });
    expect((await req('GET', '/v1/words/1:1:3/explanation')).json().explanation.text).toBe(NOTE);
  });

  it('streams a stored note straight away, with no deltas', async () => {
    await req('POST', '/v1/words/1:1:3/explanation');
    llm.calls.length = 0;
    const res = await app.inject({
      method: 'POST',
      url: '/v1/words/1:1:3/explanation',
      headers: { ...auth(USER_B), accept: 'text/event-stream' },
    });
    expect(sse(res.payload)).toEqual([
      { event: 'note', data: { explanation: { text: NOTE, model: 'test/model' } } },
    ]);
    expect(llm.calls).toHaveLength(0);
  });

  it('tells a streaming client to start over when the first note is refused', async () => {
    llm.answers.push(`${NOTE} As in ذَٰلِكَ.`, NOTE);
    const res = await app.inject({
      method: 'POST',
      url: '/v1/words/1:1:3/explanation',
      headers: { ...auth(USER_A), accept: 'text/event-stream' },
    });
    const events = sse(res.payload);
    const names = events.map((e) => e.event);
    expect(names).toContain('reset');
    expect(names.indexOf('reset')).toBeLessThan(names.lastIndexOf('delta'));
    expect(events.at(-1)?.event).toBe('note');
    expect(llm.calls).toHaveLength(2);
  });

  it('streams an error event when no note can be made', async () => {
    const bad = `${NOTE} As in ذَٰلِكَ الْكِتَابُ لَا رَيْبَ فِيهِ.`;
    llm.answers.push(bad, bad, bad);
    const res = await app.inject({
      method: 'POST',
      url: '/v1/words/1:1:3/explanation',
      headers: { ...auth(USER_B), accept: 'text/event-stream' },
    });
    expect(res.statusCode).toBe(200);
    expect(sse(res.payload).at(-1)).toEqual({
      event: 'error',
      data: expect.objectContaining({ status: 502, code: 'explain_failed' }),
    });
  });

  it('counts and meanings come from the same lemma under the same root only', async () => {
    await req('POST', '/v1/words/1:1:3/explanation');
    const before = JSON.parse(llm.calls[0]![1]!.content) as { wordOccurrences: number };
    await t.db.asService(async (q) => {
      await q.query('delete from word_explanations');
      await q.query(
        `insert into quran_words (location, chapter, verse, position, pos, form_label, gloss, lemma, root)
         values ('2:9:2', 2, 9, 2, 'N', 'noun', 'homonym', $1, null)`,
        [RAHMAN],
      );
    });
    try {
      await req('POST', '/v1/words/1:1:3/explanation');
      const facts = JSON.parse(llm.calls[1]![1]!.content);
      expect(facts.meanings).not.toContain('homonym');
      expect(facts.wordOccurrences).toBe(before.wordOccurrences);
    } finally {
      await t.db.asService((q) => q.query(`delete from quran_words where location = '2:9:2'`));
    }
  });

  it('another location of the same word form shares the note', async () => {
    await req('POST', '/v1/words/1:1:2/explanation'); // Allah in 1:1
    expect((await req('GET', '/v1/words/1:2:2/explanation')).json().explanation).not.toBeNull();
  });

  it('stores nothing when every note quotes Arabic it was not given', async () => {
    const bad = `${NOTE} As in ذَٰلِكَ الْكِتَابُ لَا رَيْبَ فِيهِ.`;
    llm.answers.push(bad, bad, bad);
    const res = await req('POST', '/v1/words/1:1:3/explanation');
    expect(res.statusCode).toBe(502);
    expect(res.json().error.code).toBe('explain_failed');
    expect((await req('GET', '/v1/words/1:1:3/explanation')).json()).toEqual({ explanation: null });
    expect(llm.calls).toHaveLength(3);
  });

  it('retries once when the first note fails its check, charging one note', async () => {
    llm.answers.push(`${NOTE} As in ذَٰلِكَ الْكِتَابُ لَا رَيْبَ فِيهِ.`, NOTE);
    const res = await req('POST', '/v1/words/1:1:3/explanation');
    expect(res.statusCode).toBe(200);
    expect(res.json().explanation.text).toBe(NOTE);
    expect(llm.calls).toHaveLength(2);
    expect(await usageLeft()).toBe(1);
  });

  it('a model failure is a calm 502', async () => {
    llm.answers.push(new Error('upstream down'), new Error('upstream down'), new Error('upstream down'));
    const res = await req('POST', '/v1/words/1:1:3/explanation');
    expect(res.statusCode).toBe(502);
    expect(res.json().error.code).toBe('explain_failed');
  });

  it('does not retry a request the model server rejected', async () => {
    llm.answers.push(new ChatError(400, 'model not found'), NOTE);
    const res = await req('POST', '/v1/words/1:1:3/explanation');
    expect(res.statusCode).toBe(502);
    expect(llm.calls).toHaveLength(1);
  });

  it(`stops new notes after ${DAILY_EXPLAIN_LIMIT} a day, but stored ones still come`, async () => {
    await req('POST', '/v1/words/1:1:3/explanation', USER_B);
    await t.db.asService((q) =>
      q.query(
        `insert into word_explanation_usage (account_id, day, count) values ($1, '2026-11-15', $2)`,
        [USER_A.id, DAILY_EXPLAIN_LIMIT],
      ),
    );
    const res = await req('POST', '/v1/words/1:2:1/explanation');
    expect(res.statusCode).toBe(429);
    expect(res.json().error.code).toBe('explain_limit');
    expect((await req('POST', '/v1/words/1:1:3/explanation')).statusCode).toBe(200);
  });

  const usageLeft = () =>
    t.db.asService(
      async (q) =>
        (
          await q.query<{ total: number }>(
            'select coalesce(sum(count), 0)::int as total from word_explanation_usage',
          )
        ).rows[0]!.total,
    );

  it('refunds the allowance when reading the word facts fails', async () => {
    const broken = (
      await buildUserDataApp(failingDb(t.db, /select gloss from quran_words/), {
        now: () => clock,
        llm,
      })
    ).app;
    try {
      const res = await broken.inject({
        method: 'POST',
        url: '/v1/words/1:1:3/explanation',
        headers: auth(USER_A),
      });
      expect(res.statusCode).toBe(500);
      expect(await usageLeft()).toBe(0);
    } finally {
      await broken.close();
    }
  });

  it('refunds the allowance when storing the note fails', async () => {
    const broken = (
      await buildUserDataApp(failingDb(t.db, /insert into word_explanations/), {
        now: () => clock,
        llm,
      })
    ).app;
    try {
      const res = await broken.inject({
        method: 'POST',
        url: '/v1/words/1:1:3/explanation',
        headers: auth(USER_A),
      });
      expect(res.statusCode).toBe(500);
      expect(await usageLeft()).toBe(0);
    } finally {
      await broken.close();
    }
  });

  it('a double-tap pays for one note, not two', async () => {
    const [a, b] = await Promise.all([
      req('POST', '/v1/words/1:1:3/explanation'),
      req('POST', '/v1/words/1:1:3/explanation'),
    ]);
    expect(a.statusCode).toBe(200);
    expect(b.statusCode).toBe(200);
    expect(a.json().explanation.text).toBe(NOTE);
    expect(b.json().explanation.text).toBe(NOTE);
    expect(llm.calls).toHaveLength(1);
    expect(await usageLeft()).toBe(1);
  });

  it('a form that is two parts of speech gets its own note for each', async () => {
    const AN = 'أَن';
    await t.db.asService((q) =>
      q.query(
        `insert into quran_words (location, chapter, verse, position, pos, form_label, gloss, lemma)
         values ('2:9:3', 2, 9, 3, 'INT', 'particle', 'is it?', $1),
                ('2:9:4', 2, 9, 4, 'SUB', 'particle', 'that', $1)`,
        [AN],
      ),
    );
    const INT_NOTE = 'As a question word this particle asks whether something is so.';
    const SUB_NOTE = 'As a connecting word this particle introduces what follows.';
    try {
      llm.answers.push(INT_NOTE, SUB_NOTE);
      expect((await req('POST', '/v1/words/2:9:3/explanation')).json().explanation.text).toBe(
        INT_NOTE,
      );
      expect((await req('POST', '/v1/words/2:9:4/explanation')).json().explanation.text).toBe(
        SUB_NOTE,
      );
      expect((await req('GET', '/v1/words/2:9:3/explanation')).json().explanation.text).toBe(
        INT_NOTE,
      );
      expect((await req('GET', '/v1/words/2:9:4/explanation')).json().explanation.text).toBe(
        SUB_NOTE,
      );
    } finally {
      await t.db.asService((q) =>
        q.query(`delete from quran_words where location in ('2:9:3', '2:9:4')`),
      );
    }
  });

  it('a word with no lemma cannot be explained; an unknown or malformed location is not found', async () => {
    expect((await req('POST', '/v1/words/2:9:1/explanation')).json().error.code).toBe(
      'not_explainable',
    );
    expect((await req('GET', '/v1/words/2:9:1/explanation')).statusCode).toBe(404);
    expect((await req('GET', '/v1/words/9:9:9/explanation')).statusCode).toBe(404);
    expect((await req('GET', '/v1/words/nope/explanation')).statusCode).toBe(400);
  });

  it('a report is kept for review and answers 204', async () => {
    await req('POST', '/v1/words/1:1:3/explanation');
    expect((await req('POST', '/v1/words/1:1:3/explanation/report')).statusCode).toBe(204);
    const rows = await t.db.asService(
      async (q) =>
        (await q.query('select account_id, lemma, prompt_version from word_explanation_reports'))
          .rows,
    );
    expect(rows).toEqual([
      { account_id: USER_A.id, lemma: RAHMAN, prompt_version: PROMPT_VERSION },
    ]);
  });

  it('cannot report a note that does not exist', async () => {
    expect((await req('POST', '/v1/words/1:1:3/explanation/report')).statusCode).toBe(404);
  });
});
