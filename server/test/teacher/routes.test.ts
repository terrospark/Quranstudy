import { describe, expect, it, vi } from 'vitest';
import Fastify from 'fastify';
import sensible from '@fastify/sensible';
import {
  GUEST_TASTE_SAMPLE,
  teacherLearnerRoutes,
  teacherPublicRoutes,
} from '../../src/teacher/routes.js';

/**
 * The real database answers several statements sent together with one result each (readTogether).
 * This gives a fake `query` the same manners: it is asked each statement in turn.
 */
function together<Q extends (sql: string, ...rest: never[]) => Promise<unknown>>(query: Q): Q {
  return (async (sql: string, ...rest: never[]) => {
    const parts = typeof sql === 'string' ? sql.split(';\n') : [sql];
    if (parts.length === 1) return query(sql, ...rest);
    const answers = [];
    for (const part of parts) answers.push(await query(part, ...rest));
    return answers;
  }) as unknown as Q;
}

function makeAuthApp() {
  const app = Fastify();
  app.addHook('onRequest', async (req) => {
    (req as unknown as { user: { id: string } }).user = { id: 'user-1' };
  });
  return app;
}

describe('teacherPublicRoutes', () => {
  it('registers no public teacher routes unless labs is on (ADR 0009)', async () => {
    const app = Fastify();
    await app.register(sensible);
    await teacherPublicRoutes(app, { db: null });

    for (const url of [
      '/teacher/guest-sample',
      '/teacher/arabic-lab',
      '/teacher/pack/prayer_surahs',
    ]) {
      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode, url).toBe(404);
    }
  });

  it('labs: GET /teacher/guest-sample serves the sample only when labs is on', async () => {
    const app = Fastify();
    await app.register(sensible);
    await teacherPublicRoutes(app, { db: null, labs: true });

    const res = await app.inject({ method: 'GET', url: '/teacher/guest-sample' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(GUEST_TASTE_SAMPLE);
  });

  it('labs: GET /teacher/pack sends no Quran Foundation glosses and is never publicly cached', async () => {
    const app = Fastify();
    await app.register(sensible);
    const seen: string[] = [];
    const db = {
      asService: async (
        fn: (q: { query: (sql: string) => Promise<{ rows: unknown[] }> }) => Promise<unknown>,
      ) =>
        fn({
          query: async (sql: string) => {
            seen.push(sql);
            if (/from quran_words/i.test(sql)) {
              return {
                rows: [
                  {
                    location: '1:1:1',
                    chapter: 1,
                    verse: 1,
                    position: 1,
                    root: 'سمو',
                    lemma: 'ٱسْم',
                    pos: 'N',
                    form_label: 'noun',
                    wazn: 'فِعْل',
                    verb_form: null,
                    clitics: [{ slot: 'prc1', tag: 'bi_prep', arabic: 'بِـ' }],
                  },
                ],
              };
            }
            return { rows: [] };
          },
        }),
    };
    await teacherPublicRoutes(app, { db: db as never, labs: true });

    const res = await app.inject({ method: 'GET', url: '/teacher/pack/prayer_surahs' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.json()).toMatchObject({
      trackId: 'prayer_surahs',
      chapters: [1, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114],
    });
    expect(seen.find((sql) => /from quran_words/i.test(sql))).not.toMatch(/gloss|imlaei/i);
  });
});

describe('teacherLearnerRoutes', () => {
  const LEARNER_ID = '00000000-0000-4000-8000-000000000001';

  it('GET /learners/:id/teacher/feed adapts terminology for under_13, computes coverage and sends no Arabic of its own', async () => {
    const app = makeAuthApp();
    await app.register(sensible);
    const query = vi.fn(async (sql: string) => {
      if (/as cnt/i.test(sql)) return { rows: [{ cnt: 2 }] };
      if (/from learners where id/i.test(sql))
        return { rows: [{ id: LEARNER_ID, age_band: 'under_13' }] };
      if (/from learner_teacher_prefs/i.test(sql)) return { rows: [] };
      if (/from user_vocab_records/i.test(sql)) {
        return {
          rows: [
            {
              lemma: 'ٱسْم',
              learning_state: 'established',
              stability: 12,
              difficulty: 4,
              fsrs_state: 2,
              scheduled_days: 12,
              reps: 5,
              lapses: 0,
              last_reviewed_at: '2026-12-10T00:00:00Z',
              last_reviewed_on: '2026-12-10',
              due_on: '2026-12-22',
            },
          ],
        };
      }
      if (/from skill_progress/i.test(sql)) return { rows: [] };
      if (/from quran_words/i.test(sql)) {
        return {
          rows: [
            {
              location: '1:1:1',
              chapter: 1,
              verse: 1,
              position: 1,
              lemma: 'ٱسْم',
              root: 'سمو',
              wazn: 'فِعْل',
              pos: 'N',
              gloss: 'In the name',
            },
            {
              location: '1:1:2',
              chapter: 1,
              verse: 1,
              position: 2,
              lemma: 'ٱللَّه',
              root: 'أله',
              wazn: null,
              pos: 'PN',
              gloss: 'of Allah',
            },
            {
              location: '1:1:3',
              chapter: 1,
              verse: 1,
              position: 3,
              lemma: null,
              root: null,
              wazn: null,
              pos: 'PRON',
              gloss: 'He',
            },
          ],
        };
      }
      if (/from knowledge_nodes/i.test(sql)) {
        return {
          rows: [
            {
              id: 'l2:lemma:ٱللَّه',
              layer: 2,
              node_type: 'lemma',
              arabic_label: 'ٱللَّه',
              corpus_occurrences: 2699,
            },
          ],
        };
      }
      if (/from learner_queued_words/i.test(sql)) return { rows: [] };
      if (/as cnt/i.test(sql)) return { rows: [{ cnt: 2 }] };
      return { rows: [] };
    });

    await teacherLearnerRoutes(app, {
      db: {
        asUser: async (_u: string, fn: (q: { query: typeof query }) => Promise<unknown>) =>
          fn({ query: together(query) }),
        asService: async (fn: (q: { query: typeof query }) => Promise<unknown>) =>
          fn({ query: together(query) }),
      } as never,
      now: () => new Date('2026-12-11T10:00:00Z'),
    });

    const res = await app.inject({ method: 'GET', url: `/learners/${LEARNER_ID}/teacher/feed` });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    // A word with no lemma (a pronoun) is not counted; the due count belongs to Review alone.
    expect(body).toMatchObject({
      terminologyMode: 'intuitive',
      coverage: { knownTokens: 1, totalTokens: 2, percent: 50 },
      nextTarget: {
        nodeId: 'l2:lemma:ٱللَّه',
        example: { verseKey: '1:1', location: '1:1:2' },
        reason: 'i_plus_1_unlock',
        corpusOccurrences: 2699,
      },
    });
    expect(body).not.toHaveProperty('dueCount');
    expect(body.nextTarget).not.toHaveProperty('gloss');
    expect(body.nextTarget).not.toHaveProperty('arabicLabel');
    expect(query.mock.calls.some(([sql]) => /skill_progress/i.test(sql))).toBe(false);
  });

  it('POST /learners/:id/teacher/frontier/queue-word queues an unknown Read-tab word idempotently', async () => {
    const app = makeAuthApp();
    await app.register(sensible);
    const replayStore = new Map<string, unknown>();
    const query = vi.fn(async (sql: string, params: unknown[] = []) => {
      if (/from learners where id/i.test(sql))
        return { rows: [{ id: LEARNER_ID, age_band: '18_plus' }] };
      if (/from learner_teacher_prefs/i.test(sql)) return { rows: [] };
      if (/select result from offline_replay_events/i.test(sql)) {
        const key = `${String(params[0])}|${String(params[1])}`;
        return { rows: replayStore.has(key) ? [{ result: replayStore.get(key) }] : [] };
      }
      if (/insert into offline_replay_events/i.test(sql)) {
        const key = `${String(params[0])}|${String(params[1])}`;
        replayStore.set(key, JSON.parse(String(params[3])));
        return { rows: [] };
      }
      return { rows: [] };
    });

    await teacherLearnerRoutes(app, {
      db: {
        asUser: async (_u: string, fn: (q: { query: typeof query }) => Promise<unknown>) =>
          fn({ query: together(query) }),
      } as never,
    });

    const payload = {
      request_id: '7a1c2b3d-0000-4000-8000-000000000099',
      lemma: 'رَحِيم',
      sourceLocation: '1:1:4',
    };
    const first = await app.inject({
      method: 'POST',
      url: `/learners/${LEARNER_ID}/teacher/frontier/queue-word`,
      payload,
    });
    const second = await app.inject({
      method: 'POST',
      url: `/learners/${LEARNER_ID}/teacher/frontier/queue-word`,
      payload,
    });
    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(200);
    expect(second.json()).toEqual({ queued: true, lemma: 'رَحِيم' });
  });

  it('GET /learners/:id/teacher/comprehension-page/:page returns 4-level fading states for any page 1-604', async () => {
    const app = makeAuthApp();
    await app.register(sensible);
    const query = vi.fn(async (sql: string) => {
      if (/from learners where id/i.test(sql))
        return { rows: [{ id: LEARNER_ID, age_band: '18_plus' }] };
      if (/from learner_teacher_prefs/i.test(sql)) return { rows: [] };
      if (/from user_vocab_records/i.test(sql)) {
        return {
          rows: [
            {
              lemma: 'ٱللَّه',
              learning_state: 'mastered',
              stability: 40,
              difficulty: 3,
              fsrs_state: 2,
              scheduled_days: 40,
              reps: 12,
              lapses: 0,
              last_reviewed_at: '2026-12-10T00:00:00Z',
              last_reviewed_on: '2026-12-10',
              due_on: '2027-01-19',
            },
          ],
        };
      }
      if (/from skill_progress/i.test(sql)) return { rows: [] };
      if (/from quran_words/i.test(sql)) {
        return {
          rows: [
            {
              location: '1:1:1',
              lemma: 'ٱسْم',
              root: 'سمو',
              wazn: 'فِعْل',
              clitics: [],
              gloss: 'In the name',
            },
            {
              location: '1:1:2',
              lemma: 'ٱللَّه',
              root: 'أله',
              wazn: null,
              clitics: [],
              gloss: 'of Allah',
            },
          ],
        };
      }
      return { rows: [] };
    });

    await teacherLearnerRoutes(app, {
      db: {
        asUser: async (_u: string, fn: (q: { query: typeof query }) => Promise<unknown>) =>
          fn({ query: together(query) }),
        asService: async (fn: (q: { query: typeof query }) => Promise<unknown>) =>
          fn({ query: together(query) }),
      } as never,
      now: () => new Date('2026-12-11T10:00:00Z'),
    });

    const res = await app.inject({
      method: 'GET',
      url: `/learners/${LEARNER_ID}/teacher/comprehension-page/1?locations=1:1:1,1:1:2`,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      page: 1,
      words: [
        expect.objectContaining({ location: '1:1:1', fadingLevel: 0 }),
        expect.objectContaining({ location: '1:1:2', fadingLevel: 3 }),
      ],
    });
  });

  describe('POST /learners/:id/teacher/session/complete', () => {
    function completeApp(opts: { lemmaOf: Record<string, string> }) {
      const writes: unknown[][] = [];
      const query = vi.fn(async (sql: string, params: unknown[] = []) => {
        if (/from learners where id/i.test(sql))
          return { rows: [{ id: LEARNER_ID, age_band: '18_plus' }] };
        if (/select location from quran_words/i.test(sql)) {
          const [locs, lemma] = params as [string[], string];
          return {
            rows: locs.filter((l) => opts.lemmaOf[l] === lemma).map((location) => ({ location })),
          };
        }
        if (/insert into user_vocab_records/i.test(sql)) writes.push(params);
        return { rows: [] };
      });
      const db = {
        asUser: async (_u: string, fn: (q: { query: typeof query }) => Promise<unknown>) =>
          fn({ query: together(query) }),
        asService: async (fn: (q: { query: typeof query }) => Promise<unknown>) =>
          fn({ query: together(query) }),
      };
      return { query, writes, db };
    }

    const lemmaOf = { '1:1:3': 'رَحْمَٰن', '1:3:1': 'رَحْمَٰن', '1:1:4': 'رَحِيم' };
    const base = {
      request_id: '7a1c2b3d-0000-4000-8000-000000000123',
      targetNodeId: 'l2:lemma:رَحْمَٰن',
      verseKey: '1:1',
    };

    it('requires request_id so an offline replay is never counted twice', async () => {
      const app = makeAuthApp();
      await app.register(sensible);
      const { db } = completeApp({ lemmaOf });
      await teacherLearnerRoutes(app, { db: db as never });
      const { request_id: _omit, ...noId } = base;
      const res = await app.inject({
        method: 'POST',
        url: `/learners/${LEARNER_ID}/teacher/session/complete`,
        payload: { ...noId, results: [{ location: '1:1:3', correct: true }] },
      });
      expect(res.statusCode).toBe(400);
    });

    it('rejects an empty lesson: nothing tested is never a pass', async () => {
      const app = makeAuthApp();
      await app.register(sensible);
      const { db, writes } = completeApp({ lemmaOf });
      await teacherLearnerRoutes(app, { db: db as never });
      const res = await app.inject({
        method: 'POST',
        url: `/learners/${LEARNER_ID}/teacher/session/complete`,
        payload: { ...base, results: [] },
      });
      expect(res.statusCode).toBe(400);
      expect(writes).toHaveLength(0);
    });

    it('rejects a graded word that is not an occurrence of the target lemma', async () => {
      const app = makeAuthApp();
      await app.register(sensible);
      const { db, writes } = completeApp({ lemmaOf });
      await teacherLearnerRoutes(app, { db: db as never });
      const res = await app.inject({
        method: 'POST',
        url: `/learners/${LEARNER_ID}/teacher/session/complete`,
        payload: { ...base, results: [{ location: '1:1:4', correct: true }] },
      });
      expect(res.statusCode).toBe(400);
      expect(writes).toHaveLength(0);
    });

    it('rejects the same word graded twice', async () => {
      const app = makeAuthApp();
      await app.register(sensible);
      const { db } = completeApp({ lemmaOf });
      await teacherLearnerRoutes(app, { db: db as never });
      const res = await app.inject({
        method: 'POST',
        url: `/learners/${LEARNER_ID}/teacher/session/complete`,
        payload: {
          ...base,
          results: [
            { location: '1:1:3', correct: true },
            { location: '1:1:3', correct: true },
          ],
        },
      });
      expect(res.statusCode).toBe(400);
    });

    it('gives the lemma one Review rating: Again when any word was wrong', async () => {
      const app = makeAuthApp();
      await app.register(sensible);
      const { db, writes } = completeApp({ lemmaOf });
      await teacherLearnerRoutes(app, {
        db: db as never,
        now: () => new Date('2026-12-11T10:00:00Z'),
      });
      const res = await app.inject({
        method: 'POST',
        url: `/learners/${LEARNER_ID}/teacher/session/complete`,
        payload: {
          ...base,
          results: [
            { location: '1:1:3', correct: true },
            { location: '1:3:1', correct: false },
          ],
        },
      });
      expect(res.statusCode).toBe(201);
      expect(res.json()).toMatchObject({ passed: false, correct: 1, total: 2 });
      expect(writes).toHaveLength(1);
      // learner, lemma, state, …, correct_reviews
      expect(writes[0]?.slice(0, 3)).toEqual([LEARNER_ID, 'رَحْمَٰن', 'learning']);
      expect(writes[0]?.[4]).toBe(0);
    });

    it('gives Good when every word was right', async () => {
      const app = makeAuthApp();
      await app.register(sensible);
      const { db, writes } = completeApp({ lemmaOf });
      await teacherLearnerRoutes(app, {
        db: db as never,
        now: () => new Date('2026-12-11T10:00:00Z'),
      });
      const res = await app.inject({
        method: 'POST',
        url: `/learners/${LEARNER_ID}/teacher/session/complete`,
        payload: { ...base, results: [{ location: '1:1:3', correct: true }] },
      });
      expect(res.statusCode).toBe(201);
      expect(res.json()).toMatchObject({ passed: true, correct: 1, total: 1 });
      expect(writes[0]?.[4]).toBe(1);
    });
  });
});
