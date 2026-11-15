import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { importRoots } from '../../src/roots/importRoots.js';
import { bwToArabic } from '../../src/roots/corpus.js';
import type { ChatMessage } from '../../src/llm/openRouterClient.js';
import { DAILY_EXPLAIN_LIMIT } from '../../src/words/routes.js';
import { PROMPT_VERSION } from '../../src/words/explain.js';
import { createAuthUsers, createTestDb, TEST_DATABASE_URL } from '../helpers/testDb.js';
import { auth, buildUserDataApp, USER_A, USER_B } from '../helpers/userDataApp.js';
import { fakeQf, MINI_CORPUS } from '../roots/helpers.js';

const RAHMAN = bwToArabic('r~aHoma`n');
const NOTE =
  'Ar-Rahman comes from a root about mercy. It names the One whose mercy is vast. A sibling word, rahim, means merciful too.';

/** A fake model: answers from a queue (a string, or an Error to throw) and records each request. */
function fakeLlm() {
  const calls: ChatMessage[][] = [];
  const answers: (string | Error)[] = [];
  return {
    calls,
    answers,
    model: 'test/model',
    async chat(messages: ChatMessage[]) {
      calls.push(messages);
      const next = answers.shift() ?? NOTE;
      if (next instanceof Error) throw next;
      return next;
    },
  };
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

  it('counts and meanings come from the same lemma under the same root only', async () => {
    const before = JSON.parse(
      (await (async () => {
        await req('POST', '/v1/words/1:1:3/explanation');
        return llm.calls[0]![1]!.content;
      })()) as string,
    );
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

  it('stores nothing when the note quotes Arabic it was not given', async () => {
    llm.answers.push(`${NOTE} As in ذَٰلِكَ الْكِتَابُ لَا رَيْبَ فِيهِ.`);
    const res = await req('POST', '/v1/words/1:1:3/explanation');
    expect(res.statusCode).toBe(502);
    expect(res.json().error.code).toBe('explain_failed');
    expect((await req('GET', '/v1/words/1:1:3/explanation')).json()).toEqual({ explanation: null });
  });

  it('a model failure is a calm 502', async () => {
    llm.answers.push(new Error('upstream down'));
    const res = await req('POST', '/v1/words/1:1:3/explanation');
    expect(res.statusCode).toBe(502);
    expect(res.json().error.code).toBe('explain_failed');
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
